import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  PenLine,
  RotateCw,
  Search,
  Share2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { openPdfDocument, type LoadedPdfHandle } from '../engines/pdfReaderService';
import type { Dictionary } from '../i18n/translations';
import type { Language, StoredDocument } from '../types';

interface PdfReaderViewProps {
  doc: StoredDocument;
  dict: Dictionary;
  lang: Language;
  onOpenEditor: () => void;
  onConvertToExcel: () => void;
  onRotatePersist: (pageNum: number, delta: number) => Promise<void>;
  onBack: () => void;
}

export const PdfReaderView: React.FC<PdfReaderViewProps> = ({
  doc,
  dict,
  lang,
  onOpenEditor,
  onConvertToExcel,
  onRotatePersist,
  onBack,
}) => {
  const [handle, setHandle] = useState<LoadedPdfHandle | null>(null);
  const [numPages, setNumPages] = useState(doc.pageCount || 1);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.15);
  const [pageRotation, setPageRotation] = useState(0);
  const [rendering, setRendering] = useState(true);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [matchPages, setMatchPages] = useState<number[]>([]);
  const [matchIdx, setMatchIdx] = useState(0);

  const [textDrawerOpen, setTextDrawerOpen] = useState(false);
  const [pageText, setPageText] = useState('');
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    let loaded: LoadedPdfHandle | null = null;
    setRendering(true);

    openPdfDocument(doc.data)
      .then((h) => {
        if (!active) {
          void h.destroy();
          return;
        }
        loaded = h;
        setHandle(h);
        setNumPages(h.numPages);
        setCurrentPage(1);
        setPageRotation(0);
      })
      .catch((err) => {
        console.error('Failed to open PDF:', err);
        setRendering(false);
      });

    return () => {
      active = false;
      if (loaded) void loaded.destroy();
    };
  }, [doc.id, doc.data]);

  useEffect(() => {
    if (!handle || !canvasRef.current) return;
    let cancelled = false;
    setRendering(true);

    handle
      .renderPageToCanvas(currentPage, canvasRef.current, scale, pageRotation)
      .then(() => {
        if (!cancelled) setRendering(false);
      })
      .catch(() => {
        if (!cancelled) setRendering(false);
      });

    handle.extractPagePlainText(currentPage).then((txt) => {
      if (!cancelled) setPageText(txt);
    });

    return () => {
      cancelled = true;
    };
  }, [handle, currentPage, scale, pageRotation]);

  const handleSearch = async () => {
    if (!handle || !searchQuery.trim()) {
      setMatchPages([]);
      return;
    }
    const q = searchQuery.trim().toLowerCase();
    const hits: number[] = [];
    for (let p = 1; p <= handle.numPages; p++) {
      const txt = await handle.extractPagePlainText(p);
      if (txt.toLowerCase().includes(q)) hits.push(p);
    }
    setMatchPages(hits);
    setMatchIdx(0);
    if (hits.length > 0) setCurrentPage(hits[0]);
  };

  const handleCopyText = async () => {
    if (!pageText) return;
    await navigator.clipboard.writeText(pageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShareText = async () => {
    if (!pageText) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: doc.name, text: pageText });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await handleCopyText();
  };

  const handleRotate = async () => {
    const next = (pageRotation + 90) % 360;
    setPageRotation(next);
    await onRotatePersist(currentPage, 90);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-7.5rem)] lg:h-[calc(100vh-5.5rem)] gap-3">
      {/* Top Reader Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px]"
          >
            {dict.back}
          </button>
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate max-w-[180px] sm:max-w-xs">
            {doc.name}
          </h1>
        </div>

        {/* Center Zoom & Page Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            aria-label="Previous page"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-35"
          >
            {lang === 'ar' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          <span className="px-2 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
            {currentPage} / {numPages}
          </span>

          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
            disabled={currentPage >= numPages}
            aria-label="Next page"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-35"
          >
            {lang === 'ar' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
            aria-label={dict.zoomOut}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}
            aria-label={dict.zoomIn}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleRotate}
            aria-label={dict.rotatePage}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label={dict.searchInPdf}
            className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl ${
              searchOpen
                ? 'bg-blue-600 text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>
        </div>

        {/* Action Shortcuts */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTextDrawerOpen((v) => !v)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px] whitespace-nowrap"
          >
            {dict.extractedText}
          </button>

          <button
            type="button"
            onClick={onOpenEditor}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 min-h-[38px] whitespace-nowrap"
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>{dict.edit}</span>
          </button>

          <button
            type="button"
            onClick={onConvertToExcel}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 min-h-[38px] whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{dict.toolPdfToExcel}</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      {searchOpen && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder={dict.searchInPdf}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSearch}
            className="rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            {lang === 'ar' ? 'بحث' : 'Find'}
          </button>
          {matchPages.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                {matchIdx + 1}/{matchPages.length} {dict.matchesFound}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = (matchIdx + 1) % matchPages.length;
                  setMatchIdx(next);
                  setCurrentPage(matchPages[next]);
                }}
                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800"
              >
                →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Split Viewport: Canvas + Optional Selectable Text Drawer */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
        <div className="flex-1 min-h-0 rounded-2xl bg-slate-200/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-auto p-4 flex justify-center items-start relative">
          {rendering && (
            <div className="absolute top-3 end-3 rounded-lg bg-slate-900/80 text-white px-2.5 py-1 text-xs">
              ...
            </div>
          )}
          <canvas
            ref={canvasRef}
            data-testid="pdf-reader-canvas"
            className="shadow-lg bg-white rounded-sm max-w-none"
          />
        </div>

        {textDrawerOpen && (
          <aside className="w-full lg:w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 shrink-0 max-h-64 lg:max-h-full">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {dict.extractedText}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? dict.copied : dict.copyText}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareText}
                  aria-label={dict.shareText}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <textarea
              readOnly
              value={pageText || (lang === 'ar' ? 'لا يوجد نص قابل للتحديد في هذه الصفحة (قد تكون صورة ممسوحة).' : 'No selectable text on this page (may be scanned).')}
              className="flex-1 w-full resize-none rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs leading-relaxed text-slate-800 dark:text-slate-200 focus:outline-none"
            />
          </aside>
        )}
      </div>
    </div>
  );
};
