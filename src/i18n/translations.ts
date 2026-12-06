import type { Language } from '../types';

export interface Dictionary {
  appName: string;
  tagline: string;
  navHome: string;
  navEditor: string;
  navConvert: string;
  navFiles: string;
  newOrImport: string;
  importPdf: string;
  importExcel: string;
  importImageOcr: string;
  createNewPdf: string;
  quickActions: string;
  allTools: string;
  recentFiles: string;
  favoriteFiles: string;
  viewAll: string;
  noFilesTitle: string;
  noFilesDesc: string;
  searchFiles: string;
  sortByName: string;
  sortByDate: string;
  sortBySize: string;
  tabAll: string;
  tabPdf: string;
  tabExcel: string;
  tabConverted: string;
  tabFavorites: string;
  open: string;
  edit: string;
  convertToExcel: string;
  convertToPdf: string;
  rename: string;
  share: string;
  download: string;
  delete: string;
  cancel: string;
  confirm: string;
  save: string;
  back: string;
  backHome: string;
  pages: string;
  pageOf: string;
  zoomIn: string;
  zoomOut: string;
  fitWidth: string;
  searchInPdf: string;
  matchesFound: string;
  noMatches: string;
  extractedText: string;
  copyText: string;
  copied: string;
  shareText: string;
  rotatePage: string;
  // Tools
  toolOpenPdf: string;
  toolPdfToExcel: string;
  toolPdfToWord: string;
  toolPdfToImages: string;
  toolCreatePdf: string;
  toolEditPdf: string;
  toolMergePdf: string;
  toolSplitPdf: string;
  toolCompressPdf: string;
  toolRotatePages: string;
  toolExtractPages: string;
  toolDeletePages: string;
  toolReorderPages: string;
  toolExcelToPdf: string;
  toolOcrToExcel: string;
  toolShareFiles: string;
  // PDF -> Excel
  selectPdfFile: string;
  selectPages: string;
  allPages: string;
  customPages: string;
  pagesPlaceholder: string;
  extractionMode: string;
  modeAuto: string;
  modeOcr: string;
  modeOcrHint: string;
  startConversion: string;
  stageAnalyzing: string;
  stageDetecting: string;
  stageCreatingExcel: string;
  extractionFailedTitle: string;
  extractionFailedMsg: string;
  retry: string;
  useOcr: string;
  chooseOtherPages: string;
  // Excel Editor
  excelPreviewTitle: string;
  addRow: string;
  deleteRow: string;
  addCol: string;
  deleteCol: string;
  moveColLeft: string;
  moveColRight: string;
  exportXlsx: string;
  sheetLabel: string;
  renameHeaderHint: string;
  // Excel -> PDF
  excelToPdfTitle: string;
  selectExcelFile: string;
  selectSheet: string;
  paperSize: string;
  orientation: string;
  portrait: string;
  landscape: string;
  margins: string;
  marginNarrow: string;
  marginNormal: string;
  marginWide: string;
  exportPdf: string;
  // Result
  conversionSuccess: string;
  fileNameLabel: string;
  saveCopy: string;
  reconvert: string;
  // Editor tools
  toolSelect: string;
  toolText: string;
  toolHighlight: string;
  toolUnderline: string;
  toolStrike: string;
  toolPen: string;
  toolRect: string;
  toolCircle: string;
  toolArrow: string;
  toolNote: string;
  toolSignature: string;
  toolImage: string;
  savePdf: string;
  undo: string;
  redo: string;
  deleteSelected: string;
  clearSignature: string;
  applySignature: string;
  drawSignaturePrompt: string;
}

const ar: Dictionary = {
  appName: 'PDF Master',
  tagline: 'محرر PDF ومحول الجداول إلى Excel',
  navHome: 'الرئيسية',
  navEditor: 'المحرر',
  navConvert: 'تحويل',
  navFiles: 'الملفات',
  newOrImport: 'جديد / استيراد',
  importPdf: 'استيراد ملف PDF',
  importExcel: 'استيراد ملف Excel (XLSX)',
  importImageOcr: 'استيراد صورة للتحويل (OCR)',
  createNewPdf: 'إنشاء ملف PDF جديد',
  quickActions: 'الإجراءات الرئيسية',
  allTools: 'جميع أدوات PDF و Excel',
  recentFiles: 'الملفات الأخيرة',
  favoriteFiles: 'الملفات المفضلة',
  viewAll: 'عرض الكل',
  noFilesTitle: 'لا توجد ملفات مطابقة',
  noFilesDesc: 'اضغط على زر + لاستيراد ملف PDF أو Excel أو إنشاء مستند جديد.',
  searchFiles: 'ابحث في الملفات...',
  sortByName: 'الاسم',
  sortByDate: 'التاريخ',
  sortBySize: 'الحجم',
  tabAll: 'الأخيرة',
  tabPdf: 'ملفات PDF',
  tabExcel: 'ملفات Excel',
  tabConverted: 'المحولة',
  tabFavorites: 'المفضلة',
  open: 'فتح',
  edit: 'تحرير',
  convertToExcel: 'تحويل إلى Excel',
  convertToPdf: 'تحويل إلى PDF',
  rename: 'إعادة تسمية',
  share: 'مشاركة',
  download: 'حفظ نسخة',
  delete: 'حذف',
  cancel: 'إلغاء',
  confirm: 'تأكيد',
  save: 'حفظ',
  back: 'رجوع',
  backHome: 'العودة للرئيسية',
  pages: 'صفحة',
  pageOf: 'من',
  zoomIn: 'تكبير',
  zoomOut: 'تصغير',
  fitWidth: 'ملاءمة العرض',
  searchInPdf: 'بحث داخل PDF...',
  matchesFound: 'نتيجة',
  noMatches: 'لا توجد نتائج',
  extractedText: 'النص المستخرج',
  copyText: 'نسخ النص',
  copied: 'تم النسخ',
  shareText: 'مشاركة النص',
  rotatePage: 'تدوير الصفحة',
  toolOpenPdf: 'فتح PDF',
  toolPdfToExcel: 'PDF → Excel',
  toolPdfToWord: 'PDF → Word',
  toolPdfToImages: 'PDF → صور',
  toolCreatePdf: 'إنشاء PDF',
  toolEditPdf: 'تحرير PDF',
  toolMergePdf: 'دمج PDF',
  toolSplitPdf: 'تقسيم PDF',
  toolCompressPdf: 'ضغط PDF',
  toolRotatePages: 'تدوير الصفحات',
  toolExtractPages: 'استخراج الصفحات',
  toolDeletePages: 'حذف صفحات',
  toolReorderPages: 'إعادة ترتيب',
  toolExcelToPdf: 'Excel → PDF',
  toolOcrToExcel: 'OCR → Excel',
  toolShareFiles: 'مشاركة الملفات',
  selectPdfFile: 'اختر ملف PDF',
  selectPages: 'تحديد الصفحات المطلوب تحويلها',
  allPages: 'جميع الصفحات',
  customPages: 'صفحات محددة',
  pagesPlaceholder: 'مثال: 1-3, 5',
  extractionMode: 'طريقة استخراج الجداول',
  modeAuto: 'تحليل ذكي للجداول النصية',
  modeOcr: 'OCR متقدم (للصور والملفات الممسوحة عربي/إنجليزي)',
  modeOcrHint: 'يكتشف الجداول والنصوص العربية والإنجليزية والأرقام من الصفحات المصورة.',
  startConversion: 'بدء التحويل إلى Excel',
  stageAnalyzing: 'جاري تحليل الملف...',
  stageDetecting: 'جاري اكتشاف الجداول...',
  stageCreatingExcel: 'جاري إنشاء ملف Excel...',
  extractionFailedTitle: 'تعذر استخراج جدول من هذه الصفحة.',
  extractionFailedMsg: 'قد تكون الصفحة ممسوحة ضوئيًا كصورة أو لا تحتوي على بنية جدول واضحة.',
  retry: 'المحاولة مرة أخرى',
  useOcr: 'استخدام OCR',
  chooseOtherPages: 'اختيار صفحات أخرى',
  excelPreviewTitle: 'معاينة وتحرير Excel قبل الحفظ',
  addRow: 'إضافة صف',
  deleteRow: 'حذف صف',
  addCol: 'إضافة عمود',
  deleteCol: 'حذف عمود',
  moveColLeft: 'تحريك العمود يسارًا',
  moveColRight: 'تحريك العمود يمينًا',
  exportXlsx: 'تصدير وحفظ XLSX',
  sheetLabel: 'ورقة',
  renameHeaderHint: 'انقر على أي خلية أو عنوان عمود لتعديله مباشرة',
  excelToPdfTitle: 'تحويل Excel إلى PDF',
  selectExcelFile: 'اختر ملف Excel',
  selectSheet: 'تحديد ورقة العمل (Sheet)',
  paperSize: 'حجم الورق',
  orientation: 'اتجاه الصفحة',
  portrait: 'عمودي (Portrait)',
  landscape: 'أفقي (Landscape)',
  margins: 'الهوامش',
  marginNarrow: 'ضيقة',
  marginNormal: 'عادية',
  marginWide: 'واسعة',
  exportPdf: 'إنشاء وحفظ PDF',
  conversionSuccess: 'تم تحويل الملف بنجاح',
  fileNameLabel: 'اسم الملف',
  saveCopy: 'حفظ نسخة',
  reconvert: 'إعادة التحويل',
  toolSelect: 'تحديد',
  toolText: 'نص',
  toolHighlight: 'تمييز',
  toolUnderline: 'تسطير',
  toolStrike: 'شطب',
  toolPen: 'قلم',
  toolRect: 'مربع',
  toolCircle: 'دائرة',
  toolArrow: 'سهم',
  toolNote: 'ملاحظة',
  toolSignature: 'توقيع',
  toolImage: 'صورة',
  savePdf: 'حفظ PDF المعدّل',
  undo: 'تراجع',
  redo: 'إعادة',
  deleteSelected: 'حذف المحدد',
  clearSignature: 'مسح',
  applySignature: 'إدراج التوقيع',
  drawSignaturePrompt: 'ارسم توقيعك بالإصبع أو الفأرة هنا',
};

const en: Dictionary = {
  appName: 'PDF Master',
  tagline: 'PDF Editor & Excel Table Converter',
  navHome: 'Home',
  navEditor: 'Editor',
  navConvert: 'Convert',
  navFiles: 'Files',
  newOrImport: 'New / Import',
  importPdf: 'Import PDF File',
  importExcel: 'Import Excel File (XLSX)',
  importImageOcr: 'Import Image for OCR',
  createNewPdf: 'Create New PDF',
  quickActions: 'Primary Workflows',
  allTools: 'All PDF & Excel Tools',
  recentFiles: 'Recent Files',
  favoriteFiles: 'Favorite Files',
  viewAll: 'View All',
  noFilesTitle: 'No matching files',
  noFilesDesc: 'Tap + to import a PDF or Excel file, or create a new document.',
  searchFiles: 'Search files...',
  sortByName: 'Name',
  sortByDate: 'Date',
  sortBySize: 'Size',
  tabAll: 'Recent',
  tabPdf: 'PDF Files',
  tabExcel: 'Excel Files',
  tabConverted: 'Converted',
  tabFavorites: 'Favorites',
  open: 'Open',
  edit: 'Edit',
  convertToExcel: 'Convert to Excel',
  convertToPdf: 'Convert to PDF',
  rename: 'Rename',
  share: 'Share',
  download: 'Save Copy',
  delete: 'Delete',
  cancel: 'Cancel',
  confirm: 'Confirm',
  save: 'Save',
  back: 'Back',
  backHome: 'Back to Home',
  pages: 'pages',
  pageOf: 'of',
  zoomIn: 'Zoom In',
  zoomOut: 'Zoom Out',
  fitWidth: 'Fit Width',
  searchInPdf: 'Search inside PDF...',
  matchesFound: 'matches',
  noMatches: 'No matches',
  extractedText: 'Extracted Text',
  copyText: 'Copy Text',
  copied: 'Copied',
  shareText: 'Share Text',
  rotatePage: 'Rotate Page',
  toolOpenPdf: 'Open PDF',
  toolPdfToExcel: 'PDF → Excel',
  toolPdfToWord: 'PDF → Word',
  toolPdfToImages: 'PDF → Images',
  toolCreatePdf: 'Create PDF',
  toolEditPdf: 'Edit PDF',
  toolMergePdf: 'Merge PDF',
  toolSplitPdf: 'Split PDF',
  toolCompressPdf: 'Compress PDF',
  toolRotatePages: 'Rotate Pages',
  toolExtractPages: 'Extract Pages',
  toolDeletePages: 'Delete Pages',
  toolReorderPages: 'Reorder Pages',
  toolExcelToPdf: 'Excel → PDF',
  toolOcrToExcel: 'OCR → Excel',
  toolShareFiles: 'Share Files',
  selectPdfFile: 'Choose PDF File',
  selectPages: 'Select Pages to Convert',
  allPages: 'All Pages',
  customPages: 'Custom Range',
  pagesPlaceholder: 'e.g. 1-3, 5',
  extractionMode: 'Table Extraction Mode',
  modeAuto: 'Smart Text-Layer Table Parser',
  modeOcr: 'AI OCR (Scanned Arabic & English Tables)',
  modeOcrHint: 'Recognizes Arabic, English, numbers, and table grids from scanned pages.',
  startConversion: 'Convert to Excel',
  stageAnalyzing: 'Analyzing document...',
  stageDetecting: 'Detecting tables & columns...',
  stageCreatingExcel: 'Building Excel workbook...',
  extractionFailedTitle: 'Could not extract a table from this page.',
  extractionFailedMsg: 'This page may be a scanned image or lack a clear tabular structure.',
  retry: 'Try Again',
  useOcr: 'Use OCR',
  chooseOtherPages: 'Select Other Pages',
  excelPreviewTitle: 'Preview & Edit Excel Before Export',
  addRow: 'Add Row',
  deleteRow: 'Delete Row',
  addCol: 'Add Column',
  deleteCol: 'Delete Column',
  moveColLeft: 'Move Column Left',
  moveColRight: 'Move Column Right',
  exportXlsx: 'Export & Save XLSX',
  sheetLabel: 'Sheet',
  renameHeaderHint: 'Click any cell or column header to edit directly',
  excelToPdfTitle: 'Convert Excel to PDF',
  selectExcelFile: 'Choose Excel File',
  selectSheet: 'Select Worksheet (Sheet)',
  paperSize: 'Paper Size',
  orientation: 'Page Orientation',
  portrait: 'Portrait',
  landscape: 'Landscape',
  margins: 'Margins',
  marginNarrow: 'Narrow',
  marginNormal: 'Normal',
  marginWide: 'Wide',
  exportPdf: 'Create & Save PDF',
  conversionSuccess: 'File converted successfully',
  fileNameLabel: 'File Name',
  saveCopy: 'Save Copy',
  reconvert: 'Re-convert',
  toolSelect: 'Select',
  toolText: 'Text',
  toolHighlight: 'Highlight',
  toolUnderline: 'Underline',
  toolStrike: 'Strike',
  toolPen: 'Pen',
  toolRect: 'Box',
  toolCircle: 'Circle',
  toolArrow: 'Arrow',
  toolNote: 'Note',
  toolSignature: 'Sign',
  toolImage: 'Image',
  savePdf: 'Save Edited PDF',
  undo: 'Undo',
  redo: 'Redo',
  deleteSelected: 'Delete Selected',
  clearSignature: 'Clear',
  applySignature: 'Insert Signature',
  drawSignaturePrompt: 'Draw your signature below',
};

export function getDict(lang: Language): Dictionary {
  return lang === 'ar' ? ar : en;
}
