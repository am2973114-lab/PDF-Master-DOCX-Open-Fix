import React, { useEffect, useState } from 'react';
import JSZip from 'jszip';
import {
  ArrowDown,
  ArrowUp,
  Combine,
  Copy,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Minimize2,
  RotateCw,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes, parsePageRange } from '../engines/pageRangeParser';
import {
  compressPdf,
  createPdfFromTextAndImages,
  deletePagesFromPdf,
  extractPagesFromPdf,
  mergePdfs,
  reorderPdfPages,
  rotatePdfPages,
  splitPdfByChunks,
} from '../engines/pdfEngine';
import { openPdfDocument } from '../engines/pdfReaderService';
import { extractTablesFromTextItems } from '../engines/tableExtractor';
import { buildDocxBytes } from '../engines/wordEngine';
import type { Dictionary } from '../i18n/translations';
import type { ExtractedTextItem, Language, PdfToolMode, StoredDocument } from '../types';

interface PdfToolsViewProps {
  mode: PdfToolMode;
  docs: StoredDocument[];
  initialDoc?: StoredDocument;
  dict: Dictionary;
  lang: Language;
  onChangeMode: (mode: PdfToolMode) => void;
  onProducedFile: (
    bytes: Uint8Array,
    fileName: string,
    kind: 'pdf' | 'docx' | 'image',
    mimeType: string,
    summaryText: string,
    extraFiles?: Array<{ name: string; data: Uint8Array; mimeType: string }>
  ) => Promise<void>;
  onBack: () => void;
}

export const PdfToolsView: React.FC<PdfToolsViewProps> = ({
  mode,
  docs,
  initialDoc,
  dict,
  lang,
  onChangeMode,
  onProducedFile,
  onBack,
}) => {
  const pdfDocs = docs.filter((d) => d.kind === 'pdf');
  const [selectedDocId, setSelectedDocId] = useState<string>(initialDoc?.id ?? pdfDocs[0]?.id ?? '');
  const selectedDoc = pdfDocs.find((d) => d.id === selectedDocId) ?? pdfDocs[0];

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create PDF state
  const [createTitle, setCreateTitle] = useState('');
  const [createBody, setCreateBody] = useState('');
  const [createImages, setCreateImages] = useState<Array<{ name: string; bytes: Uint8Array; mimeType: string }>>([]);

  // Merge state
  const [mergeIds, setMergeIds] = useState<string[]>(() => pdfDocs.slice(0, 2).map((d) => d.id));

  // Split / Extract / Delete state
  const [rangeText, setRangeText] = useState('1');
  const [splitEveryN, setSplitEveryN] = useState(1);

  // Compress state
  const [compressLevel, setCompressLevel] = useState<'low' | 'medium' | 'high'>('medium');

  // Visual page thumbnails for Rotate / Extract / Delete / Reorder
  const [pageThumbs, setPageThumbs] = useState<Array<{ pageNum: number; url: string; rotation: number }>>([]);
  const [selectedPages, setSelectedPages] = useState<number[]>([1]);
  const [pageOrder, setPageOrder] = useState<number[]>([]);

  useEffect(() => {
    setErrorMsg(null);
    if (!selectedDoc) {
      setPageThumbs([]);
      return;
    }
    const needsThumbs = mode === 'rotate' || mode === 'extract' || mode === 'delete' || mode === 'reorder';
    if (!needsThumbs) return;

    let active = true;
    openPdfDocument(selectedDoc.data).then(async (handle) => {
      try {
        const list: Array<{ pageNum: number; url: string; rotation: number }> = [];
        const maxPreview = Math.min(handle.numPages, 24);
        for (let p = 1; p <= maxPreview; p++) {
          const { dataUrl } = await handle.renderPageToDataUrl(p, 0.35, 'image/jpeg', 0.72);
          if (!active) return;
          list.push({ pageNum: p, url: dataUrl, rotation: 0 });
        }
        setPageThumbs(list);
        setPageOrder(Array.from({ length: handle.numPages }, (_, i) => i));
        setSelectedPages([1]);
      } finally {
        await handle.destroy();
      }
    });

    return () => {
      active = false;
    };
  }, [selectedDoc?.id, mode]);

  const handleRunTool = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (mode === 'create') {
        if (!createTitle.trim() && !createBody.trim() && createImages.length === 0) {
          setErrorMsg(lang === 'ar' ? 'أدخل عنوانًا أو نصًا أو صورة لإنشاء PDF.' : 'Enter a title, text, or image first.');
          setBusy(false);
          return;
        }
        const bytes = await createPdfFromTextAndImages({
          title: createTitle || 'Document',
          bodyText: createBody,
          images: createImages,
        });
        const outName = (createTitle.trim() || 'new_document').replace(/[^\w\u0600-\u06FF-]+/g, '_') + '.pdf';
        await onProducedFile(bytes, outName, 'pdf', 'application/pdf', lang === 'ar' ? 'تم إنشاء ملف PDF جديد' : 'Created new PDF');
        return;
      }

      if (mode === 'merge') {
        const chosen = mergeIds.map((id) => pdfDocs.find((d) => d.id === id)).filter(Boolean) as StoredDocument[];
        if (chosen.length < 2) {
          setErrorMsg(lang === 'ar' ? 'اختر ملفين PDF على الأقل للدمج.' : 'Select at least 2 PDF files to merge.');
          setBusy(false);
          return;
        }
        const bytes = await mergePdfs(chosen.map((d) => d.data));
        await onProducedFile(
          bytes,
          `merged_${Date.now().toString().slice(-4)}.pdf`,
          'pdf',
          'application/pdf',
          `${chosen.length} PDFs merged`
        );
        return;
      }

      if (!selectedDoc) {
        setErrorMsg(lang === 'ar' ? 'اختر ملف PDF أولاً.' : 'Please select a PDF file.');
        setBusy(false);
        return;
      }

      if (mode === 'split') {
        const total = selectedDoc.pageCount;
        const groups: number[][] = [];
        const step = Math.max(1, splitEveryN);
        for (let p = 1; p <= total; p += step) {
          const g: number[] = [];
          for (let k = p; k < p + step && k <= total; k++) g.push(k);
          groups.push(g);
        }
        const parts = await splitPdfByChunks(selectedDoc.data, groups);
        if (parts.length === 0) throw new Error('No pages to split');
        const zip = new JSZip();
        const base = selectedDoc.name.replace(/\.pdf$/i, '');
        const extraFiles = parts.map((pt) => {
          const fname = `${base}_${pt.label}.pdf`;
          zip.file(fname, pt.bytes);
          return { name: fname, data: pt.bytes, mimeType: 'application/pdf' };
        });
        // Save first split PDF as primary result + attach all parts
        await onProducedFile(
          parts[0].bytes,
          `${base}_part1.pdf`,
          'pdf',
          'application/pdf',
          `${parts.length} parts`,
          extraFiles
        );
        return;
      }

      if (mode === 'compress') {
        const handle = await openPdfDocument(selectedDoc.data);
        try {
          const bytes = await compressPdf(
            selectedDoc.data,
            async (pageIdx0, quality, scale) => {
              const { dataUrl, width, height } = await handle.renderPageToDataUrl(
                pageIdx0 + 1,
                scale,
                'image/jpeg',
                quality
              );
              const b64 = dataUrl.split(',')[1];
              const jpgBytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
              return { jpgBytes, width, height };
            },
            compressLevel
          );
          const outName = selectedDoc.name.replace(/\.pdf$/i, '') + '_compressed.pdf';
          const pctSaved = Math.max(
            0,
            Math.round(((selectedDoc.size - bytes.byteLength) / selectedDoc.size) * 100)
          );
          await onProducedFile(
            bytes,
            outName,
            'pdf',
            'application/pdf',
            `${formatBytes(selectedDoc.size)} → ${formatBytes(bytes.byteLength)} (-${pctSaved}%)`
          );
        } finally {
          await handle.destroy();
        }
        return;
      }

      if (mode === 'rotate') {
        const rotMap: Record<number, number> = {};
        for (const t of pageThumbs) {
          if (t.rotation !== 0) rotMap[t.pageNum] = t.rotation;
        }
        const bytes = await rotatePdfPages(selectedDoc.data, rotMap);
        const outName = selectedDoc.name.replace(/\.pdf$/i, '') + '_rotated.pdf';
        await onProducedFile(bytes, outName, 'pdf', 'application/pdf', `${selectedDoc.pageCount} ${dict.pages}`);
        return;
      }

      if (mode === 'extract') {
        const pages = selectedPages.length > 0 ? selectedPages : parsePageRange(rangeText, selectedDoc.pageCount);
        if (pages.length === 0) throw new Error('Select at least 1 page');
        const bytes = await extractPagesFromPdf(selectedDoc.data, pages);
        const outName = selectedDoc.name.replace(/\.pdf$/i, '') + '_extracted.pdf';
        await onProducedFile(bytes, outName, 'pdf', 'application/pdf', `${pages.length} ${dict.pages}`);
        return;
      }

      if (mode === 'delete') {
        const toDel = selectedPages;
        if (toDel.length === 0 || toDel.length >= selectedDoc.pageCount) {
          setErrorMsg(lang === 'ar' ? 'يجب الإبقاء على صفحة واحدة على الأقل.' : 'Must keep at least 1 page.');
          setBusy(false);
          return;
        }
        const bytes = await deletePagesFromPdf(selectedDoc.data, toDel);
        const outName = selectedDoc.name.replace(/\.pdf$/i, '') + '_trimmed.pdf';
        await onProducedFile(
          bytes,
          outName,
          'pdf',
          'application/pdf',
          `${selectedDoc.pageCount - toDel.length} ${dict.pages}`
        );
        return;
      }

      if (mode === 'reorder') {
        const bytes = await reorderPdfPages(selectedDoc.data, pageOrder);
        const outName = selectedDoc.name.replace(/\.pdf$/i, '') + '_reordered.pdf';
        await onProducedFile(bytes, outName, 'pdf', 'application/pdf', `${pageOrder.length} ${dict.pages}`);
        return;
      }

      if (mode === 'pdf-to-word') {
        const handle = await openPdfDocument(selectedDoc.data);
        try {
          const itemsByPage = new Map<number, ExtractedTextItem[]>();
          for (let p = 1; p <= handle.numPages; p++) {
            itemsByPage.set(p, await handle.extractPageTextItems(p));
          }
          const { sheets, plainParagraphsByPage } = extractTablesFromTextItems(itemsByPage);
          const docxBytes = await buildDocxBytes(
            selectedDoc.name.replace(/\.pdf$/i, ''),
            plainParagraphsByPage,
            sheets
          );
          const outName = selectedDoc.name.replace(/\.pdf$/i, '') + '.docx';
          await onProducedFile(
            docxBytes,
            outName,
            'docx',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            `${handle.numPages} ${dict.pages}`
          );
        } finally {
          await handle.destroy();
        }
        return;
      }

      if (mode === 'pdf-to-images') {
        const handle = await openPdfDocument(selectedDoc.data);
        try {
          const base = selectedDoc.name.replace(/\.pdf$/i, '');
          const zip = new JSZip();
          const imgFiles: Array<{ name: string; data: Uint8Array; mimeType: string }> = [];
          for (let p = 1; p <= handle.numPages; p++) {
            const { dataUrl } = await handle.renderPageToDataUrl(p, 1.8, 'image/png');
            const b64 = dataUrl.split(',')[1];
            const pngBytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
            const name = `${base}_page_${p}.png`;
            zip.file(name, pngBytes);
            imgFiles.push({ name, data: pngBytes, mimeType: 'image/png' });
          }

          if (imgFiles.length === 1) {
            await onProducedFile(
              imgFiles[0].data,
              imgFiles[0].name,
              'image',
              'image/png',
              '1 PNG'
            );
          } else {
            const zipBytes = await zip.generateAsync({ type: 'uint8array' });
            await onProducedFile(
              zipBytes,
              `${base}_images.zip`,
              'image',
              'application/zip',
              `${imgFiles.length} PNG`,
              imgFiles
            );
          }
        } finally {
          await handle.destroy();
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  const toolList: Array<{ id: PdfToolMode; label: string; icon: React.ReactNode }> = [
    { id: 'create', label: dict.toolCreatePdf, icon: <FilePlus2 className="w-4 h-4" /> },
    { id: 'merge', label: dict.toolMergePdf, icon: <Combine className="w-4 h-4" /> },
    { id: 'split', label: dict.toolSplitPdf, icon: <Scissors className="w-4 h-4" /> },
    { id: 'compress', label: dict.toolCompressPdf, icon: <Minimize2 className="w-4 h-4" /> },
    { id: 'rotate', label: dict.toolRotatePages, icon: <RotateCw className="w-4 h-4" /> },
    { id: 'extract', label: dict.toolExtractPages, icon: <Copy className="w-4 h-4" /> },
    { id: 'delete', label: dict.toolDeletePages, icon: <Trash2 className="w-4 h-4" /> },
    { id: 'reorder', label: dict.toolReorderPages, icon: <ArrowUp className="w-4 h-4" /> },
    { id: 'pdf-to-word', label: dict.toolPdfToWord, icon: <FileText className="w-4 h-4" /> },
    { id: 'pdf-to-images', label: dict.toolPdfToImages, icon: <ImageIcon className="w-4 h-4" /> },
  ];

  const activeTitle = toolList.find((t) => t.id === mode)?.label ?? dict.allTools;

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px]"
          >
            {dict.back}
          </button>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{activeTitle}</h1>
        </div>
      </div>

      {/* Tool Switcher Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {toolList.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeMode(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] ${
              mode === t.id
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Workspace Card */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-sm">
        {mode === 'create' ? (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                {lang === 'ar' ? 'عنوان المستند' : 'Document Title'}
              </label>
              <input
                type="text"
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: تقرير المشروع الشهري' : 'e.g. Monthly Project Report'}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                {lang === 'ar' ? 'المحتوى النصي' : 'Body Text'}
              </label>
              <textarea
                rows={6}
                value={createBody}
                onChange={(e) => setCreateBody(e.target.value)}
                placeholder={lang === 'ar' ? 'اكتب النص هنا...' : 'Write your document text here...'}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3.5 text-sm"
              />
            </div>

            <div>
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{lang === 'ar' ? 'إرفاق صور (اختياري)' : 'Attach Images (optional)'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  multiple
                  onChange={async (e) => {
                    const files = Array.from(e.target.files ?? []);
                    const loaded = await Promise.all(
                      files.map(async (f) => ({
                        name: f.name,
                        bytes: new Uint8Array(await f.arrayBuffer()),
                        mimeType: f.type,
                      }))
                    );
                    setCreateImages((prev) => [...prev, ...loaded]);
                  }}
                  className="hidden"
                />
              </label>
              {createImages.length > 0 && (
                <p className="mt-2 text-xs text-slate-500">
                  {createImages.map((i) => i.name).join(', ')}
                </p>
              )}
            </div>
          </div>
        ) : mode === 'merge' ? (
          <div className="space-y-3">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'اختر ورتب ملفات PDF المطلوب دمجها:' : 'Select & order PDF files to merge:'}
            </p>
            <div className="space-y-2">
              {pdfDocs.map((d) => {
                const idx = mergeIds.indexOf(d.id);
                const checked = idx !== -1;
                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3"
                  >
                    <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setMergeIds((prev) =>
                            checked ? prev.filter((id) => id !== d.id) : [...prev, d.id]
                          )
                        }
                        className="w-4 h-4 accent-blue-600"
                      />
                      <span className="text-sm font-semibold truncate">{d.name}</span>
                    </label>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {checked ? `#${idx + 1}` : `${d.pageCount}p`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                {dict.selectPdfFile}
              </label>
              <select
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm min-h-[46px]"
              >
                {pdfDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.pageCount} {dict.pages} · {formatBytes(d.size)})
                  </option>
                ))}
              </select>
            </div>

            {mode === 'split' && (
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                  {lang === 'ar' ? 'تقسيم كل (عدد الصفحات):' : 'Pages per split PDF:'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, selectedDoc?.pageCount ?? 1)}
                  value={splitEveryN}
                  onChange={(e) => setSplitEveryN(Math.max(1, Number(e.target.value)))}
                  className="w-32 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm font-mono"
                />
              </div>
            )}

            {mode === 'compress' && (
              <div className="grid grid-cols-3 gap-2">
                {(['low', 'medium', 'high'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setCompressLevel(lvl)}
                    className={`rounded-xl py-2.5 text-xs font-semibold border min-h-[44px] ${
                      compressLevel === lvl
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {lvl === 'low'
                      ? lang === 'ar' ? 'ضغط خفيف (حفظ النصوص)' : 'Light (Lossless)'
                      : lvl === 'medium'
                      ? lang === 'ar' ? 'متوازن' : 'Balanced'
                      : lang === 'ar' ? 'أقصى ضغط' : 'Maximum'}
                  </button>
                ))}
              </div>
            )}

            {(mode === 'rotate' || mode === 'extract' || mode === 'delete') && pageThumbs.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {pageThumbs.map((t) => {
                  const isSelected = selectedPages.includes(t.pageNum);
                  return (
                    <div
                      key={t.pageNum}
                      className={`rounded-2xl border p-2.5 flex flex-col items-center gap-2 ${
                        isSelected && (mode === 'extract' || mode === 'delete')
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <img
                        src={t.url}
                        alt={`Page ${t.pageNum}`}
                        style={{ transform: `rotate(${t.rotation}deg)` }}
                        className="w-full h-32 object-contain rounded-lg bg-slate-50 transition-transform"
                      />
                      <div className="flex items-center justify-between w-full text-xs">
                        <span className="font-mono font-bold tabular-nums">#{t.pageNum}</span>
                        {mode === 'rotate' ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPageThumbs((prev) =>
                                prev.map((x) =>
                                  x.pageNum === t.pageNum ? { ...x, rotation: (x.rotation + 90) % 360 } : x
                                )
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1 text-xs font-semibold"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>90°</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPages((prev) =>
                                prev.includes(t.pageNum)
                                  ? prev.filter((p) => p !== t.pageNum)
                                  : [...prev, t.pageNum].sort((a, b) => a - b)
                              )
                            }
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                              isSelected
                                ? mode === 'delete'
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-blue-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800'
                            }`}
                          >
                            {isSelected ? (lang === 'ar' ? 'محدد' : 'Selected') : (lang === 'ar' ? 'تحديد' : 'Select')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {mode === 'reorder' && pageOrder.length > 0 && (
              <div className="space-y-2">
                {pageOrder.map((origIdx, pos) => {
                  const thumb = pageThumbs.find((t) => t.pageNum === origIdx + 1);
                  return (
                    <div
                      key={`${origIdx}-${pos}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-2.5"
                    >
                      <div className="flex items-center gap-3">
                        {thumb && (
                          <img src={thumb.url} alt={`P${origIdx + 1}`} className="w-10 h-12 object-contain rounded bg-slate-50" />
                        )}
                        <span className="text-sm font-semibold tabular-nums">
                          {lang === 'ar' ? `صفحة ${origIdx + 1}` : `Page ${origIdx + 1}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={pos === 0}
                          onClick={() => {
                            const next = [...pageOrder];
                            [next[pos - 1], next[pos]] = [next[pos], next[pos - 1]];
                            setPageOrder(next);
                          }}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-35"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={pos === pageOrder.length - 1}
                          onClick={() => {
                            const next = [...pageOrder];
                            [next[pos + 1], next[pos]] = [next[pos], next[pos + 1]];
                            setPageOrder(next);
                          }}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-35"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {(mode === 'extract' || mode === 'delete') && pageThumbs.length === 0 && (
              <input
                type="text"
                value={rangeText}
                onChange={(e) => setRangeText(e.target.value)}
                placeholder={dict.pagesPlaceholder}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono"
              />
            )}
          </div>
        )}

        {errorMsg && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{errorMsg}</p>}

        <button
          type="button"
          disabled={busy}
          onClick={handleRunTool}
          className="w-full rounded-2xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-40 transition-colors min-h-[48px]"
        >
          {busy ? '...' : activeTitle}
        </button>
      </div>
    </div>
  );
};
