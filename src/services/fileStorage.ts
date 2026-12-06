import type { DocumentKind, StoredDocument } from '../types';
import { buildXlsxBytes } from '../engines/excelEngine';
import { generateSampleDocuments } from '../engines/pdfEngine';
import { generatePdfThumbnail } from '../engines/pdfReaderService';
import { classifyAndParseCell } from '../engines/tableExtractor';

const DB_NAME = 'pdf_master_db_v1';
const STORE_NAME = 'documents';
const SEED_FLAG = 'pdf_master_seeded_v2';

let memoryFallback = new Map<string, StoredDocument>();

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getAllStoredDocuments(): Promise<StoredDocument[]> {
  const db = await openDatabase();
  if (!db) {
    return Array.from(memoryFallback.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const docs = (req.result as StoredDocument[]) || [];
      docs.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(docs);
    };
    req.onerror = () => resolve([]);
  });
}

export async function saveStoredDocument(doc: StoredDocument): Promise<void> {
  memoryFallback.set(doc.id, doc);
  const db = await openDatabase();
  if (!db) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(doc);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteStoredDocument(id: string): Promise<void> {
  memoryFallback.delete(id);
  const db = await openDatabase();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function ensureSeedDocuments(): Promise<StoredDocument[]> {
  const existing = await getAllStoredDocuments();
  if (localStorage.getItem(SEED_FLAG) === '1' && existing.length > 0) {
    return existing;
  }

  try {
    const { arabicSalesPdf, englishFinancialPdf } = await generateSampleDocuments();
    const arThumb = await generatePdfThumbnail(arabicSalesPdf);
    const enThumb = await generatePdfThumbnail(englishFinancialPdf);

    const now = Date.now();
    const doc1: StoredDocument = {
      id: 'sample-ar-sales-2026',
      name: 'تقرير المبيعات والفواتير - 2026.pdf',
      kind: 'pdf',
      mimeType: 'application/pdf',
      size: arabicSalesPdf.byteLength,
      pageCount: arThumb.pageCount,
      updatedAt: now - 1000 * 60 * 12,
      createdAt: now - 1000 * 60 * 60 * 4,
      isFavorite: true,
      isConverted: false,
      thumbnailUrl: arThumb.thumbnailUrl,
      data: arabicSalesPdf,
    };

    const doc2: StoredDocument = {
      id: 'sample-en-ledger-q4',
      name: 'Q4_Financial_Inventory_Ledger.pdf',
      kind: 'pdf',
      mimeType: 'application/pdf',
      size: englishFinancialPdf.byteLength,
      pageCount: enThumb.pageCount,
      updatedAt: now - 1000 * 60 * 45,
      createdAt: now - 1000 * 60 * 60 * 12,
      isFavorite: false,
      isConverted: false,
      thumbnailUrl: enThumb.thumbnailUrl,
      data: englishFinancialPdf,
    };

    const sampleXlsxBytes = buildXlsxBytes({
      fileName: 'ميزانية_المصروفات_2026.xlsx',
      sheets: [
        {
          id: 'seed-budget-s1',
          name: 'المصروفات الشهرية',
          rtl: true,
          headers: ['البند', 'القسم', 'الميزانية', 'الفعلي', 'نسبة الصرف'],
          rows: [
            ['رواتب ومكافآت', 'الموارد البشرية', '45000 ر.س', '44200 ر.س', '98.2%'].map(classifyAndParseCell),
            ['خدمات سحابية', 'تقنية المعلومات', '12000 ر.س', '10850 ر.س', '90.4%'].map(classifyAndParseCell),
            ['حملات تسويقية', 'التسويق', '18500 ر.س', '17900 ر.س', '96.8%'].map(classifyAndParseCell),
            ['صيانة وتشغيل', 'العمليات', '8000 ر.س', '7400 ر.س', '92.5%'].map(classifyAndParseCell),
          ],
          colWidths: [20, 18, 16, 16, 14],
        },
      ],
    });

    const doc3: StoredDocument = {
      id: 'sample-xlsx-budget',
      name: 'ميزانية_المصروفات_2026.xlsx',
      kind: 'xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: sampleXlsxBytes.byteLength,
      pageCount: 1,
      updatedAt: now - 1000 * 60 * 90,
      createdAt: now - 1000 * 60 * 60 * 24,
      isFavorite: true,
      isConverted: false,
      data: sampleXlsxBytes,
    };

    await saveStoredDocument(doc1);
    await saveStoredDocument(doc2);
    await saveStoredDocument(doc3);
    localStorage.setItem(SEED_FLAG, '1');
    return [doc1, doc2, doc3];
  } catch (err) {
    console.error('Failed to seed sample documents:', err);
    return [];
  }
}

export function triggerFileDownload(name: string, data: Uint8Array, mimeType: string) {
  const blob = new Blob([data.slice().buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareDocumentFile(name: string, data: Uint8Array, mimeType: string): Promise<'shared' | 'downloaded'> {
  const file = new File([data.slice().buffer], name, { type: mimeType });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        title: name,
        files: [file],
      });
      return 'shared';
    } catch {
      // User cancelled or share blocked in iframe -> fallback to download
    }
  }
  triggerFileDownload(name, data, mimeType);
  return 'downloaded';
}

export function detectKindFromFilename(name: string): DocumentKind {
  const lower = name.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) return 'xlsx';
  if (lower.endsWith('.docx')) return 'docx';
  if (/\.(png|jpe?g|webp|bmp)$/.test(lower)) return 'image';
  return 'pdf';
}
