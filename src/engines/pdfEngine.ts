import fontkit from '@pdf-lib/fontkit';
import {
  degrees,
  PDFDocument,
  PDFFont,
  PDFPage,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import type { ExcelWorkbookData, PdfAnnotation } from '../types';
import { hasArabic, shapeArabicForPdfLib } from './arabicShaper';

let cachedRegularFont: Uint8Array | null = null;
let cachedBoldFont: Uint8Array | null = null;

async function loadUnicodeFonts(): Promise<{ regular: Uint8Array | null; bold: Uint8Array | null }> {
  if (!cachedRegularFont) {
    try {
      const res = await fetch('/fonts/DejaVuSans.ttf');
      if (res.ok) cachedRegularFont = new Uint8Array(await res.arrayBuffer());
    } catch {
      cachedRegularFont = null;
    }
  }
  if (!cachedBoldFont) {
    try {
      const res = await fetch('/fonts/DejaVuSans-Bold.ttf');
      if (res.ok) cachedBoldFont = new Uint8Array(await res.arrayBuffer());
    } catch {
      cachedBoldFont = null;
    }
  }
  return { regular: cachedRegularFont, bold: cachedBoldFont };
}

async function embedAppFonts(pdfDoc: PDFDocument): Promise<{ regular: PDFFont; bold: PDFFont }> {
  pdfDoc.registerFontkit(fontkit);
  const { regular, bold } = await loadUnicodeFonts();

  const regularFont = regular
    ? await pdfDoc.embedFont(regular, { subset: true })
    : await pdfDoc.embedFont(StandardFonts.Helvetica);

  const boldFont = bold
    ? await pdfDoc.embedFont(bold, { subset: true })
    : await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  return { regular: regularFont, bold: boldFont };
}

function hexToRgbColor(hex: string) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return rgb(0.1, 0.1, 0.1);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

function drawSmartText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  size: number,
  font: PDFFont,
  color = rgb(0.08, 0.1, 0.15),
  align: 'left' | 'right' | 'center' = 'left',
  boxWidth = 0
) {
  const shaped = hasArabic(text) ? shapeArabicForPdfLib(text) : text;
  let drawX = x;
  try {
    const textWidth = font.widthOfTextAtSize(shaped, size);
    if (align === 'right' && boxWidth > 0) {
      drawX = x + boxWidth - textWidth;
    } else if (align === 'center' && boxWidth > 0) {
      drawX = x + (boxWidth - textWidth) / 2;
    }
    page.drawText(shaped, { x: drawX, y, size, font, color });
  } catch {
    // Fallback stripping unsupported chars if font couldn't load
    const asciiSafe = shaped.replace(/[^\x20-\x7E]/g, '?');
    page.drawText(asciiSafe, { x: drawX, y, size, font, color });
  }
}

export async function createPdfFromTextAndImages(options: {
  title: string;
  bodyText: string;
  images?: Array<{ bytes: Uint8Array; mimeType: string }>;
  pageSize?: 'A4' | 'Letter';
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const { regular, bold } = await embedAppFonts(pdfDoc);
  const dims: [number, number] = options.pageSize === 'Letter' ? [612, 792] : [595.28, 841.89];

  let page = pdfDoc.addPage(dims);
  const margin = 48;
  const contentWidth = dims[0] - margin * 2;
  let y = dims[1] - margin;

  if (options.title.trim()) {
    const rtlTitle = hasArabic(options.title);
    drawSmartText(
      page,
      options.title.trim(),
      margin,
      y - 20,
      18,
      bold,
      rgb(0.11, 0.25, 0.68),
      rtlTitle ? 'right' : 'left',
      contentWidth
    );
    y -= 42;
    page.drawLine({
      start: { x: margin, y },
      end: { x: dims[0] - margin, y },
      thickness: 1,
      color: rgb(0.85, 0.88, 0.94),
    });
    y -= 24;
  }

  const lines = options.bodyText.split(/\r?\n/);
  for (const rawLine of lines) {
    if (y < margin + 24) {
      page = pdfDoc.addPage(dims);
      y = dims[1] - margin;
    }
    const line = rawLine.trim();
    if (!line) {
      y -= 14;
      continue;
    }
    const isRtl = hasArabic(line);
    // Simple word wrap by char budget
    const maxChars = 72;
    const words = line.split(' ');
    let currentLine = '';
    for (const w of words) {
      if ((currentLine + ' ' + w).trim().length > maxChars && currentLine) {
        drawSmartText(page, currentLine, margin, y, 11.5, regular, rgb(0.12, 0.15, 0.22), isRtl ? 'right' : 'left', contentWidth);
        y -= 18;
        if (y < margin + 24) {
          page = pdfDoc.addPage(dims);
          y = dims[1] - margin;
        }
        currentLine = w;
      } else {
        currentLine = currentLine ? `${currentLine} ${w}` : w;
      }
    }
    if (currentLine) {
      drawSmartText(page, currentLine, margin, y, 11.5, regular, rgb(0.12, 0.15, 0.22), isRtl ? 'right' : 'left', contentWidth);
      y -= 18;
    }
  }

  if (options.images && options.images.length > 0) {
    for (const img of options.images) {
      const embedded = img.mimeType.includes('png')
        ? await pdfDoc.embedPng(img.bytes)
        : await pdfDoc.embedJpg(img.bytes);
      const scale = Math.min(contentWidth / embedded.width, (dims[1] - margin * 2) / embedded.height, 1);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      if (y - drawH < margin) {
        page = pdfDoc.addPage(dims);
        y = dims[1] - margin;
      }
      page.drawImage(embedded, {
        x: margin + (contentWidth - drawW) / 2,
        y: y - drawH,
        width: drawW,
        height: drawH,
      });
      y -= drawH + 18;
    }
  }

  return pdfDoc.save();
}

export async function mergePdfs(buffers: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
    const indices = src.getPageIndices();
    const copied = await merged.copyPages(src, indices);
    for (const page of copied) {
      merged.addPage(page);
    }
  }
  return merged.save();
}

export async function extractPagesFromPdf(buffer: Uint8Array, pageNumbers1Based: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const total = src.getPageCount();
  const validIndices = pageNumbers1Based
    .map((p) => p - 1)
    .filter((idx) => idx >= 0 && idx < total);

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, validIndices);
  for (const page of copied) {
    out.addPage(page);
  }
  return out.save();
}

export async function deletePagesFromPdf(buffer: Uint8Array, pagesToDelete1Based: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const toDelete = new Set(pagesToDelete1Based.map((p) => p - 1));
  const keepIndices = src.getPageIndices().filter((idx) => !toDelete.has(idx));
  if (keepIndices.length === 0) {
    throw new Error('Cannot delete all pages from PDF');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keepIndices);
  for (const page of copied) {
    out.addPage(page);
  }
  return out.save();
}

export async function reorderPdfPages(buffer: Uint8Array, newOrderZeroBased: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, newOrderZeroBased);
  for (const page of copied) {
    out.addPage(page);
  }
  return out.save();
}

export async function rotatePdfPages(
  buffer: Uint8Array,
  rotationsByPage1Based: Record<number, number>
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const pages = doc.getPages();
  pages.forEach((page, idx) => {
    const delta = rotationsByPage1Based[idx + 1] ?? 0;
    if (delta !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + delta) % 360));
    }
  });
  return doc.save();
}

export async function splitPdfByChunks(
  buffer: Uint8Array,
  groups: number[][]
): Promise<Array<{ label: string; bytes: Uint8Array }>> {
  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const total = src.getPageCount();
  const results: Array<{ label: string; bytes: Uint8Array }> = [];

  for (let i = 0; i < groups.length; i++) {
    const indices = groups[i]
      .map((p) => p - 1)
      .filter((idx) => idx >= 0 && idx < total);
    if (indices.length === 0) continue;
    const chunkDoc = await PDFDocument.create();
    const copied = await chunkDoc.copyPages(src, indices);
    for (const p of copied) chunkDoc.addPage(p);
    const bytes = await chunkDoc.save();
    results.push({ label: `part-${i + 1}`, bytes });
  }
  return results;
}

export async function compressPdf(
  buffer: Uint8Array,
  renderPageAsJpeg?: (pageIndex0: number, quality: number, scale: number) => Promise<{ jpgBytes: Uint8Array; width: number; height: number }>,
  level: 'low' | 'medium' | 'high' = 'medium'
): Promise<Uint8Array> {
  if (level === 'low' || !renderPageAsJpeg) {
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    doc.setTitle('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setProducer('PDF Master');
    return doc.save({ useObjectStreams: true });
  }

  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const pageCount = src.getPageCount();
  const out = await PDFDocument.create();
  const quality = level === 'high' ? 0.55 : 0.74;
  const scale = level === 'high' ? 1.15 : 1.45;

  for (let i = 0; i < pageCount; i++) {
    const origPage = src.getPage(i);
    const { width, height } = origPage.getSize();
    const rendered = await renderPageAsJpeg(i, quality, scale);
    const img = await out.embedJpg(rendered.jpgBytes);
    const page = out.addPage([width, height]);
    page.drawImage(img, { x: 0, y: 0, width, height });
  }
  const compressedBytes = await out.save({ useObjectStreams: true });
  // Return whichever is smaller so compression never inflates text-only PDFs!
  return compressedBytes.byteLength < buffer.byteLength ? compressedBytes : await (await PDFDocument.load(buffer, { ignoreEncryption: true })).save({ useObjectStreams: true });
}

export async function applyEditsToPdf(buffer: Uint8Array, annotations: PdfAnnotation[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const { regular, bold } = await embedAppFonts(doc);
  const serifFont = await doc.embedFont(StandardFonts.TimesRoman);
  const monoFont = await doc.embedFont(StandardFonts.Courier);
  const pages = doc.getPages();

  for (const ann of annotations) {
    const page = pages[ann.pageNumber - 1];
    if (!page) continue;
    const { width: pw, height: ph } = page.getSize();
    const color = hexToRgbColor(ann.color || '#1D4ED8');

    const px = ann.x * pw;
    const pyTop = ann.y * ph;
    const w = ann.width * pw;
    const h = ann.height * ph;
    const pyPdf = ph - pyTop - h;

    if (ann.type === 'highlight') {
      page.drawRectangle({
        x: px,
        y: pyPdf,
        width: Math.max(8, w),
        height: Math.max(8, h),
        color,
        opacity: ann.opacity ?? 0.32,
      });
    } else if (ann.type === 'underline') {
      page.drawLine({
        start: { x: px, y: pyPdf + 2 },
        end: { x: px + Math.max(12, w), y: pyPdf + 2 },
        thickness: Math.max(1.5, ann.strokeWidth ?? 2),
        color,
      });
    } else if (ann.type === 'strike') {
      page.drawLine({
        start: { x: px, y: pyPdf + h / 2 },
        end: { x: px + Math.max(12, w), y: pyPdf + h / 2 },
        thickness: Math.max(1.5, ann.strokeWidth ?? 2),
        color,
      });
    } else if (ann.type === 'rect') {
      page.drawRectangle({
        x: px,
        y: pyPdf,
        width: Math.max(10, w),
        height: Math.max(10, h),
        borderColor: color,
        borderWidth: ann.strokeWidth ?? 2,
      });
    } else if (ann.type === 'circle') {
      page.drawEllipse({
        x: px + w / 2,
        y: pyPdf + h / 2,
        xScale: Math.max(6, w / 2),
        yScale: Math.max(6, h / 2),
        borderColor: color,
        borderWidth: ann.strokeWidth ?? 2,
      });
    } else if (ann.type === 'arrow') {
      const startX = px;
      const startY = ph - pyTop;
      const endX = px + w;
      const endY = ph - (pyTop + h);
      const thickness = ann.strokeWidth ?? 2.5;
      page.drawLine({ start: { x: startX, y: startY }, end: { x: endX, y: endY }, thickness, color });
      const angle = Math.atan2(endY - startY, endX - startX);
      const headLen = 10;
      page.drawLine({
        start: { x: endX, y: endY },
        end: {
          x: endX - headLen * Math.cos(angle - Math.PI / 6),
          y: endY - headLen * Math.sin(angle - Math.PI / 6),
        },
        thickness,
        color,
      });
      page.drawLine({
        start: { x: endX, y: endY },
        end: {
          x: endX - headLen * Math.cos(angle + Math.PI / 6),
          y: endY - headLen * Math.sin(angle + Math.PI / 6),
        },
        thickness,
        color,
      });
    } else if (ann.type === 'pen' && ann.points && ann.points.length > 1) {
      const thickness = ann.strokeWidth ?? 2.5;
      for (let i = 1; i < ann.points.length; i++) {
        const p0 = ann.points[i - 1];
        const p1 = ann.points[i];
        page.drawLine({
          start: { x: p0.x * pw, y: ph - p0.y * ph },
          end: { x: p1.x * pw, y: ph - p1.y * ph },
          thickness,
          color,
        });
      }
    } else if (ann.type === 'text' && ann.text) {
      const fontSize = ann.fontSize ?? 14;
      const useArabic = hasArabic(ann.text);
      const chosenFont = useArabic
        ? ann.bold
          ? bold
          : regular
        : ann.fontFamily === 'serif'
        ? serifFont
        : ann.fontFamily === 'mono'
        ? monoFont
        : ann.bold
        ? bold
        : regular;

      const drawY = ph - pyTop - fontSize;
      drawSmartText(page, ann.text, px, drawY, fontSize, chosenFont, color, 'left', 0);

      if (ann.underline) {
        const shaped = useArabic ? shapeArabicForPdfLib(ann.text) : ann.text;
        let tw = 40;
        try {
          tw = chosenFont.widthOfTextAtSize(shaped, fontSize);
        } catch {
          tw = ann.text.length * fontSize * 0.5;
        }
        page.drawLine({
          start: { x: px, y: drawY - 2 },
          end: { x: px + tw, y: drawY - 2 },
          thickness: 1.2,
          color,
        });
      }
    } else if (ann.type === 'note' && ann.text) {
      const boxW = Math.max(120, w);
      const boxH = Math.max(46, h);
      const boxY = ph - pyTop - boxH;
      page.drawRectangle({
        x: px,
        y: boxY,
        width: boxW,
        height: boxH,
        color: rgb(0.99, 0.96, 0.78),
        borderColor: rgb(0.85, 0.65, 0.12),
        borderWidth: 1,
      });
      drawSmartText(page, ann.text, px + 6, boxY + boxH - 16, 10, regular, rgb(0.2, 0.15, 0.05), hasArabic(ann.text) ? 'right' : 'left', boxW - 12);
    } else if ((ann.type === 'signature' || ann.type === 'image') && ann.imageDataUrl) {
      const base64 = ann.imageDataUrl.split(',')[1];
      if (!base64) continue;
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const embedded = ann.imageDataUrl.includes('image/png')
        ? await doc.embedPng(bytes)
        : await doc.embedJpg(bytes);
      page.drawImage(embedded, {
        x: px,
        y: pyPdf,
        width: Math.max(24, w),
        height: Math.max(20, h),
      });
    }
  }

  return doc.save();
}

export async function excelToPdf(
  workbook: ExcelWorkbookData,
  options: {
    sheetIndices: number[];
    paperSize: 'A4' | 'Letter';
    orientation: 'portrait' | 'landscape';
    marginSize: 'narrow' | 'normal' | 'wide';
  }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const { regular, bold } = await embedAppFonts(pdfDoc);

  const baseDims = options.paperSize === 'Letter' ? [612, 792] : [595.28, 841.89];
  const dims: [number, number] =
    options.orientation === 'landscape' ? [baseDims[1], baseDims[0]] : [baseDims[0], baseDims[1]];

  const margin = options.marginSize === 'narrow' ? 24 : options.marginSize === 'wide' ? 56 : 38;
  const usableWidth = dims[0] - margin * 2;
  const rowHeight = 24;
  const headerHeight = 28;

  for (const sIdx of options.sheetIndices) {
    const sheet = workbook.sheets[sIdx];
    if (!sheet) continue;

    const colCount = Math.max(1, sheet.headers.length);
    const totalWeight = sheet.colWidths.reduce((s, w) => s + (w || 12), 0);
    const colWidthsPt = sheet.headers.map((_, c) => ((sheet.colWidths[c] || 12) / totalWeight) * usableWidth);

    // Order visually: if RTL, first logical column goes on the right
    const visualOrder = sheet.rtl
      ? Array.from({ length: colCount }, (_, i) => colCount - 1 - i)
      : Array.from({ length: colCount }, (_, i) => i);

    let page = pdfDoc.addPage(dims);
    let cursorY = dims[1] - margin;

    const drawPageTitleAndTableHeader = () => {
      drawSmartText(
        page,
        sheet.name,
        margin,
        cursorY - 16,
        14,
        bold,
        rgb(0.11, 0.25, 0.68),
        sheet.rtl ? 'right' : 'left',
        usableWidth
      );
      cursorY -= 30;

      // Table Header Row
      let cx = margin;
      for (const logicalCol of visualOrder) {
        const cw = colWidthsPt[logicalCol];
        page.drawRectangle({
          x: cx,
          y: cursorY - headerHeight,
          width: cw,
          height: headerHeight,
          color: rgb(0.11, 0.28, 0.65),
          borderColor: rgb(0.8, 0.85, 0.93),
          borderWidth: 0.6,
        });
        const label = (sheet.headers[logicalCol] ?? '').slice(0, 24);
        drawSmartText(
          page,
          label,
          cx + 5,
          cursorY - headerHeight + 9,
          9.5,
          bold,
          rgb(1, 1, 1),
          sheet.rtl ? 'right' : 'left',
          cw - 10
        );
        cx += cw;
      }
      cursorY -= headerHeight;
    };

    drawPageTitleAndTableHeader();

    for (let rIdx = 0; rIdx < sheet.rows.length; rIdx++) {
      if (cursorY - rowHeight < margin + 16) {
        page = pdfDoc.addPage(dims);
        cursorY = dims[1] - margin;
        drawPageTitleAndTableHeader();
      }

      const row = sheet.rows[rIdx];
      let cx = margin;
      const isAlt = rIdx % 2 === 1;

      for (const logicalCol of visualOrder) {
        const cw = colWidthsPt[logicalCol];
        page.drawRectangle({
          x: cx,
          y: cursorY - rowHeight,
          width: cw,
          height: rowHeight,
          color: isAlt ? rgb(0.96, 0.97, 0.99) : rgb(1, 1, 1),
          borderColor: rgb(0.84, 0.87, 0.92),
          borderWidth: 0.5,
        });

        const cellText = String(row[logicalCol]?.raw ?? '').slice(0, 28);
        const isNum = row[logicalCol]?.type === 'number' || row[logicalCol]?.type === 'currency' || row[logicalCol]?.type === 'percentage';
        drawSmartText(
          page,
          cellText,
          cx + 5,
          cursorY - rowHeight + 8,
          9,
          regular,
          rgb(0.1, 0.14, 0.2),
          isNum ? 'center' : sheet.rtl ? 'right' : 'left',
          cw - 10
        );
        cx += cw;
      }
      cursorY -= rowHeight;
    }
  }

  return pdfDoc.save();
}

/**
 * Generates realistic multi-page sample PDFs (Arabic + English tables) with real selectable text.
 */
export async function generateSampleDocuments(): Promise<{
  arabicSalesPdf: Uint8Array;
  englishFinancialPdf: Uint8Array;
}> {
  // 1. Arabic Sales & Invoice Report PDF (2 pages, 2 distinct tables)
  const arDoc = await PDFDocument.create();
  const { regular: arReg, bold: arBold } = await embedAppFonts(arDoc);
  const p1 = arDoc.addPage([595.28, 841.89]);

  drawSmartText(p1, 'تقرير المبيعات والفواتير الشهري - 2026', 44, 785, 16, arBold, rgb(0.11, 0.25, 0.68), 'right', 507);
  drawSmartText(p1, 'شركة النخبة للتقنية والتجارة · الرقم الضريبي: 3004819204', 44, 762, 10, arReg, rgb(0.38, 0.43, 0.52), 'right', 507);

  const drawPdfTable = (
    page: PDFPage,
    startY: number,
    headers: string[],
    rows: string[][],
    colWidths: number[],
    rtl: boolean,
    fontReg: PDFFont,
    fontBold: PDFFont
  ) => {
    const startX = 44;
    const rowH = 28;
    const order = rtl ? headers.map((_, i) => headers.length - 1 - i) : headers.map((_, i) => i);

    let cx = startX;
    for (const idx of order) {
      const cw = colWidths[idx];
      page.drawRectangle({
        x: cx,
        y: startY - rowH,
        width: cw,
        height: rowH,
        color: rgb(0.11, 0.28, 0.65),
        borderColor: rgb(0.8, 0.85, 0.92),
        borderWidth: 0.7,
      });
      drawSmartText(page, headers[idx], cx + 6, startY - rowH + 9, 10, fontBold, rgb(1, 1, 1), rtl ? 'right' : 'left', cw - 12);
      cx += cw;
    }

    let cy = startY - rowH;
    for (let r = 0; r < rows.length; r++) {
      cx = startX;
      for (const idx of order) {
        const cw = colWidths[idx];
        page.drawRectangle({
          x: cx,
          y: cy - rowH,
          width: cw,
          height: rowH,
          color: r % 2 === 1 ? rgb(0.96, 0.97, 0.99) : rgb(1, 1, 1),
          borderColor: rgb(0.84, 0.87, 0.92),
          borderWidth: 0.6,
        });
        drawSmartText(page, rows[r][idx], cx + 6, cy - rowH + 9, 9.5, fontReg, rgb(0.1, 0.13, 0.18), rtl ? 'right' : 'left', cw - 12);
        cx += cw;
      }
      cy -= rowH;
    }
    return cy;
  };

  drawSmartText(p1, 'جدول 1: تفاصيل فواتير المبيعات', 44, 722, 12, arBold, rgb(0.05, 0.35, 0.25), 'right', 507);
  drawPdfTable(
    p1,
    705,
    ['رقم', 'المنتج', 'الكمية', 'السعر', 'الإجمالي'],
    [
      ['101', 'جهاز لوحي برو', '4', '2500 ر.س', '10000 ر.س'],
      ['102', 'شاشة عرض 4K', '6', '1850 ر.س', '11100 ر.س'],
      ['103', 'لوحة مفاتيح ذكية', '12', '320 ر.س', '3840 ر.س'],
      ['104', 'طابعة ليزر مكتبية', '3', '1400 ر.س', '4200 ر.س'],
      ['105', 'محطة شحن سريعة', '15', '190 ر.س', '2850 ر.س'],
    ],
    [55, 175, 72, 100, 105],
    true,
    arReg,
    arBold
  );

  drawSmartText(p1, 'جدول 2: ملخص الخصومات والضريبة حسب الفرع', 44, 470, 12, arBold, rgb(0.05, 0.35, 0.25), 'right', 507);
  drawPdfTable(
    p1,
    452,
    ['الفرع', 'التاريخ', 'نسبة الخصم', 'الضريبة', 'الصافي'],
    [
      ['فرع الرياض', '2026-11-01', '5.0%', '15.0%', '18420 ر.س'],
      ['فرع جدة', '2026-11-05', '7.5%', '15.0%', '9350 ر.س'],
      ['فرع الدمام', '2026-11-12', '3.0%', '15.0%', '4220 ر.س'],
    ],
    [115, 100, 92, 85, 115],
    true,
    arReg,
    arBold
  );

  const p2 = arDoc.addPage([595.28, 841.89]);
  drawSmartText(p2, 'ملحق المخزون والموردين - الصفحة الثانية', 44, 785, 14, arBold, rgb(0.11, 0.25, 0.68), 'right', 507);
  drawPdfTable(
    p2,
    745,
    ['الكود', 'الصنف', 'المخزون', 'حد الطلب', 'التكلفة'],
    [
      ['SKU-01', 'كابل شبكات Cat6', '140', '30', '25 ر.س'],
      ['SKU-02', 'قرص تخزين SSD 1TB', '42', '15', '340 ر.س'],
      ['SKU-03', 'راوتر واي فاي 7', '18', '10', '680 ر.س'],
      ['SKU-04', 'حامل شاشة مزدوج', '27', '8', '210 ر.س'],
    ],
    [85, 175, 80, 80, 87],
    true,
    arReg,
    arBold
  );

  const arabicSalesPdf = await arDoc.save();

  // 2. English Q4 Financial & Inventory Ledger PDF
  const enDoc = await PDFDocument.create();
  const { regular: enReg, bold: enBold } = await embedAppFonts(enDoc);
  const ep1 = enDoc.addPage([595.28, 841.89]);
  drawSmartText(ep1, 'Q4 Financial & Inventory Ledger', 44, 785, 16, enBold, rgb(0.11, 0.25, 0.68), 'left', 507);
  drawSmartText(ep1, 'Northwind Operations · Audit Period: Oct - Nov 2026', 44, 762, 10, enReg, rgb(0.38, 0.43, 0.52), 'left', 507);

  drawPdfTable(
    ep1,
    715,
    ['Invoice', 'Department', 'Date', 'Margin', 'Amount'],
    [
      ['INV-2041', 'Cloud Infrastructure', '2026-10-14', '22.5%', '$4,850.00'],
      ['INV-2042', 'Hardware Logistics', '2026-10-21', '18.0%', '$3,120.50'],
      ['INV-2043', 'Enterprise Licensing', '2026-11-03', '64.0%', '$9,400.00'],
      ['INV-2044', 'Field Support Ops', '2026-11-15', '14.5%', '$2,190.00'],
    ],
    [85, 165, 95, 72, 90],
    false,
    enReg,
    enBold
  );

  const englishFinancialPdf = await enDoc.save();

  return { arabicSalesPdf, englishFinancialPdf };
}
