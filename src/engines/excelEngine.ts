import * as XLSX from 'xlsx';
import type { ExcelCell, ExcelSheetData, ExcelWorkbookData } from '../types';
import { hasArabic } from './arabicShaper';
import { classifyAndParseCell } from './tableExtractor';

function sanitizeSheetName(name: string, used: Set<string>): string {
  // Excel sheet names cannot contain \ / ? * [ ] : and max 31 chars
  let base = name.replace(/[\\/?*[\]:]/g, ' ').trim() || 'Sheet';
  base = base.slice(0, 31);
  let candidate = base;
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` ${counter}`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    counter++;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function buildXlsxBytes(workbookData: ExcelWorkbookData): Uint8Array {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  const sheets = workbookData.sheets.length > 0
    ? workbookData.sheets
    : [{
        id: 'empty',
        name: 'Sheet1',
        rtl: false,
        headers: ['Column 1'],
        rows: [[{ raw: '', value: '', type: 'text' as const }]],
        colWidths: [18],
      }];

  for (const sheet of sheets) {
    const sheetName = sanitizeSheetName(sheet.name, usedNames);
    const aoa: Array<Array<string | number>> = [
      sheet.headers,
      ...sheet.rows.map((r) => r.map((c) => c.value)),
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Apply numeric / currency / percentage formats cell by cell
    for (let rIdx = 0; rIdx < sheet.rows.length; rIdx++) {
      for (let cIdx = 0; cIdx < sheet.headers.length; cIdx++) {
        const cellMeta = sheet.rows[rIdx]?.[cIdx];
        if (!cellMeta) continue;
        const addr = XLSX.utils.encode_cell({ r: rIdx + 1, c: cIdx });
        const wsCell = ws[addr];
        if (wsCell && cellMeta.numFmt && typeof cellMeta.value === 'number') {
          wsCell.t = 'n';
          wsCell.v = cellMeta.value;
          wsCell.z = cellMeta.numFmt;
        }
      }
    }

    // Column widths
    ws['!cols'] = sheet.headers.map((h, idx) => {
      const configured = sheet.colWidths[idx];
      if (configured) return { wch: configured };
      const maxLen = Math.max(h.length, ...sheet.rows.map((r) => String(r[idx]?.raw ?? '').length));
      return { wch: Math.min(45, Math.max(12, maxLen + 4)) };
    });

    // Enable RTL view in Excel/LibreOffice/Google Sheets when Arabic is primary
    if (sheet.rtl) {
      ws['!views'] = [{ rightToLeft: true }];
    }

    // Enable AutoFilter on header row
    if (sheet.headers.length > 0 && sheet.rows.length > 0) {
      const endRef = XLSX.utils.encode_cell({ r: sheet.rows.length, c: sheet.headers.length - 1 });
      ws['!autofilter'] = { ref: `A1:${endRef}` };
    }

    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}

export function parseXlsxBytes(bytes: Uint8Array, fileName: string): ExcelWorkbookData {
  const wb = XLSX.read(bytes, { type: 'array' });
  const sheets: ExcelSheetData[] = wb.SheetNames.map((sheetName, idx) => {
    const ws = wb.Sheets[sheetName];
    const aoa = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(ws, {
      header: 1,
      defval: '',
      raw: false,
    });

    const nonEmptyRows = aoa.filter((row) => row.some((v) => String(v ?? '').trim() !== ''));
    const maxCols = Math.max(1, ...nonEmptyRows.map((r) => r.length));

    const headerRow = nonEmptyRows[0] ?? ['Column 1'];
    const headers = Array.from({ length: maxCols }, (_, c) => {
      const val = String(headerRow[c] ?? '').trim();
      return val || `Col ${c + 1}`;
    });

    const bodyRows: ExcelCell[][] = nonEmptyRows.slice(1).map((row) =>
      Array.from({ length: maxCols }, (_, c) => classifyAndParseCell(String(row[c] ?? '')))
    );

    const sample = [headers.join(' '), ...bodyRows.slice(0, 5).flat().map((c) => c.raw)].join(' ');
    const isRtl = hasArabic(sample) || Boolean((ws['!views'] as Array<{ rightToLeft?: boolean }> | undefined)?.some((v) => v.rightToLeft));

    const colWidths = headers.map((h, cIdx) => {
      const maxLen = Math.max(h.length, ...bodyRows.map((r) => (r[cIdx]?.raw ?? '').length));
      return Math.min(44, Math.max(12, maxLen + 4));
    });

    return {
      id: `imported-sheet-${idx}-${Date.now()}`,
      name: sheetName,
      rtl: isRtl,
      headers,
      rows: bodyRows.length > 0 ? bodyRows : [headers.map(() => classifyAndParseCell(''))],
      colWidths,
    };
  });

  return { fileName, sheets };
}

export function createOcrTablesWorkbook(
  fileName: string,
  tables: Array<{ title: string; pageNumber: number; rtl: boolean; headers: string[]; rows: string[][] }>
): ExcelWorkbookData {
  const sheets: ExcelSheetData[] = tables.map((t, idx) => {
    const colCount = Math.max(1, t.headers.length, ...t.rows.map((r) => r.length));
    const headers = Array.from({ length: colCount }, (_, c) => (t.headers[c] ?? '').trim() || `Col ${c + 1}`);
    const rows: ExcelCell[][] = t.rows.map((r) =>
      Array.from({ length: colCount }, (_, c) => classifyAndParseCell(String(r[c] ?? '')))
    );
    const colWidths = headers.map((h, c) =>
      Math.min(44, Math.max(12, Math.max(h.length, ...rows.map((r) => (r[c]?.raw ?? '').length)) + 4))
    );
    return {
      id: `ocr-sheet-${idx}-${Date.now()}`,
      name: (t.title || `Table ${idx + 1}`).slice(0, 31),
      rtl: t.rtl || hasArabic(headers.join(' ')),
      headers,
      rows,
      colWidths,
      pageNumber: t.pageNumber,
    };
  });

  return { fileName, sheets };
}

// Pure spreadsheet editing operations
export function updateSheetCell(
  sheet: ExcelSheetData,
  rowIndex: number,
  colIndex: number,
  newValue: string
): ExcelSheetData {
  const nextRows = sheet.rows.map((r, rIdx) => {
    if (rIdx !== rowIndex) return r;
    return r.map((cell, cIdx) => (cIdx === colIndex ? classifyAndParseCell(newValue) : cell));
  });
  return { ...sheet, rows: nextRows };
}

export function updateSheetHeader(
  sheet: ExcelSheetData,
  colIndex: number,
  newHeader: string
): ExcelSheetData {
  const nextHeaders = sheet.headers.map((h, cIdx) => (cIdx === colIndex ? newHeader : h));
  return { ...sheet, headers: nextHeaders };
}

export function addSheetRow(sheet: ExcelSheetData): ExcelSheetData {
  const emptyRow = sheet.headers.map(() => classifyAndParseCell(''));
  return { ...sheet, rows: [...sheet.rows, emptyRow] };
}

export function deleteSheetRow(sheet: ExcelSheetData, rowIndex: number): ExcelSheetData {
  if (sheet.rows.length <= 1) return sheet;
  return { ...sheet, rows: sheet.rows.filter((_, idx) => idx !== rowIndex) };
}

export function addSheetColumn(sheet: ExcelSheetData, headerName?: string): ExcelSheetData {
  const label = headerName || (sheet.rtl ? `عمود ${sheet.headers.length + 1}` : `Column ${sheet.headers.length + 1}`);
  return {
    ...sheet,
    headers: [...sheet.headers, label],
    rows: sheet.rows.map((r) => [...r, classifyAndParseCell('')]),
    colWidths: [...sheet.colWidths, 14],
  };
}

export function deleteSheetColumn(sheet: ExcelSheetData, colIndex: number): ExcelSheetData {
  if (sheet.headers.length <= 1) return sheet;
  return {
    ...sheet,
    headers: sheet.headers.filter((_, idx) => idx !== colIndex),
    rows: sheet.rows.map((r) => r.filter((_, idx) => idx !== colIndex)),
    colWidths: sheet.colWidths.filter((_, idx) => idx !== colIndex),
  };
}

export function moveSheetColumn(
  sheet: ExcelSheetData,
  colIndex: number,
  direction: -1 | 1
): ExcelSheetData {
  const target = colIndex + direction;
  if (target < 0 || target >= sheet.headers.length) return sheet;

  const swap = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    const tmp = copy[colIndex];
    copy[colIndex] = copy[target];
    copy[target] = tmp;
    return copy;
  };

  return {
    ...sheet,
    headers: swap(sheet.headers),
    rows: sheet.rows.map((r) => swap(r)),
    colWidths: swap(sheet.colWidths),
  };
}
