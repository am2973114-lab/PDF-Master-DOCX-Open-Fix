import React, { useEffect, useState } from 'react';
import { FileCheck2, FileSpreadsheet, Upload } from 'lucide-react';
import { parseXlsxBytes } from '../engines/excelEngine';
import { excelToPdf } from '../engines/pdfEngine';
import type { Dictionary } from '../i18n/translations';
import type { ExcelWorkbookData, Language, StoredDocument } from '../types';

interface ExcelToPdfViewProps {
  docs: StoredDocument[];
  initialDoc?: StoredDocument;
  dict: Dictionary;
  lang: Language;
  onImportExcelFile: (file: File) => Promise<StoredDocument>;
  onComplete: (pdfBytes: Uint8Array, outName: string, sourceDoc?: StoredDocument) => void;
  onBack: () => void;
}

export const ExcelToPdfView: React.FC<ExcelToPdfViewProps> = ({
  docs,
  initialDoc,
  dict,
  lang,
  onImportExcelFile,
  onComplete,
  onBack,
}) => {
  const xlsxDocs = docs.filter((d) => d.kind === 'xlsx');
  const [selectedDocId, setSelectedDocId] = useState<string>(initialDoc?.id ?? xlsxDocs[0]?.id ?? '');
  const [workbook, setWorkbook] = useState<ExcelWorkbookData | null>(null);
  const [selectedSheetIndices, setSelectedSheetIndices] = useState<number[]>([0]);
  const [paperSize, setPaperSize] = useState<'A4' | 'Letter'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [marginSize, setMarginSize] = useState<'narrow' | 'normal' | 'wide'>('normal');
  const [converting, setConverting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedDoc = xlsxDocs.find((d) => d.id === selectedDocId) ?? xlsxDocs[0];

  useEffect(() => {
    if (!selectedDoc) {
      setWorkbook(null);
      return;
    }
    try {
      const parsed = parseXlsxBytes(selectedDoc.data, selectedDoc.name);
      setWorkbook(parsed);
      setSelectedSheetIndices(parsed.sheets.map((_, idx) => idx));
      setErrorMsg(null);
    } catch {
      setErrorMsg(lang === 'ar' ? 'تعذر قراءة ملف Excel المحدد.' : 'Failed to parse selected Excel file.');
    }
  }, [selectedDoc, lang]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const saved = await onImportExcelFile(file);
    setSelectedDocId(saved.id);
  };

  const toggleSheet = (idx: number) => {
    setSelectedSheetIndices((prev) =>
      prev.includes(idx) ? (prev.length > 1 ? prev.filter((i) => i !== idx) : prev) : [...prev, idx].sort()
    );
  };

  const handleConvert = async () => {
    if (!workbook || selectedSheetIndices.length === 0) return;
    setConverting(true);
    setErrorMsg(null);
    try {
      const bytes = await excelToPdf(workbook, {
        sheetIndices: selectedSheetIndices,
        paperSize,
        orientation,
        marginSize,
      });
      const outName = workbook.fileName.replace(/\.(xlsx|xls|csv)$/i, '') + '.pdf';
      onComplete(bytes, outName, selectedDoc);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF export failed');
    } finally {
      setConverting(false);
    }
  };

  const previewSheet = workbook?.sheets[selectedSheetIndices[0] ?? 0];

  return (
    <div className="space-y-6 pb-24 lg:pb-10 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
          >
            {dict.back}
          </button>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {dict.excelToPdfTitle}
          </h1>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Configuration Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                {dict.selectExcelFile}
              </label>
              <div className="flex gap-2">
                <select
                  value={selectedDocId}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 min-h-[44px]"
                >
                  {xlsxDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700 min-h-[44px]">
                  <Upload className="w-4 h-4" />
                  <input type="file" accept=".xlsx,.xls,.csv" onChange={handleUpload} className="hidden" />
                </label>
              </div>
            </div>

            {workbook && (
              <div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  {dict.selectSheet}
                </div>
                <div className="space-y-1.5">
                  {workbook.sheets.map((s, idx) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <input
                        type="checkbox"
                        checked={selectedSheetIndices.includes(idx)}
                        onChange={() => toggleSheet(idx)}
                        className="w-4 h-4 accent-blue-600"
                      />
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {s.name}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {dict.paperSize}
                </label>
                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as 'A4' | 'Letter')}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 min-h-[42px]"
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {dict.margins}
                </label>
                <select
                  value={marginSize}
                  onChange={(e) => setMarginSize(e.target.value as 'narrow' | 'normal' | 'wide')}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 min-h-[42px]"
                >
                  <option value="narrow">{dict.marginNarrow}</option>
                  <option value="normal">{dict.marginNormal}</option>
                  <option value="wide">{dict.marginWide}</option>
                </select>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {dict.orientation}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['portrait', 'landscape'] as const).map((ori) => (
                  <button
                    key={ori}
                    type="button"
                    onClick={() => setOrientation(ori)}
                    className={`rounded-xl py-2.5 text-xs font-semibold border transition-colors min-h-[42px] ${
                      orientation === ori
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {ori === 'portrait' ? dict.portrait : dict.landscape}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
            )}

            <button
              type="button"
              disabled={!workbook || converting}
              onClick={handleConvert}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40 transition-colors min-h-[48px]"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>{converting ? '...' : dict.exportPdf}</span>
            </button>
          </div>
        </div>

        {/* Live Print Preview */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-center min-h-[360px]">
            {previewSheet ? (
              <div
                dir={previewSheet.rtl ? 'rtl' : 'ltr'}
                className={`w-full bg-white text-slate-900 rounded-xl shadow-md overflow-hidden transition-all ${
                  orientation === 'landscape' ? 'max-w-2xl' : 'max-w-md'
                } ${marginSize === 'narrow' ? 'p-3' : marginSize === 'wide' ? 'p-8' : 'p-5'}`}
              >
                <div className="text-sm font-bold text-blue-700 mb-3">{previewSheet.name}</div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-blue-700 text-white">
                        {previewSheet.headers.map((h, i) => (
                          <th key={i} className="border border-slate-300 px-2 py-1.5 text-start font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewSheet.rows.slice(0, 10).map((r, rIdx) => (
                        <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                          {previewSheet.headers.map((_, cIdx) => (
                            <td key={cIdx} className="border border-slate-200 px-2 py-1.5 tabular-nums">
                              {r[cIdx]?.raw ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">{dict.selectExcelFile}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
