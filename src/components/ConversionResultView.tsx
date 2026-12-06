import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Home,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { formatBytes } from '../engines/pageRangeParser';
import type { Dictionary } from '../i18n/translations';
import type { ConversionResultState, Language } from '../types';

interface ConversionResultViewProps {
  result: ConversionResultState;
  dict: Dictionary;
  lang: Language;
  onOpen: () => void;
  onShare: () => Promise<void>;
  onSaveCopy: () => void;
  onReconvert: () => void;
  onBackHome: () => void;
}

export const ConversionResultView: React.FC<ConversionResultViewProps> = ({
  result,
  dict,
  lang,
  onOpen,
  onShare,
  onSaveCopy,
  onReconvert,
  onBackHome,
}) => {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleShare = async () => {
    await onShare();
    setStatusMessage(lang === 'ar' ? 'تمت المشاركة أو تنزيل الملف بنجاح' : 'Shared or downloaded successfully');
    setTimeout(() => setStatusMessage(null), 2500);
  };

  const handleSaveCopy = () => {
    onSaveCopy();
    setStatusMessage(lang === 'ar' ? 'تم حفظ نسخة من الملف على جهازك' : 'Copy saved to device');
    setTimeout(() => setStatusMessage(null), 2500);
  };

  return (
    <div className="max-w-xl mx-auto py-8 px-4">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm text-center">
        <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-9 h-9" />
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          {dict.conversionSuccess}
        </h1>

        <div className="mt-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 p-4 text-start">
          <div className="text-xs text-slate-500 dark:text-slate-400">{dict.fileNameLabel}</div>
          <div className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100 break-all font-mono">
            {result.fileName}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{result.kind.toUpperCase()}</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(result.size)}</span>
            <span aria-hidden="true">·</span>
            <span>{result.summaryText}</span>
          </div>
        </div>

        {statusMessage && (
          <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {statusMessage}
          </p>
        )}

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors min-h-[48px]"
          >
            <ExternalLink className="w-4 h-4" />
            <span>{dict.open}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveCopy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors min-h-[48px]"
          >
            <Download className="w-4 h-4" />
            <span>{dict.saveCopy}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors min-h-[46px]"
          >
            <Share2 className="w-4 h-4" />
            <span>{dict.share}</span>
          </button>

          <button
            type="button"
            onClick={onReconvert}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors min-h-[46px]"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{dict.reconvert}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px]"
        >
          <Home className="w-4 h-4" />
          <span>{dict.backHome}</span>
        </button>
      </div>
    </div>
  );
};
