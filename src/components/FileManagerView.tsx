import React, { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  Search,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import { formatBytes } from '../engines/pageRangeParser';
import type { Dictionary } from '../i18n/translations';
import type { Language, StoredDocument } from '../types';

interface FileManagerViewProps {
  docs: StoredDocument[];
  dict: Dictionary;
  lang: Language;
  onOpenImportModal: () => void;
  onOpenDocument: (doc: StoredDocument) => void;
  onConvertPdfToExcel: (doc: StoredDocument) => void;
  onConvertExcelToPdf: (doc: StoredDocument) => void;
  onToggleFavorite: (doc: StoredDocument) => void;
  onRenameDocument: (doc: StoredDocument, newName: string) => void;
  onShareDocument: (doc: StoredDocument) => void;
  onDownloadDocument: (doc: StoredDocument) => void;
  onDeleteDocument: (doc: StoredDocument) => void;
}

type FilterTab = 'all' | 'pdf' | 'xlsx' | 'converted' | 'favorites';
type SortField = 'date' | 'name' | 'size';

export const FileManagerView: React.FC<FileManagerViewProps> = ({
  docs,
  dict,
  lang,
  onOpenImportModal,
  onOpenDocument,
  onConvertPdfToExcel,
  onConvertExcelToPdf,
  onToggleFavorite,
  onRenameDocument,
  onShareDocument,
  onDownloadDocument,
  onDeleteDocument,
}) => {
  const [tab, setTab] = useState<FilterTab>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [renameDoc, setRenameDoc] = useState<StoredDocument | null>(null);
  const [renameText, setRenameText] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = docs.filter((d) => {
      if (tab === 'pdf' && d.kind !== 'pdf') return false;
      if (tab === 'xlsx' && d.kind !== 'xlsx') return false;
      if (tab === 'converted' && !d.isConverted) return false;
      if (tab === 'favorites' && !d.isFavorite) return false;
      if (q && !d.name.toLowerCase().includes(q)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'size') cmp = a.size - b.size;
      else cmp = a.updatedAt - b.updatedAt;
      return sortAsc ? cmp : -cmp;
    });
  }, [docs, tab, query, sortBy, sortAsc]);

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: 'all', label: dict.tabAll },
    { id: 'pdf', label: dict.tabPdf },
    { id: 'xlsx', label: dict.tabExcel },
    { id: 'converted', label: dict.tabConverted },
    { id: 'favorites', label: dict.tabFavorites },
  ];

  const formatDate = (ts: number) =>
    new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(ts));

  return (
    <div className="space-y-5 pb-24 lg:pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          {dict.navFiles}
        </h1>
        <button
          type="button"
          onClick={onOpenImportModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          <span>{dict.newOrImport}</span>
        </button>
      </div>

      {/* Tabs + Search + Sort Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                tab === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={dict.searchFiles}
              aria-label={dict.searchFiles}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ps-10 pe-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortField)}
              aria-label="Sort field"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[44px]"
            >
              <option value="date">{dict.sortByDate}</option>
              <option value="name">{dict.sortByName}</option>
              <option value="size">{dict.sortBySize}</option>
            </select>
            <button
              type="button"
              onClick={() => setSortAsc((v) => !v)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[44px] whitespace-nowrap"
            >
              {sortAsc ? '↑' : '↓'}
            </button>
          </div>
        </div>
      </div>

      {/* File List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
          <p className="text-base font-bold text-slate-900 dark:text-slate-100">{dict.noFilesTitle}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{dict.noFilesDesc}</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenDocument(doc)}
                  className="w-12 h-14 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center"
                >
                  {doc.thumbnailUrl ? (
                    <img
                      src={doc.thumbnailUrl}
                      alt={doc.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : doc.kind === 'xlsx' ? (
                    <FileSpreadsheet className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <FileText className="w-6 h-6 text-rose-600 dark:text-rose-400" />
                  )}
                </button>

                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="text-start text-sm font-bold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 truncate block max-w-full"
                  >
                    {doc.name}
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {doc.kind.toUpperCase()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(doc.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(doc.updatedAt)}</span>
                    {doc.isConverted && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          {dict.tabConverted}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                {doc.kind === 'pdf' && (
                  <button
                    type="button"
                    onClick={() => onConvertPdfToExcel(doc)}
                    className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap min-h-[40px]"
                  >
                    {dict.toolPdfToExcel}
                  </button>
                )}
                {doc.kind === 'xlsx' && (
                  <button
                    type="button"
                    onClick={() => onConvertExcelToPdf(doc)}
                    className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/60 whitespace-nowrap min-h-[40px]"
                  >
                    {dict.toolExcelToPdf}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleFavorite(doc)}
                  aria-label={`${dict.tabFavorites} ${doc.name}`}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Star className={`w-4 h-4 ${doc.isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRenameDoc(doc);
                    setRenameText(doc.name);
                  }}
                  aria-label={`${dict.rename} ${doc.name}`}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Pencil className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onShareDocument(doc)}
                  aria-label={`${dict.share} ${doc.name}`}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onDownloadDocument(doc)}
                  aria-label={`${dict.download} ${doc.name}`}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteDocument(doc)}
                  aria-label={`${dict.delete} ${doc.name}`}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {renameDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-3">
              {dict.rename}
            </h3>
            <input
              type="text"
              value={renameText}
              onChange={(e) => setRenameText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameDoc(null)}
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {dict.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (renameText.trim()) onRenameDocument(renameDoc, renameText.trim());
                  setRenameDoc(null);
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
