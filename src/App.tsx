import React, { useEffect, useRef, useState } from 'react';
import {
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Home,
  Languages,
  Moon,
  PenLine,
  Plus,
  ScanText,
  Sun,
  X,
} from 'lucide-react';
import { ConversionResultView } from './components/ConversionResultView';
import { ExcelEditorView } from './components/ExcelEditorView';
import { ExcelToPdfView } from './components/ExcelToPdfView';
import { FileManagerView } from './components/FileManagerView';
import { HomeView } from './components/HomeView';
import { PdfEditorView } from './components/PdfEditorView';
import { PdfReaderView } from './components/PdfReaderView';
import { PdfToolsView } from './components/PdfToolsView';
import { PdfToExcelView } from './components/PdfToExcelView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { buildXlsxBytes, parseXlsxBytes } from './engines/excelEngine';
import { formatBytes } from './engines/pageRangeParser';
import { rotatePdfPages } from './engines/pdfEngine';
import { generatePdfThumbnail } from './engines/pdfReaderService';
import { getDict } from './i18n/translations';
import {
  deleteStoredDocument,
  detectKindFromFilename,
  ensureSeedDocuments,
  saveStoredDocument,
  shareDocumentFile,
  triggerFileDownload,
} from './services/fileStorage';
import type {
  AppScreen,
  ConversionResultState,
  ExcelWorkbookData,
  Language,
  PdfToolMode,
  StoredDocument,
  ThemeMode,
} from './types';

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('pdf_master_lang');
    return saved === 'en' ? 'en' : 'ar';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('pdf_master_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [docs, setDocs] = useState<StoredDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [screen, setScreen] = useState<AppScreen>('home');
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [toolMode, setToolMode] = useState<PdfToolMode>('merge');
  const [forceOcrOnEntry, setForceOcrOnEntry] = useState(false);

  const [activeWorkbook, setActiveWorkbook] = useState<ExcelWorkbookData | null>(null);
  const [resultState, setResultState] = useState<ConversionResultState | null>(null);
  const [importSheetOpen, setImportSheetOpen] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const ocrImgInputRef = useRef<HTMLInputElement | null>(null);

  const dict = getDict(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('pdf_master_lang', lang);
  }, [lang]);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('pdf_master_theme', theme);
  }, [theme]);

  useEffect(() => {
    ensureSeedDocuments().then((loaded) => {
      setDocs(loaded);
      if (loaded.length > 0) setActiveDocId(loaded[0].id);
      setLoadingDocs(false);
    });
  }, []);

  const activeDoc = docs.find((d) => d.id === activeDocId) ?? docs.find((d) => d.kind === 'pdf') ?? docs[0];

  const upsertDoc = async (doc: StoredDocument) => {
    await saveStoredDocument(doc);
    setDocs((prev) => {
      const exists = prev.some((d) => d.id === doc.id);
      const next = exists ? prev.map((d) => (d.id === doc.id ? doc : d)) : [doc, ...prev];
      return next.sort((a, b) => b.updatedAt - a.updatedAt);
    });
  };

  const handleImportRawFile = async (file: File): Promise<StoredDocument> => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = detectKindFromFilename(file.name);
    let thumbnailUrl: string | undefined;
    let pageCount = 1;

    if (kind === 'pdf') {
      const meta = await generatePdfThumbnail(bytes);
      thumbnailUrl = meta.thumbnailUrl;
      pageCount = meta.pageCount;
    }

    const newDoc: StoredDocument = {
      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      kind,
      mimeType: file.type || (kind === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf'),
      size: bytes.byteLength,
      pageCount,
      updatedAt: Date.now(),
      createdAt: Date.now(),
      isFavorite: false,
      isConverted: false,
      thumbnailUrl,
      data: bytes,
    };

    await upsertDoc(newDoc);
    setActiveDocId(newDoc.id);
    return newDoc;
  };

  const handleOpenDocument = (doc: StoredDocument) => {
    setActiveDocId(doc.id);
    if (doc.kind === 'pdf') {
      setScreen('reader');
    } else if (doc.kind === 'xlsx') {
      const wb = parseXlsxBytes(doc.data, doc.name);
      wb.sourceDocId = doc.id;
      setActiveWorkbook(wb);
      setScreen('excel-editor');
    } else {
      triggerFileDownload(doc.name, doc.data, doc.mimeType);
    }
  };

  const handleEditDocument = (doc: StoredDocument) => {
    setActiveDocId(doc.id);
    setScreen('editor');
  };

  const handleConvertPdfToExcel = (doc?: StoredDocument, forceOcr = false) => {
    if (doc) setActiveDocId(doc.id);
    setForceOcrOnEntry(forceOcr);
    setScreen('pdf-to-excel');
  };

  const handleConvertExcelToPdf = (doc?: StoredDocument) => {
    if (doc) setActiveDocId(doc.id);
    setScreen('excel-to-pdf');
  };

  const handleOpenTool = (tool: PdfToolMode, doc?: StoredDocument) => {
    if (doc) setActiveDocId(doc.id);
    setToolMode(tool);
    setScreen('tools');
  };

  const handleToggleFavorite = async (doc: StoredDocument) => {
    await upsertDoc({ ...doc, isFavorite: !doc.isFavorite });
  };

  const handleRenameDocument = async (doc: StoredDocument, newName: string) => {
    await upsertDoc({ ...doc, name: newName, updatedAt: Date.now() });
  };

  const handleDeleteDocument = async (doc: StoredDocument) => {
    await deleteStoredDocument(doc.id);
    setDocs((prev) => prev.filter((d) => d.id !== doc.id));
  };

  const handleExportXlsx = async (wb: ExcelWorkbookData) => {
    const xlsxBytes = buildXlsxBytes(wb);
    const savedDoc: StoredDocument = {
      id: `xlsx-${Date.now()}`,
      name: wb.fileName.endsWith('.xlsx') ? wb.fileName : `${wb.fileName}.xlsx`,
      kind: 'xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: xlsxBytes.byteLength,
      pageCount: wb.sheets.length,
      updatedAt: Date.now(),
      createdAt: Date.now(),
      isFavorite: false,
      isConverted: true,
      data: xlsxBytes,
      sourceId: wb.sourceDocId,
    };
    await upsertDoc(savedDoc);
    setActiveDocId(savedDoc.id);
    triggerFileDownload(savedDoc.name, savedDoc.data, savedDoc.mimeType);

    const totalRows = wb.sheets.reduce((s, sh) => s + sh.rows.length, 0);
    setResultState({
      docId: savedDoc.id,
      fileName: savedDoc.name,
      kind: 'xlsx',
      size: savedDoc.size,
      summaryText: `${wb.sheets.length} ${dict.sheetLabel} · ${totalRows} rows`,
      workbook: wb,
      originScreen: 'pdf-to-excel',
    });
    setScreen('result');
  };

  const handleExcelToPdfComplete = async (
    pdfBytes: Uint8Array,
    outName: string,
    sourceDoc?: StoredDocument
  ) => {
    const meta = await generatePdfThumbnail(pdfBytes);
    const savedDoc: StoredDocument = {
      id: `pdf-${Date.now()}`,
      name: outName,
      kind: 'pdf',
      mimeType: 'application/pdf',
      size: pdfBytes.byteLength,
      pageCount: meta.pageCount,
      updatedAt: Date.now(),
      createdAt: Date.now(),
      isFavorite: false,
      isConverted: true,
      thumbnailUrl: meta.thumbnailUrl,
      data: pdfBytes,
      sourceId: sourceDoc?.id,
    };
    await upsertDoc(savedDoc);
    setActiveDocId(savedDoc.id);
    setResultState({
      docId: savedDoc.id,
      fileName: savedDoc.name,
      kind: 'pdf',
      size: savedDoc.size,
      summaryText: `${meta.pageCount} ${dict.pages}`,
      originScreen: 'excel-to-pdf',
    });
    setScreen('result');
  };

  const handleSaveEditedPdf = async (newBytes: Uint8Array, sourceDoc: StoredDocument) => {
    const meta = await generatePdfThumbnail(newBytes);
    const outName = sourceDoc.name.replace(/\.pdf$/i, '') + '_edited.pdf';
    const savedDoc: StoredDocument = {
      id: `edited-${Date.now()}`,
      name: outName,
      kind: 'pdf',
      mimeType: 'application/pdf',
      size: newBytes.byteLength,
      pageCount: meta.pageCount,
      updatedAt: Date.now(),
      createdAt: Date.now(),
      isFavorite: sourceDoc.isFavorite,
      isConverted: true,
      thumbnailUrl: meta.thumbnailUrl,
      data: newBytes,
      sourceId: sourceDoc.id,
    };
    await upsertDoc(savedDoc);
    setActiveDocId(savedDoc.id);
    setResultState({
      docId: savedDoc.id,
      fileName: savedDoc.name,
      kind: 'pdf',
      size: savedDoc.size,
      summaryText: `${meta.pageCount} ${dict.pages}`,
      originScreen: 'editor',
    });
    setScreen('result');
  };

  const handleProducedToolFile = async (
    bytes: Uint8Array,
    fileName: string,
    kind: 'pdf' | 'docx' | 'image',
    mimeType: string,
    summaryText: string,
    extraFiles?: Array<{ name: string; data: Uint8Array; mimeType: string }>
  ) => {
    let thumbnailUrl: string | undefined;
    let pageCount = 1;
    if (kind === 'pdf') {
      const meta = await generatePdfThumbnail(bytes);
      thumbnailUrl = meta.thumbnailUrl;
      pageCount = meta.pageCount;
    }

    const savedDoc: StoredDocument = {
      id: `tool-${Date.now()}`,
      name: fileName,
      kind,
      mimeType,
      size: bytes.byteLength,
      pageCount,
      updatedAt: Date.now(),
      createdAt: Date.now(),
      isFavorite: false,
      isConverted: true,
      thumbnailUrl,
      data: bytes,
    };
    await upsertDoc(savedDoc);
    setActiveDocId(savedDoc.id);
    setResultState({
      docId: savedDoc.id,
      fileName: savedDoc.name,
      kind,
      size: savedDoc.size,
      summaryText,
      extraFiles,
      originScreen: 'tools',
    });
    setScreen('result');
  };

  const handleRotatePersist = async (pageNum: number, delta: number) => {
    if (!activeDoc || activeDoc.kind !== 'pdf') return;
    const rotatedBytes = await rotatePdfPages(activeDoc.data, { [pageNum]: delta });
    const meta = await generatePdfThumbnail(rotatedBytes);
    await upsertDoc({
      ...activeDoc,
      data: rotatedBytes,
      size: rotatedBytes.byteLength,
      thumbnailUrl: meta.thumbnailUrl,
      updatedAt: Date.now(),
    });
  };

  const navItems: Array<{ id: AppScreen; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: dict.navHome, icon: <Home className="w-5 h-5" /> },
    { id: 'editor', label: dict.navEditor, icon: <PenLine className="w-5 h-5" /> },
    { id: 'pdf-to-excel', label: dict.navConvert, icon: <FileSpreadsheet className="w-5 h-5" /> },
    { id: 'files', label: dict.navFiles, icon: <FolderOpen className="w-5 h-5" /> },
  ];

  const handleNavClick = (target: AppScreen) => {
    if ((target === 'editor' || target === 'reader') && (!activeDoc || activeDoc.kind !== 'pdf')) {
      const firstPdf = docs.find((d) => d.kind === 'pdf');
      if (firstPdf) {
        setActiveDocId(firstPdf.id);
      } else {
        setImportSheetOpen(true);
        return;
      }
    }
    setScreen(target);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Navigation Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 border-e border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setScreen('home')}
            className="flex items-center gap-3 px-2 py-1 text-start w-full"
          >
            <img src="/icon.svg" alt="PDF Master" className="w-9 h-9 rounded-xl shrink-0" />
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {dict.appName}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setImportSheetOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors min-h-[46px]"
          >
            <Plus className="w-5 h-5" />
            <span>{dict.newOrImport}</span>
          </button>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive =
                screen === item.id ||
                (item.id === 'pdf-to-excel' && (screen === 'excel-editor' || screen === 'excel-to-pdf'));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors min-h-[44px] ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
            >
              <Languages className="w-4 h-4" />
              <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Dark Mode' : 'Light Mode'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
          <PWAInstallButton lang={lang} />
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Top Bar (Mobile + Desktop) */}
        <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 lg:hidden">
            <img src="/icon.svg" alt="PDF Master" className="w-7 h-7 rounded-lg" />
            <span className="text-base font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {dict.appName}
            </span>
          </div>

          <div className="hidden lg:block text-xs font-medium text-slate-500 dark:text-slate-400">
            {dict.tagline}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
                aria-label="Toggle language"
                className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                {lang === 'ar' ? 'EN' : 'عربي'}
              </button>
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                aria-label="Toggle theme"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            </div>

            <div className="lg:hidden">
              <PWAInstallButton lang={lang} />
            </div>

            <button
              type="button"
              onClick={() => setImportSheetOpen(true)}
              aria-label={dict.newOrImport}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Active Screen Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          {loadingDocs ? (
            <div className="py-20 text-center text-sm text-slate-500">...</div>
          ) : screen === 'home' ? (
            <HomeView
              docs={docs}
              dict={dict}
              lang={lang}
              onOpenImportModal={() => setImportSheetOpen(true)}
              onOpenDocument={handleOpenDocument}
              onEditDocument={handleEditDocument}
              onConvertPdfToExcel={handleConvertPdfToExcel}
              onConvertExcelToPdf={handleConvertExcelToPdf}
              onOpenTool={handleOpenTool}
              onToggleFavorite={handleToggleFavorite}
              onRenameDocument={handleRenameDocument}
              onShareDocument={(d) => void shareDocumentFile(d.name, d.data, d.mimeType)}
              onDeleteDocument={handleDeleteDocument}
              onViewAllFiles={() => setScreen('files')}
            />
          ) : screen === 'reader' && activeDoc && activeDoc.kind === 'pdf' ? (
            <PdfReaderView
              doc={activeDoc}
              dict={dict}
              lang={lang}
              onOpenEditor={() => setScreen('editor')}
              onConvertToExcel={() => handleConvertPdfToExcel(activeDoc, false)}
              onRotatePersist={handleRotatePersist}
              onBack={() => setScreen('home')}
            />
          ) : screen === 'editor' && activeDoc && activeDoc.kind === 'pdf' ? (
            <PdfEditorView
              doc={activeDoc}
              dict={dict}
              lang={lang}
              onSaveEditedPdf={handleSaveEditedPdf}
              onBack={() => setScreen('reader')}
            />
          ) : screen === 'pdf-to-excel' ? (
            <PdfToExcelView
              docs={docs}
              initialDoc={activeDoc?.kind === 'pdf' ? activeDoc : undefined}
              initialForceOcr={forceOcrOnEntry}
              dict={dict}
              lang={lang}
              onImportPdfOrImage={async (file) => {
                if (file.type.startsWith('image/')) {
                  const dataUrl = await new Promise<string>((resolve) => {
                    const r = new FileReader();
                    r.onload = () => resolve(String(r.result || ''));
                    r.readAsDataURL(file);
                  });
                  return { imageFile: { name: file.name, dataUrl } };
                }
                const saved = await handleImportRawFile(file);
                return { doc: saved };
              }}
              onExtractionSuccess={(wb) => {
                setActiveWorkbook(wb);
                setScreen('excel-editor');
              }}
              onBack={() => setScreen('home')}
            />
          ) : screen === 'excel-editor' && activeWorkbook ? (
            <ExcelEditorView
              workbook={activeWorkbook}
              dict={dict}
              lang={lang}
              onChangeWorkbook={setActiveWorkbook}
              onExportXlsx={handleExportXlsx}
              onBack={() => setScreen('pdf-to-excel')}
            />
          ) : screen === 'excel-to-pdf' ? (
            <ExcelToPdfView
              docs={docs}
              initialDoc={activeDoc?.kind === 'xlsx' ? activeDoc : undefined}
              dict={dict}
              lang={lang}
              onImportExcelFile={handleImportRawFile}
              onComplete={handleExcelToPdfComplete}
              onBack={() => setScreen('home')}
            />
          ) : screen === 'tools' ? (
            <PdfToolsView
              mode={toolMode}
              docs={docs}
              initialDoc={activeDoc?.kind === 'pdf' ? activeDoc : undefined}
              dict={dict}
              lang={lang}
              onChangeMode={setToolMode}
              onProducedFile={handleProducedToolFile}
              onBack={() => setScreen('home')}
            />
          ) : screen === 'files' ? (
            <FileManagerView
              docs={docs}
              dict={dict}
              lang={lang}
              onOpenImportModal={() => setImportSheetOpen(true)}
              onOpenDocument={handleOpenDocument}
              onConvertPdfToExcel={(d) => handleConvertPdfToExcel(d, false)}
              onConvertExcelToPdf={handleConvertExcelToPdf}
              onToggleFavorite={handleToggleFavorite}
              onRenameDocument={handleRenameDocument}
              onShareDocument={(d) => void shareDocumentFile(d.name, d.data, d.mimeType)}
              onDownloadDocument={(d) => triggerFileDownload(d.name, d.data, d.mimeType)}
              onDeleteDocument={handleDeleteDocument}
            />
          ) : screen === 'result' && resultState ? (
            <ConversionResultView
              result={resultState}
              dict={dict}
              lang={lang}
              onOpen={() => {
                const target = docs.find((d) => d.id === resultState.docId);
                if (target) {
                  handleOpenDocument(target);
                } else if (resultState.workbook) {
                  setActiveWorkbook(resultState.workbook);
                  setScreen('excel-editor');
                }
              }}
              onShare={async () => {
                const target = docs.find((d) => d.id === resultState.docId);
                if (target) {
                  await shareDocumentFile(target.name, target.data, target.mimeType);
                }
              }}
              onSaveCopy={() => {
                const target = docs.find((d) => d.id === resultState.docId);
                if (target) {
                  triggerFileDownload(target.name, target.data, target.mimeType);
                }
              }}
              onReconvert={() => setScreen(resultState.originScreen)}
              onBackHome={() => setScreen('home')}
            />
          ) : null}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (<= 64px height) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center">
        {navItems.map((item) => {
          const isActive = screen === item.id;
          return (
            <button
              key={`mob-${item.id}`}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 h-full min-h-[48px] ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400 font-bold'
                  : 'text-slate-500 dark:text-slate-400 font-medium'
              }`}
            >
              {item.icon}
              <span className="text-[11px] leading-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* "+" Create / Import Bottom Sheet Modal */}
      {importSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-3">
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {dict.newOrImport}
              </h2>
              <button
                type="button"
                onClick={() => setImportSheetOpen(false)}
                aria-label={dict.cancel}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="w-full flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-start min-h-[56px]"
              >
                <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{dict.importPdf}</div>
                  <div className="text-xs text-slate-500">PDF (.pdf)</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="w-full flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-start min-h-[56px]"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{dict.importExcel}</div>
                  <div className="text-xs text-slate-500">Excel (.xlsx, .xls, .csv)</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => ocrImgInputRef.current?.click()}
                className="w-full flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-start min-h-[56px]"
              >
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 flex items-center justify-center shrink-0">
                  <ScanText className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{dict.importImageOcr}</div>
                  <div className="text-xs text-slate-500">PNG, JPG → Excel (OCR)</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportSheetOpen(false);
                  setToolMode('create');
                  setScreen('tools');
                }}
                className="w-full flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-start min-h-[56px]"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0">
                  <FilePlus2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{dict.createNewPdf}</div>
                  <div className="text-xs text-slate-500">{formatBytes(0)} → PDF</div>
                </div>
              </button>
            </div>

            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const saved = await handleImportRawFile(file);
                setImportSheetOpen(false);
                handleOpenDocument(saved);
              }}
              className="hidden"
            />
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const saved = await handleImportRawFile(file);
                setImportSheetOpen(false);
                handleOpenDocument(saved);
              }}
              className="hidden"
            />
            <input
              ref={ocrImgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const saved = await handleImportRawFile(file);
                setImportSheetOpen(false);
                // Convert uploaded image into single-page PDF or pass to OCR
                if (saved.kind === 'image') {
                  const { createPdfFromTextAndImages } = await import('./engines/pdfEngine');
                  const pdfBytes = await createPdfFromTextAndImages({
                    title: '',
                    bodyText: '',
                    images: [{ bytes: saved.data, mimeType: saved.mimeType }],
                  });
                  const pdfDoc: StoredDocument = {
                    ...saved,
                    id: `scan-${Date.now()}`,
                    name: saved.name.replace(/\.[^.]+$/, '') + '_scan.pdf',
                    kind: 'pdf',
                    mimeType: 'application/pdf',
                    size: pdfBytes.byteLength,
                    data: pdfBytes,
                  };
                  await upsertDoc(pdfDoc);
                  handleConvertPdfToExcel(pdfDoc, true);
                }
              }}
              className="hidden"
            />
          </div>
        </div>
      )}

      <OfflineIndicator lang={lang} />
    </div>
  );
}
