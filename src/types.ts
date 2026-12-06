export type Language = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';

export type DocumentKind = 'pdf' | 'xlsx' | 'docx' | 'image';

export interface StoredDocument {
  id: string;
  name: string;
  kind: DocumentKind;
  mimeType: string;
  size: number;
  pageCount: number;
  updatedAt: number;
  createdAt: number;
  isFavorite: boolean;
  isConverted: boolean;
  thumbnailUrl?: string;
  data: Uint8Array;
  sourceId?: string;
}

export type AppScreen =
  | 'home'
  | 'reader'
  | 'editor'
  | 'pdf-to-excel'
  | 'excel-editor'
  | 'excel-to-pdf'
  | 'tools'
  | 'files'
  | 'result';

export type PdfToolMode =
  | 'create'
  | 'merge'
  | 'split'
  | 'compress'
  | 'rotate'
  | 'extract'
  | 'delete'
  | 'reorder'
  | 'pdf-to-word'
  | 'pdf-to-images';

export interface ExtractedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  pageNumber: number;
  dir?: string;
}

export type CellValueType = 'text' | 'number' | 'currency' | 'percentage' | 'date';

export interface ExcelCell {
  raw: string;
  value: string | number;
  type: CellValueType;
  currencySymbol?: string;
  numFmt?: string;
}

export interface ExcelSheetData {
  id: string;
  name: string;
  rtl: boolean;
  headers: string[];
  rows: ExcelCell[][];
  colWidths: number[];
  pageNumber?: number;
}

export interface ExcelWorkbookData {
  fileName: string;
  sheets: ExcelSheetData[];
  sourceDocId?: string;
}

export type PdfAnnotationType =
  | 'text'
  | 'highlight'
  | 'underline'
  | 'strike'
  | 'pen'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'note'
  | 'signature'
  | 'image';

export interface PdfAnnotation {
  id: string;
  pageNumber: number; // 1-based
  type: PdfAnnotationType;
  // Normalized 0..1 coordinates relative to page width & height (top-left origin)
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  text?: string;
  fontSize?: number;
  fontFamily?: 'sans' | 'serif' | 'mono';
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strokeWidth?: number;
  points?: Array<{ x: number; y: number }>; // normalized 0..1 for pen
  imageDataUrl?: string; // for signature or uploaded image
  opacity?: number;
}

export interface ConversionResultState {
  docId: string;
  fileName: string;
  kind: DocumentKind;
  size: number;
  summaryText: string;
  workbook?: ExcelWorkbookData;
  extraFiles?: Array<{ name: string; data: Uint8Array; mimeType: string }>;
  originScreen: AppScreen;
}
