import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  FileSpreadsheet,
  RefreshCw,
  ScanText,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import { createOcrTablesWorkbook } from '../engines/excelEngine';
import { parsePageRange } from '../engines/pageRangeParser';
import { openPdfDocument } from '../engines/pdfReaderService';
import { extractTablesFromTextItems } from '../engines/tableExtractor';
import type { Dictionary } from '../i18n/translations';
import type { ExcelWorkbookData, ExtractedTextItem, Language, StoredDocument } from '../types';

interface PdfToExcelViewProps {
  docs: StoredDocument[];
  initialDoc?: StoredDocument;
  initialForceOcr?: boolean;
  dict: Dictionary;
  lang: Language;
  onImportPdfOrImage: (file: File) => Promise<{ doc?: StoredDocument; imageFile?: { name: string; dataUrl: string } }>;
  onExtractionSuccess: (workbook: ExcelWorkbookData, sourceDoc?: StoredDocument) => void;
  onBack: () => void;
}

export const PdfToExcelView: React.FC<PdfToExcelViewProps> = ({
  docs,
  initialDoc,
  initialForceOcr = false,
  dict,
  lang,
  onImportPdfOrImage,
  onExtractionSuccess,
  onBack,
}) => {
  const pdfDocs = docs.filter((d) => d.kind === 'pdf');
  const [selectedDocId, setSelectedDocId] = useState<string>(initialDoc?.id ?? pdfDocs[0]?.id ?? '');
  const [pageScope, setPageScope] = useState<'all' | 'custom'>('all');
  const [customRange, setCustomRange] = useState('1');
  const [useOcrMode, setUseOcrMode] = useState(initialForceOcr);
  const [uploadedImage, setUploadedImage] = useState<{ name: string; dataUrl: string } | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [stageLabel, setStageLabel] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [failureState, setFailureState] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const selectedDoc = pdfDocs.find((d) => d.id === selectedDocId) ?? pdfDocs[0];

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await onImportPdfOrImage(file);
    if (res.doc) {
      setUploadedImage(null);
      setSelectedDocId(res.doc.id);
    } else if (res.imageFile) {
      setUploadedImage(res.imageFile);
      setUseOcrMode(true);
    }
  };

  const runConversion = async (forceOcrOverride?: boolean) => {
    const shouldOcr = forceOcrOverride ?? useOcrMode;
    if (!selectedDoc && !uploadedImage) return;

    const controller = new AbortController();
    abortRef.current = controller;

    setFailureState(null);
    setIsProcessing(true);
    setStageLabel(dict.stageAnalyzing);
    setProgressPct(12);

    try {
      if (uploadedImage || shouldOcr) {
        const pageImages: Array<{ pageNumber: number; imageBase64: string; mimeType: string }> = [];

        if (uploadedImage) {
          pageImages.push({
            pageNumber: 1,
            imageBase64: uploadedImage.dataUrl,
            mimeType: uploadedImage.dataUrl.startsWith('data:image/jpeg') ? 'image/jpeg' : 'image/png',
          });
          setProgressPct(40);
        } else if (selectedDoc) {
          const handle = await openPdfDocument(selectedDoc.data);
          try {
            const pages =
              pageScope === 'all'
                ? Array.from({ length: Math.min(handle.numPages, 10) }, (_, i) => i + 1)
                : parsePageRange(customRange, handle.numPages).slice(0, 10);

            if (pages.length === 0) {
              throw new Error('NO_VALID_PAGES');
            }

            for (let i = 0; i < pages.length; i++) {
              if (controller.signal.aborted) throw new Error('ABORTED');
              const { dataUrl } = await handle.renderPageToDataUrl(pages[i], 1.8, 'image/png');
              pageImages.push({ pageNumber: pages[i], imageBase64: dataUrl, mimeType: 'image/png' });
              setProgressPct(15 + Math.round(((i + 1) / pages.length) * 35));
            }
          } finally {
            await handle.destroy();
          }
        }

        if (controller.signal.aborted) throw new Error('ABORTED');
        setStageLabel(dict.stageDetecting);
        setProgressPct(62);

        const response = await fetch('/api/ocr/extract-tables', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pages: pageImages,
            languageHint: lang === 'ar' ? 'ar' : 'auto',
          }),
          signal: controller.signal,
        });

        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload?.message || 'OCR extraction failed');
        }

        const tables = Array.isArray(payload.tables) ? payload.tables : [];
        if (tables.length === 0) {
          setFailureState(dict.extractionFailedTitle);
          return;
        }

        setStageLabel(dict.stageCreatingExcel);
        setProgressPct(92);

        const baseName = (uploadedImage?.name || selectedDoc?.name || 'ocr_output').replace(/\.[^.]+$/, '');
        const wb = createOcrTablesWorkbook(`${baseName}.xlsx`, tables);
        wb.sourceDocId = selectedDoc?.id;
        setProgressPct(100);
        onExtractionSuccess(wb, selectedDoc);
        return;
      }

      // Smart local text-layer extraction
      if (!selectedDoc) return;
      const handle = await openPdfDocument(selectedDoc.data);
      const itemsByPage = new Map<number, ExtractedTextItem[]>();

      try {
        const targetPages =
          pageScope === 'all'
            ? Array.from({ length: handle.numPages }, (_, i) => i + 1)
            : parsePageRange(customRange, handle.numPages);

        if (targetPages.length === 0) {
          setFailureState(dict.extractionFailedTitle);
          return;
        }

        for (let i = 0; i < targetPages.length; i++) {
          if (controller.signal.aborted) throw new Error('ABORTED');
          const p = targetPages[i];
          const items = await handle.extractPageTextItems(p);
          itemsByPage.set(p, items);
          setProgressPct(15 + Math.round(((i + 1) / targetPages.length) * 40));
          // Yield to UI thread for large PDFs
          await new Promise((r) => setTimeout(r, 8));
        }
      } finally {
        await handle.destroy();
      }

      if (controller.signal.aborted) throw new Error('ABORTED');
      setStageLabel(dict.stageDetecting);
      setProgressPct(70);
      await new Promise((r) => setTimeout(r, 120));

      const { sheets } = extractTablesFromTextItems(itemsByPage);
      if (sheets.length === 0) {
        setFailureState(dict.extractionFailedTitle);
        return;
      }

      setStageLabel(dict.stageCreatingExcel);
      setProgressPct(95);
      await new Promise((r) => setTimeout(r, 80));

      const baseName = selectedDoc.name.replace(/\.pdf$/i, '');
      const workbook: ExcelWorkbookData = {
        fileName: `${baseName}.xlsx`,
        sheets,
        sourceDocId: selectedDoc.id,
      };
      setProgressPct(100);
      onExtractionSuccess(workbook, selectedDoc);
    } catch (err) {
      if ((err instanceof Error && err.name === 'AbortError') || (err instanceof Error && err.message === 'ABORTED')) {
        setIsProcessing(false);
        return;
      }
      const msg = err instanceof Error ? err.message : dict.extractionFailedTitle;
      setFailureState(msg);
    } finally {
      setIsProcessing(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setIsProcessing(false);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-24 lg:pb-10">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
          >
            {dict.back}
          </button>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {dict.toolPdfToExcel}
          </h1>
        </div>
      </div>

      {/* Main Setup Card */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-sm">
        {/* Step 1: Select PDF or Image */}
        <div>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
            {dict.selectPdfFile}
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={uploadedImage ? '__image__' : selectedDocId}
              onChange={(e) => {
                setUploadedImage(null);
                setSelectedDocId(e.target.value);
              }}
              disabled={isProcessing}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 min-h-[46px]"
            >
              {uploadedImage && <option value="__image__">{uploadedImage.name}</option>}
              {pdfDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.pageCount} {dict.pages})
                </option>
              ))}
            </select>

            <label className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700 min-h-[46px] whitespace-nowrap">
              <Upload className="w-4 h-4" />
              <span>{lang === 'ar' ? 'اختيار من الجهاز' : 'Upload PDF / Image'}</span>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Step 2: Page Selection */}
        {!uploadedImage && selectedDoc && (
          <div>
            <div className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
              {dict.selectPages}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setPageScope('all')}
                className={`rounded-xl py-2.5 px-3 text-xs font-semibold border transition-colors min-h-[44px] ${
                  pageScope === 'all'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {dict.allPages} ({selectedDoc.pageCount})
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setPageScope('custom')}
                className={`rounded-xl py-2.5 px-3 text-xs font-semibold border transition-colors min-h-[44px] ${
                  pageScope === 'custom'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {dict.customPages}
              </button>
            </div>

            {pageScope === 'custom' && (
              <input
                type="text"
                value={customRange}
                onChange={(e) => setCustomRange(e.target.value)}
                placeholder={dict.pagesPlaceholder}
                className="mt-2.5 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 font-mono"
              />
            )}
          </div>
        )}

        {/* Step 3: Extraction Mode (Auto vs OCR) */}
        <div>
          <div className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
            {dict.extractionMode}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isProcessing || Boolean(uploadedImage)}
              onClick={() => setUseOcrMode(false)}
              className={`rounded-2xl p-3.5 text-start border transition-colors ${
                !useOcrMode
                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>{dict.modeAuto}</span>
              </div>
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={() => setUseOcrMode(true)}
              className={`rounded-2xl p-3.5 text-start border transition-colors ${
                useOcrMode
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <ScanText className="w-4 h-4 text-blue-600" />
                <span>{dict.modeOcr}</span>
              </div>
            </button>
          </div>
          {useOcrMode && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {dict.modeOcrHint}
            </p>
          )}
        </div>

        {/* Staged Progress Bar */}
        {isProcessing && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-100">
              <span>{stageLabel}</span>
              <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {progressPct}%
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
            >
              <XCircle className="w-4 h-4" />
              <span>{dict.cancel}</span>
            </button>
          </div>
        )}

        {/* Error Recovery Card */}
        {failureState && !isProcessing && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {failureState}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {dict.extractionFailedMsg}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => runConversion()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 min-h-[40px]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{dict.retry}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setUseOcrMode(true);
                  runConversion(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 min-h-[40px]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{dict.useOcr}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFailureState(null);
                  setPageScope('custom');
                }}
                className="inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 min-h-[40px]"
              >
                {dict.chooseOtherPages}
              </button>

              <button
                type="button"
                onClick={() => {
                  setFailureState(null);
                  onBack();
                }}
                className="inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 min-h-[40px]"
              >
                {dict.cancel}
              </button>
            </div>
          </div>
        )}

        {/* Primary CTA */}
        <button
          type="button"
          disabled={isProcessing || (!selectedDoc && !uploadedImage)}
          onClick={() => runConversion()}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-40 transition-colors min-h-[50px]"
        >
          <FileSpreadsheet className="w-5 h-5" />
          <span>{dict.startConversion}</span>
        </button>
      </div>
    </div>
  );
};
