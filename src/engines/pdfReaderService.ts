import * as pdfjsLib from 'pdfjs-dist';
import type { ExtractedTextItem } from '../types';
import { normalizeExtractedArabic } from './arabicShaper';

// Point worker to local copied worker in public/ for offline PWA & zero external CDN dependency
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export interface LoadedPdfHandle {
  numPages: number;
  renderPageToCanvas: (
    pageNumber1Based: number,
    canvas: HTMLCanvasElement,
    scale: number,
    rotationDelta?: number
  ) => Promise<{ width: number; height: number }>;
  renderPageToDataUrl: (
    pageNumber1Based: number,
    scale?: number,
    mimeType?: 'image/png' | 'image/jpeg',
    quality?: number
  ) => Promise<{ dataUrl: string; width: number; height: number }>;
  extractPageTextItems: (pageNumber1Based: number) => Promise<ExtractedTextItem[]>;
  extractPagePlainText: (pageNumber1Based: number) => Promise<string>;
  destroy: () => Promise<void>;
}

export async function openPdfDocument(data: Uint8Array): Promise<LoadedPdfHandle> {
  // Copy buffer so pdf.js worker transfer doesn't detach caller's Uint8Array
  const copy = new Uint8Array(data);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdfDoc = await loadingTask.promise;

  const renderPageToCanvas = async (
    pageNumber1Based: number,
    canvas: HTMLCanvasElement,
    scale: number,
    rotationDelta = 0
  ) => {
    const page = await pdfDoc.getPage(pageNumber1Based);
    const totalRot = (page.rotate + rotationDelta) % 360;
    const viewport = page.getViewport({ scale, rotation: totalRot });

    const outputScale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewport.width * outputScale);
    canvas.height = Math.floor(viewport.height * outputScale);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    page.cleanup();
    return { width: viewport.width, height: viewport.height };
  };

  const renderPageToDataUrl = async (
    pageNumber1Based: number,
    scale = 1.5,
    mimeType: 'image/png' | 'image/jpeg' = 'image/png',
    quality = 0.92
  ) => {
    const page = await pdfDoc.getPage(pageNumber1Based);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL(mimeType, quality);
    page.cleanup();
    canvas.width = 0;
    canvas.height = 0;
    return { dataUrl, width: viewport.width, height: viewport.height };
  };

  const extractPageTextItems = async (pageNumber1Based: number): Promise<ExtractedTextItem[]> => {
    const page = await pdfDoc.getPage(pageNumber1Based);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items: ExtractedTextItem[] = [];

    for (const rawItem of content.items) {
      if (!('str' in rawItem) || !rawItem.str) continue;
      const tx = pdfjsLib.Util.transform(viewport.transform, rawItem.transform);
      const x = tx[4];
      const y = tx[5];
      const height = Math.max(8, Math.hypot(tx[2], tx[3]) || rawItem.height || 10);
      const width = Math.max(2, rawItem.width || 4);
      items.push({
        str: rawItem.str,
        x,
        y,
        width,
        height,
        pageNumber: pageNumber1Based,
        dir: rawItem.dir,
      });
    }
    page.cleanup();
    return items;
  };

  const extractPagePlainText = async (pageNumber1Based: number): Promise<string> => {
    const items = await extractPageTextItems(pageNumber1Based);
    if (items.length === 0) return '';
    const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines: string[] = [];
    let currentY = sorted[0].y;
    let currentLine: string[] = [];

    for (const it of sorted) {
      if (Math.abs(it.y - currentY) > Math.max(5, it.height * 0.55)) {
        lines.push(normalizeExtractedArabic(currentLine.join(' ')));
        currentLine = [it.str];
        currentY = it.y;
      } else {
        currentLine.push(it.str);
      }
    }
    if (currentLine.length > 0) {
      lines.push(normalizeExtractedArabic(currentLine.join(' ')));
    }
    return lines.filter(Boolean).join('\n');
  };

  const destroy = async () => {
    await loadingTask.destroy();
  };

  return {
    numPages: pdfDoc.numPages,
    renderPageToCanvas,
    renderPageToDataUrl,
    extractPageTextItems,
    extractPagePlainText,
    destroy,
  };
}

export async function generatePdfThumbnail(data: Uint8Array): Promise<{ thumbnailUrl?: string; pageCount: number }> {
  let handle: LoadedPdfHandle | null = null;
  try {
    handle = await openPdfDocument(data);
    const { dataUrl } = await handle.renderPageToDataUrl(1, 0.55, 'image/jpeg', 0.78);
    return { thumbnailUrl: dataUrl, pageCount: handle.numPages };
  } catch {
    return { pageCount: 1 };
  } finally {
    if (handle) await handle.destroy();
  }
}
