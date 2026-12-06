import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Columns3,
  Download,
  FileSpreadsheet,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  addSheetColumn,
  addSheetRow,
  deleteSheetColumn,
  deleteSheetRow,
  moveSheetColumn,
  updateSheetCell,
  updateSheetHeader,
} from '../engines/excelEngine';
import type { Dictionary } from '../i18n/translations';
import type { ExcelWorkbookData, Language } from '../types';

interface ExcelEditorViewProps {
  workbook: ExcelWorkbookData;
  dict: Dictionary;
  lang: Language;
  onChangeWorkbook: (next: ExcelWorkbookData) => void;
  onExportXlsx: (workbook: ExcelWorkbookData) => void;
  onBack: () => void;
}

export const ExcelEditorView: React.FC<ExcelEditorViewProps> = ({
  workbook,
  dict,
  lang,
  onChangeWorkbook,
  onExportXlsx,
  onBack,
}) => {
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  const [selectedCol, setSelectedCol] = useState<number | null>(null);

  const activeSheet = workbook.sheets[activeSheetIdx] ?? workbook.sheets[0];

  if (!activeSheet) {
    return null;
  }

  const updateCurrentSheet = (updater: (sheet: typeof activeSheet) => typeof activeSheet) => {
    const nextSheets = workbook.sheets.map((s, idx) => (idx === activeSheetIdx ? updater(s) : s));
    onChangeWorkbook({ ...workbook, sheets: nextSheets });
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-10">
      {/* Top Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] whitespace-nowrap"
          >
            {dict.back}
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              {dict.excelPreviewTitle}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {workbook.fileName} · {dict.renameHeaderHint}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onExportXlsx(workbook)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Download className="w-4 h-4" />
          <span>{dict.exportXlsx}</span>
        </button>
      </div>

      {/* Spreadsheet Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => updateCurrentSheet(addSheetRow)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap min-h-[40px]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{dict.addRow}</span>
        </button>

        <button
          type="button"
          disabled={selectedRow === null || activeSheet.rows.length <= 1}
          onClick={() => {
            if (selectedRow !== null) {
              updateCurrentSheet((s) => deleteSheetRow(s, selectedRow));
              setSelectedRow(null);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-100 disabled:opacity-40 whitespace-nowrap min-h-[40px]"
        >
          <Minus className="w-3.5 h-3.5" />
          <span>{dict.deleteRow}</span>
        </button>

        <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

        <button
          type="button"
          onClick={() => updateCurrentSheet((s) => addSheetColumn(s))}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap min-h-[40px]"
        >
          <Columns3 className="w-3.5 h-3.5" />
          <span>{dict.addCol}</span>
        </button>

        <button
          type="button"
          disabled={selectedCol === null || activeSheet.headers.length <= 1}
          onClick={() => {
            if (selectedCol !== null) {
              updateCurrentSheet((s) => deleteSheetColumn(s, selectedCol));
              setSelectedCol(null);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-100 disabled:opacity-40 whitespace-nowrap min-h-[40px]"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>{dict.deleteCol}</span>
        </button>

        <button
          type="button"
          disabled={selectedCol === null || selectedCol <= 0}
          onClick={() => {
            if (selectedCol !== null && selectedCol > 0) {
              updateCurrentSheet((s) => moveSheetColumn(s, selectedCol, -1));
              setSelectedCol(selectedCol - 1);
            }
          }}
          aria-label={dict.moveColRight}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 min-h-[40px]"
        >
          {lang === 'ar' ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          disabled={selectedCol === null || selectedCol >= activeSheet.headers.length - 1}
          onClick={() => {
            if (selectedCol !== null && selectedCol < activeSheet.headers.length - 1) {
              updateCurrentSheet((s) => moveSheetColumn(s, selectedCol, 1));
              setSelectedCol(selectedCol + 1);
            }
          }}
          aria-label={dict.moveColLeft}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 min-h-[40px]"
        >
          {lang === 'ar' ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Sheet Tabs */}
      {workbook.sheets.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {workbook.sheets.map((sheet, idx) => (
            <button
              key={sheet.id}
              type="button"
              onClick={() => {
                setActiveSheetIdx(idx);
                setSelectedRow(null);
                setSelectedCol(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                idx === activeSheetIdx
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{sheet.name}</span>
            </button>
          ))}
        </div>
      )}

      {/* Editable Grid */}
      <div
        dir={activeSheet.rtl ? 'rtl' : 'ltr'}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto shadow-sm"
      >
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700">
              <th className="w-10 px-2 py-2.5 text-center text-xs font-mono text-slate-400 border-e border-slate-200 dark:border-slate-700">
                #
              </th>
              {activeSheet.headers.map((header, colIdx) => (
                <th
                  key={`h-${colIdx}`}
                  onClick={() => setSelectedCol(colIdx)}
                  className={`min-w-[130px] border-e border-slate-200 dark:border-slate-700 p-1 transition-colors ${
                    selectedCol === colIdx ? 'bg-blue-50 dark:bg-blue-950/60' : ''
                  }`}
                >
                  <input
                    type="text"
                    value={header}
                    onFocus={() => setSelectedCol(colIdx)}
                    onChange={(e) =>
                      updateCurrentSheet((s) => updateSheetHeader(s, colIdx, e.target.value))
                    }
                    aria-label={`Header ${colIdx + 1}`}
                    className="w-full bg-transparent px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg"
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {activeSheet.rows.map((row, rowIdx) => (
              <tr
                key={`r-${rowIdx}`}
                onClick={() => setSelectedRow(rowIdx)}
                className={`transition-colors ${
                  selectedRow === rowIdx
                    ? 'bg-blue-50/50 dark:bg-blue-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <td className="px-2 py-2 text-center text-xs font-mono text-slate-400 border-e border-slate-200 dark:border-slate-800 tabular-nums">
                  {rowIdx + 1}
                </td>
                {activeSheet.headers.map((_, colIdx) => {
                  const cell = row[colIdx] ?? { raw: '', value: '', type: 'text' as const };
                  const isNumeric =
                    cell.type === 'number' || cell.type === 'currency' || cell.type === 'percentage';
                  return (
                    <td
                      key={`c-${rowIdx}-${colIdx}`}
                      onClick={() => {
                        setSelectedRow(rowIdx);
                        setSelectedCol(colIdx);
                      }}
                      className={`border-e border-slate-200 dark:border-slate-800 p-1 ${
                        selectedCol === colIdx ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <input
                        type="text"
                        value={cell.raw}
                        onFocus={() => {
                          setSelectedRow(rowIdx);
                          setSelectedCol(colIdx);
                        }}
                        onChange={(e) =>
                          updateCurrentSheet((s) => updateSheetCell(s, rowIdx, colIdx, e.target.value))
                        }
                        aria-label={`Row ${rowIdx + 1} Column ${colIdx + 1}`}
                        className={`w-full bg-transparent px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg ${
                          isNumeric ? 'font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400' : ''
                        }`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
