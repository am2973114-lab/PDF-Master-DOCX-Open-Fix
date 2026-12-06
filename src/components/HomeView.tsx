import React, { useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Combine,
  Copy,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Minimize2,
  MoreVertical,
  PenLine,
  Plus,
  RotateCw,
  ScanText,
  Scissors,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import { formatBytes } from '../engines/pageRangeParser';
import type { Dictionary } from '../i18n/translations';
import type { Language, PdfToolMode, StoredDocument } from '../types';

interface HomeViewProps {
  docs: StoredDocument[];
  dict: Dictionary;
  lang: Language;
  onOpenImportModal: () => void;
  onOpenDocument: (doc: StoredDocument) => void;
  onEditDocument: (doc: StoredDocument) => void;
  onConvertPdfToExcel: (doc?: StoredDocument, forceOcr?: boolean) => void;
  onConvertExcelToPdf: (doc?: StoredDocument) => void;
  onOpenTool: (tool: PdfToolMode, doc?: StoredDocument) => void;
  onToggleFavorite: (doc: StoredDocument) => void;
  onRenameDocument: (doc: StoredDocument, newName: string) => void;
  onShareDocument: (doc: StoredDocument) => void;
  onDeleteDocument: (doc: StoredDocument) => void;
  onViewAllFiles: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  docs,
  dict,
  lang,
  onOpenImportModal,
  onOpenDocument,
  onEditDocument,
  onConvertPdfToExcel,
  onConvertExcelToPdf,
  onOpenTool,
  onToggleFavorite,
  onRenameDocument,
  onShareDocument,
  onDeleteDocument,
  onViewAllFiles,
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<StoredDocument | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const recentDocs = docs.slice(0, 6);
  const favoriteDocs = docs.filter((d) => d.isFavorite).slice(0, 4);
  const firstPdf = docs.find((d) => d.kind === 'pdf');
  const firstXlsx = docs.find((d) => d.kind === 'xlsx');

  const formatDate = (ts: number) =>
    new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));

  const toolsGrid: Array<{
    id: string;
    label: string;
    icon: React.ReactNode;
    accent: string;
    onClick: () => void;
  }> = [
    {
      id: 'open-pdf',
      label: dict.toolOpenPdf,
      icon: <FolderOpen className="w-5 h-5" />,
      accent: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
      onClick: onOpenImportModal,
    },
    {
      id: 'pdf-to-excel',
      label: dict.toolPdfToExcel,
      icon: <FileSpreadsheet className="w-5 h-5" />,
      accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
      onClick: () => onConvertPdfToExcel(firstPdf, false),
    },
    {
      id: 'ocr-to-excel',
      label: dict.toolOcrToExcel,
      icon: <ScanText className="w-5 h-5" />,
      accent: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60',
      onClick: () => onConvertPdfToExcel(firstPdf, true),
    },
    {
      id: 'excel-to-pdf',
      label: dict.toolExcelToPdf,
      icon: <FileCheck2 className="w-5 h-5" />,
      accent: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60',
      onClick: () => onConvertExcelToPdf(firstXlsx),
    },
    {
      id: 'edit-pdf',
      label: dict.toolEditPdf,
      icon: <PenLine className="w-5 h-5" />,
      accent: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
      onClick: () => (firstPdf ? onEditDocument(firstPdf) : onOpenImportModal()),
    },
    {
      id: 'pdf-to-word',
      label: dict.toolPdfToWord,
      icon: <FileText className="w-5 h-5" />,
      accent: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60',
      onClick: () => onOpenTool('pdf-to-word', firstPdf),
    },
    {
      id: 'pdf-to-images',
      label: dict.toolPdfToImages,
      icon: <ImageIcon className="w-5 h-5" />,
      accent: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
      onClick: () => onOpenTool('pdf-to-images', firstPdf),
    },
    {
      id: 'create-pdf',
      label: dict.toolCreatePdf,
      icon: <FilePlus2 className="w-5 h-5" />,
      accent: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60',
      onClick: () => onOpenTool('create'),
    },
    {
      id: 'merge-pdf',
      label: dict.toolMergePdf,
      icon: <Combine className="w-5 h-5" />,
      accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
      onClick: () => onOpenTool('merge', firstPdf),
    },
    {
      id: 'split-pdf',
      label: dict.toolSplitPdf,
      icon: <Scissors className="w-5 h-5" />,
      accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
      onClick: () => onOpenTool('split', firstPdf),
    },
    {
      id: 'compress-pdf',
      label: dict.toolCompressPdf,
      icon: <Minimize2 className="w-5 h-5" />,
      accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
      onClick: () => onOpenTool('compress', firstPdf),
    },
    {
      id: 'rotate-pages',
      label: dict.toolRotatePages,
      icon: <RotateCw className="w-5 h-5" />,
      accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
      onClick: () => onOpenTool('rotate', firstPdf),
    },
    {
      id: 'extract-pages',
      label: dict.toolExtractPages,
      icon: <Copy className="w-5 h-5" />,
      accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
      onClick: () => onOpenTool('extract', firstPdf),
    },
    {
      id: 'delete-pages',
      label: dict.toolDeletePages,
      icon: <Trash2 className="w-5 h-5" />,
      accent: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60',
      onClick: () => onOpenTool('delete', firstPdf),
    },
    {
      id: 'reorder-pages',
      label: dict.toolReorderPages,
      icon: <ArrowUpDown className="w-5 h-5" />,
      accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
      onClick: () => onOpenTool('reorder', firstPdf),
    },
    {
      id: 'share-files',
      label: dict.toolShareFiles,
      icon: <Share2 className="w-5 h-5" />,
      accent: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
      onClick: onViewAllFiles,
    },
  ];

  const DirectionalChevron = lang === 'ar' ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-8 pb-24 lg:pb-10">
      {/* Primary Conversion & Editing Hero Strip */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight [text-wrap:balance]">
              {lang === 'ar'
                ? 'حول ملفات PDF إلى جداول Excel قابلة للتحرير بدقة عالية'
                : 'Convert PDF tables into editable Excel workbooks with precision'}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'ar'
                ? 'قارئ ومحرر PDF متكامل، واستخراج ذكي للجداول العربية والإنجليزية مع OCR متقدم ومعالجة محلية سريعة.'
                : 'Complete PDF reader, visual editor, smart table extractor, and bilingual Arabic/English OCR built for real documents.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onConvertPdfToExcel(firstPdf, false)}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
            >
              <FileSpreadsheet className="w-5 h-5" />
              <span>{dict.toolPdfToExcel}</span>
            </button>

            <button
              type="button"
              onClick={onOpenImportModal}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
            >
              <Plus className="w-5 h-5" />
              <span>{dict.newOrImport}</span>
            </button>
          </div>
        </div>
      </section>

      {/* All Tools Grid */}
      <section aria-labelledby="all-tools-heading">
        <div className="flex items-center justify-between mb-4">
          <h2 id="all-tools-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {dict.allTools}
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8 gap-3">
          {toolsGrid.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={tool.onClick}
              className="group flex flex-col items-center justify-center gap-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-center hover:border-blue-500/60 dark:hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors min-h-[96px]"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${tool.accent}`}>
                {tool.icon}
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                {tool.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Files */}
      <section aria-labelledby="recent-files-heading">
        <div className="flex items-center justify-between mb-4">
          <h2 id="recent-files-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {dict.recentFiles}
          </h2>
          <button
            type="button"
            onClick={onViewAllFiles}
            className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 min-h-[40px] px-2"
          >
            <span>{dict.viewAll}</span>
            <DirectionalChevron className="w-4 h-4" />
          </button>
        </div>

        {recentDocs.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{dict.noFilesTitle}</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{dict.noFilesDesc}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {recentDocs.map((doc) => (
              <div
                key={doc.id}
                className="relative rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                {/* Page 1 Thumbnail */}
                <button
                  type="button"
                  onClick={() => onOpenDocument(doc)}
                  aria-label={`${dict.open} ${doc.name}`}
                  className="w-16 h-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center"
                >
                  {doc.thumbnailUrl ? (
                    <img
                      src={doc.thumbnailUrl}
                      alt={doc.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : doc.kind === 'xlsx' ? (
                    <FileSpreadsheet className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <FileText className="w-7 h-7 text-rose-600 dark:text-rose-400" />
                  )}
                </button>

                {/* Metadata */}
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="text-start w-full group"
                  >
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400">
                      {doc.name}
                    </div>
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {doc.kind.toUpperCase()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(doc.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(doc.updatedAt)}</span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-2">
                    {doc.kind === 'pdf' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onConvertPdfToExcel(doc, false)}
                          className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap py-1"
                        >
                          {dict.toolPdfToExcel}
                        </button>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onEditDocument(doc)}
                          className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap py-1"
                        >
                          {dict.edit}
                        </button>
                      </>
                    ) : doc.kind === 'xlsx' ? (
                      <button
                        type="button"
                        onClick={() => onConvertExcelToPdf(doc)}
                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap py-1"
                      >
                        {dict.toolExcelToPdf}
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Favorite & 3-dot Menu */}
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(doc)}
                    aria-label={doc.isFavorite ? `Remove ${doc.name} from favorites` : `Add ${doc.name} to favorites`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Star
                      className={`w-4 h-4 ${doc.isFavorite ? 'fill-amber-400 text-amber-500' : ''}`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenMenuId(openMenuId === doc.id ? null : doc.id)}
                    aria-label={`Options for ${doc.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </div>

                {openMenuId === doc.id && (
                  <div
                    className="absolute top-14 end-3 z-30 w-48 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5"
                    onMouseLeave={() => setOpenMenuId(null)}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        onOpenDocument(doc);
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      {dict.open}
                    </button>
                    {doc.kind === 'pdf' && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          onConvertPdfToExcel(doc, false);
                        }}
                        className="w-full px-4 py-2.5 text-start text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        {dict.convertToExcel}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        setRenameTarget(doc);
                        setRenameValue(doc.name);
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      {dict.rename}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        onShareDocument(doc);
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      {dict.share}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        onDeleteDocument(doc);
                      }}
                      className="w-full px-4 py-2.5 text-start text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    >
                      {dict.delete}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Favorites Strip */}
      {favoriteDocs.length > 0 && (
        <section aria-labelledby="favorites-heading">
          <h2 id="favorites-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-3">
            {dict.favoriteFiles}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {favoriteDocs.map((doc) => (
              <button
                key={`fav-${doc.id}`}
                type="button"
                onClick={() => onOpenDocument(doc)}
                className="flex items-center gap-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 text-start hover:border-blue-500/60 transition-colors"
              >
                <Star className="w-4 h-4 fill-amber-400 text-amber-500 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {doc.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {doc.kind.toUpperCase()} · {formatBytes(doc.size)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-3">
              {dict.rename}
            </h3>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {dict.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (renameValue.trim()) {
                    onRenameDocument(renameTarget, renameValue.trim());
                  }
                  setRenameTarget(null);
                }}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                {dict.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
