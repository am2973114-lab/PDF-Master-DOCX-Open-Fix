import type { CellValueType, ExcelCell, ExcelSheetData, ExtractedTextItem } from '../types';
import { hasArabic, normalizeExtractedArabic } from './arabicShaper';

interface RowBucket {
  y: number;
  items: ExtractedTextItem[];
}

export function classifyAndParseCell(rawInput: string): ExcelCell {
  const raw = rawInput.trim();
  if (!raw) {
    return { raw: '', value: '', type: 'text' };
  }

  // Percentage e.g. 15.5% or %15.5
  const pctMatch = raw.match(/^(-?\d[\d,]*(?:\.\d+)?)\s*%$|^%\s*(-?\d[\d,]*(?:\.\d+)?)$/);
  if (pctMatch) {
    const numStr = (pctMatch[1] ?? pctMatch[2]).replace(/,/g, '');
    const num = Number(numStr);
    if (!Number.isNaN(num)) {
      return {
        raw,
        value: num / 100,
        type: 'percentage',
        numFmt: '0.0%',
      };
    }
  }

  // Currency e.g. $1,250.00 | 1,250 ر.س | SAR 450 | €99.50 | 450 ج.م | 120 AED
  const currencyRegex =
    /^(?:([$€£¥])|([A-Z]{3})|(ر\.س|د\.إ|ج\.م|د\.ك|ر\.ق|د\.ب|ل\.ل))\s*(-?\d[\d,]*(?:\.\d+)?)$|^(-?\d[\d,]*(?:\.\d+)?)\s*(?:([$€£¥])|([A-Z]{3})|(ر\.س|د\.إ|ج\.م|د\.ك|ر\.ق|د\.ب|ل\.ل))$/;
  const curMatch = raw.match(currencyRegex);
  if (curMatch) {
    const symbol =
      curMatch[1] || curMatch[2] || curMatch[3] || curMatch[6] || curMatch[7] || curMatch[8] || '';
    const numStr = (curMatch[4] || curMatch[5] || '').replace(/,/g, '');
    const num = Number(numStr);
    if (!Number.isNaN(num) && numStr !== '') {
      return {
        raw,
        value: num,
        type: 'currency',
        currencySymbol: symbol,
        numFmt: symbol === '$' || symbol === '€' || symbol === '£' ? `${symbol}#,##0.00` : `#,##0.00 "${symbol}"`,
      };
    }
  }

  // Date e.g. 2026-11-21 or 21/11/2026 or 2026/11/21
  if (/^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})$/.test(raw)) {
    return {
      raw,
      value: raw,
      type: 'date',
    };
  }

  // Plain number e.g. 1,250 or -42.5 (but preserve leading zeros like invoice IDs "00123" as text if > 1 char starting with 0 without decimal)
  if (/^-?\d{1,3}(?:,\d{3})*(?:\.\d+)?$|^-?\d+(?:\.\d+)?$/.test(raw)) {
    if (/^0\d+$/.test(raw)) {
      return { raw, value: raw, type: 'text' };
    }
    const num = Number(raw.replace(/,/g, ''));
    if (!Number.isNaN(num)) {
      return {
        raw,
        value: num,
        type: 'number',
        numFmt: raw.includes('.') ? '#,##0.00' : '#,##0',
      };
    }
  }

  return { raw, value: raw, type: 'text' };
}

function groupItemsIntoRows(items: ExtractedTextItem[]): RowBucket[] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const buckets: RowBucket[] = [];

  for (const item of sorted) {
    if (!item.str.trim()) continue;
    const tol = Math.max(4, (item.height || 10) * 0.55);
    const existing = buckets.find((b) => Math.abs(b.y - item.y) <= tol);
    if (existing) {
      existing.items.push(item);
      existing.y = existing.items.reduce((s, it) => s + it.y, 0) / existing.items.length;
    } else {
      buckets.push({ y: item.y, items: [item] });
    }
  }

  for (const b of buckets) {
    b.items.sort((a, c) => a.x - c.x);
  }
  return buckets;
}

/**
 * Merges adjacent text fragments within the same row that belong to the same cell
 * (gap smaller than a typical column gap), then clusters X centers across rows
 * to reconstruct crisp column boundaries.
 */
function mergeAdjacentInRow(items: ExtractedTextItem[]): ExtractedTextItem[] {
  if (items.length <= 1) return items;
  const merged: ExtractedTextItem[] = [];
  let current = { ...items[0] };

  for (let i = 1; i < items.length; i++) {
    const next = items[i];
    const currentEnd = current.x + current.width;
    const gap = next.x - currentEnd;
    const spaceThreshold = Math.max(8, (current.height || 10) * 0.85);
    if (gap <= spaceThreshold) {
      current = {
        ...current,
        str: `${current.str}${gap > 2 ? ' ' : ''}${next.str}`,
        width: Math.max(current.width, next.x + next.width - current.x),
      };
    } else {
      merged.push(current);
      current = { ...next };
    }
  }
  merged.push(current);
  return merged;
}

function clusterColumnAnchors(rows: ExtractedTextItem[][]): number[] {
  const centers: number[] = [];
  for (const r of rows) {
    for (const item of r) {
      centers.push(item.x + item.width / 2);
    }
  }
  if (centers.length === 0) return [];
  centers.sort((a, b) => a - b);

  const anchors: number[][] = [];
  const colTol = 22;
  for (const c of centers) {
    const lastGroup = anchors[anchors.length - 1];
    if (lastGroup && Math.abs(c - lastGroup[lastGroup.length - 1]) <= colTol) {
      lastGroup.push(c);
    } else {
      anchors.push([c]);
    }
  }

  return anchors.map((grp) => grp.reduce((s, v) => s + v, 0) / grp.length);
}

function buildGridFromRowSegment(
  segmentRows: ExtractedTextItem[][],
  pageNumber: number,
  tableIndex: number
): ExcelSheetData | null {
  if (segmentRows.length < 2) return null;

  const anchors = clusterColumnAnchors(segmentRows);
  if (anchors.length < 2) return null;

  const matrix: string[][] = segmentRows.map((rowItems) => {
    const rowCells = new Array<string>(anchors.length).fill('');
    for (const item of rowItems) {
      const center = item.x + item.width / 2;
      let bestCol = 0;
      let bestDist = Infinity;
      for (let c = 0; c < anchors.length; c++) {
        const d = Math.abs(center - anchors[c]);
        if (d < bestDist) {
          bestDist = d;
          bestCol = c;
        }
      }
      const cleanStr = normalizeExtractedArabic(item.str);
      rowCells[bestCol] = rowCells[bestCol] ? `${rowCells[bestCol]} ${cleanStr}`.trim() : cleanStr;
    }
    return rowCells;
  });

  // Prune completely empty columns
  const nonEmptyColIndices: number[] = [];
  for (let c = 0; c < anchors.length; c++) {
    if (matrix.some((r) => r[c].trim().length > 0)) {
      nonEmptyColIndices.push(c);
    }
  }
  if (nonEmptyColIndices.length < 2) return null;

  const prunedMatrix = matrix.map((r) => nonEmptyColIndices.map((ci) => r[ci]));

  // Detect if RTL (majority Arabic text)
  const sampleText = prunedMatrix.flat().join(' ');
  const isRtl = hasArabic(sampleText);

  // If RTL and coordinates were ordered left-to-right visually, reverse columns so logical first column is index 0
  const orderedMatrix = isRtl ? prunedMatrix.map((r) => [...r].reverse()) : prunedMatrix;

  const headers = orderedMatrix[0].map((h, idx) => h.trim() || (isRtl ? `عمود ${idx + 1}` : `Column ${idx + 1}`));
  const bodyRows = orderedMatrix.slice(1).map((r) => r.map((cell) => classifyAndParseCell(cell)));

  if (bodyRows.length === 0) return null;

  const colWidths = headers.map((h, colIdx) => {
    const maxLen = Math.max(
      h.length,
      ...bodyRows.map((row) => (row[colIdx]?.raw ?? '').length)
    );
    return Math.min(44, Math.max(11, maxLen + 4));
  });

  const sheetTitle = isRtl
    ? `جدول ص${pageNumber}${tableIndex > 1 ? ` (${tableIndex})` : ''}`
    : `Page ${pageNumber} Table ${tableIndex}`;

  return {
    id: `sheet-p${pageNumber}-t${tableIndex}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: sheetTitle.slice(0, 31),
    rtl: isRtl,
    headers,
    rows: bodyRows,
    colWidths,
    pageNumber,
  };
}

/**
 * Extracts one or more structured ExcelSheetData tables per page from positioned PDF text items.
 * Splits separate tables on the same page whenever there is a vertical gap or single-column heading break.
 */
export function extractTablesFromTextItems(itemsByPage: Map<number, ExtractedTextItem[]>): {
  sheets: ExcelSheetData[];
  plainParagraphsByPage: Map<number, string[]>;
} {
  const sheets: ExcelSheetData[] = [];
  const plainParagraphsByPage = new Map<number, string[]>();

  const pageNumbers = Array.from(itemsByPage.keys()).sort((a, b) => a - b);

  for (const pageNumber of pageNumbers) {
    const rawItems = itemsByPage.get(pageNumber) ?? [];
    const rowBuckets = groupItemsIntoRows(rawItems);
    const mergedRows = rowBuckets.map((b) => ({
      y: b.y,
      items: mergeAdjacentInRow(b.items),
    }));

    const paragraphs: string[] = [];
    for (const r of mergedRows) {
      const line = r.items.map((it) => normalizeExtractedArabic(it.str)).join(' ').trim();
      if (line) paragraphs.push(line);
    }
    plainParagraphsByPage.set(pageNumber, paragraphs);

    // Segment candidate table blocks (consecutive rows with >= 2 columns and bounded vertical spacing)
    const segments: ExtractedTextItem[][][] = [];
    let currentSegment: ExtractedTextItem[][] = [];
    let prevY: number | null = null;

    for (const row of mergedRows) {
      const isTableLike = row.items.length >= 2;
      const verticalGap = prevY !== null ? row.y - prevY : 0;
      const isLargeVerticalBreak = prevY !== null && verticalGap > 42;

      if (isTableLike && !isLargeVerticalBreak) {
        currentSegment.push(row.items);
        prevY = row.y;
      } else {
        if (currentSegment.length >= 2) {
          segments.push(currentSegment);
        }
        currentSegment = isTableLike ? [row.items] : [];
        prevY = isTableLike ? row.y : null;
      }
    }
    if (currentSegment.length >= 2) {
      segments.push(currentSegment);
    }

    let tableCount = 0;
    for (const seg of segments) {
      const sheet = buildGridFromRowSegment(seg, pageNumber, tableCount + 1);
      if (sheet) {
        tableCount++;
        sheets.push(sheet);
      }
    }
  }

  return { sheets, plainParagraphsByPage };
}
