import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bold,
  ChevronLeft,
  ChevronRight,
  Circle,
  Highlighter,
  Image as ImageIcon,
  Italic,
  MessageSquarePlus,
  MousePointer2,
  Pen,
  PenTool,
  Redo2,
  Save,
  Square,
  Strikethrough,
  Trash2,
  Type as TypeIcon,
  Underline,
  Undo2,
} from 'lucide-react';
import { applyEditsToPdf } from '../engines/pdfEngine';
import { openPdfDocument, type LoadedPdfHandle } from '../engines/pdfReaderService';
import type { Dictionary } from '../i18n/translations';
import type { Language, PdfAnnotation, PdfAnnotationType, StoredDocument } from '../types';
import { SignaturePadModal } from './SignaturePadModal';

interface PdfEditorViewProps {
  doc: StoredDocument;
  dict: Dictionary;
  lang: Language;
  onSaveEditedPdf: (newBytes: Uint8Array, sourceDoc: StoredDocument) => Promise<void>;
  onBack: () => void;
}

export const PdfEditorView: React.FC<PdfEditorViewProps> = ({
  doc,
  dict,
  lang,
  onSaveEditedPdf,
  onBack,
}) => {
  const [handle, setHandle] = useState<LoadedPdfHandle | null>(null);
  const [numPages, setNumPages] = useState(doc.pageCount || 1);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSizePx, setPageSizePx] = useState({ width: 595, height: 842 });

  const [activeTool, setActiveTool] = useState<PdfAnnotationType | 'select'>('select');
  const [color, setColor] = useState('#1D4ED8');
  const [fontSize, setFontSize] = useState(16);
  const [fontFamily, setFontFamily] = useState<'sans' | 'serif' | 'mono'>('sans');
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [underlineText, setUnderlineText] = useState(false);
  const [strokeWidth, setStrokeWidth] = useState(3);

  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [undoStack, setUndoStack] = useState<PdfAnnotation[][]>([]);
  const [redoStack, setRedoStack] = useState<PdfAnnotation[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [sigModalOpen, setSigModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Interaction state on overlay
  const [dragState, setDragState] = useState<{
    mode: 'draw-shape' | 'draw-pen' | 'move' | 'resize';
    targetId?: string;
    startX: number;
    startY: number;
    origX?: number;
    origY?: number;
    origW?: number;
    origH?: number;
    draftAnn?: PdfAnnotation;
  } | null>(null);

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const pushHistory = (nextAnns: PdfAnnotation[]) => {
    setUndoStack((prev) => [...prev.slice(-25), annotations]);
    setRedoStack([]);
    setAnnotations(nextAnns);
  };

  useEffect(() => {
    let active = true;
    let loaded: LoadedPdfHandle | null = null;
    openPdfDocument(doc.data).then((h) => {
      if (!active) {
        void h.destroy();
        return;
      }
      loaded = h;
      setHandle(h);
      setNumPages(h.numPages);
      setCurrentPage(1);
    });
    return () => {
      active = false;
      if (loaded) void loaded.destroy();
    };
  }, [doc.id, doc.data]);

  useEffect(() => {
    if (!handle || !bgCanvasRef.current) return;
    handle.renderPageToCanvas(currentPage, bgCanvasRef.current, 1.15, 0).then((dims) => {
      setPageSizePx(dims);
    });
  }, [handle, currentPage]);

  const getNormalizedCoords = (e: React.PointerEvent) => {
    const el = overlayRef.current!;
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== overlayRef.current && activeTool === 'select') {
      return;
    }

    const pt = getNormalizedCoords(e);

    if (activeTool === 'select') {
      setSelectedId(null);
      return;
    }

    if (activeTool === 'text' || activeTool === 'note') {
      const newAnn: PdfAnnotation = {
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        pageNumber: currentPage,
        type: activeTool,
        x: Math.min(0.75, pt.x),
        y: Math.min(0.88, pt.y),
        width: activeTool === 'note' ? 0.24 : 0.26,
        height: activeTool === 'note' ? 0.09 : 0.05,
        color: activeTool === 'note' ? '#CA8A04' : color,
        text: activeTool === 'note' ? (lang === 'ar' ? 'ملاحظة جديدة' : 'New note') : (lang === 'ar' ? 'نص جديد' : 'New text'),
        fontSize,
        fontFamily,
        bold,
        italic,
        underline: underlineText,
      };
      pushHistory([...annotations, newAnn]);
      setSelectedId(newAnn.id);
      setActiveTool('select');
      return;
    }

    if (activeTool === 'pen') {
      const draft: PdfAnnotation = {
        id: `ann-${Date.now()}`,
        pageNumber: currentPage,
        type: 'pen',
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        color,
        strokeWidth,
        points: [pt],
      };
      setDragState({ mode: 'draw-pen', startX: pt.x, startY: pt.y, draftAnn: draft });
      return;
    }

    if (
      activeTool === 'highlight' ||
      activeTool === 'underline' ||
      activeTool === 'strike' ||
      activeTool === 'rect' ||
      activeTool === 'circle' ||
      activeTool === 'arrow'
    ) {
      const draft: PdfAnnotation = {
        id: `ann-${Date.now()}`,
        pageNumber: currentPage,
        type: activeTool,
        x: pt.x,
        y: pt.y,
        width: 0.02,
        height: activeTool === 'highlight' ? 0.03 : 0.02,
        color: activeTool === 'highlight' ? '#FACC15' : color,
        strokeWidth,
        opacity: activeTool === 'highlight' ? 0.35 : 1,
      };
      setDragState({ mode: 'draw-shape', startX: pt.x, startY: pt.y, draftAnn: draft });
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const pt = getNormalizedCoords(e);

    if (dragState.mode === 'draw-pen' && dragState.draftAnn) {
      const pts = [...(dragState.draftAnn.points ?? []), pt];
      setDragState({ ...dragState, draftAnn: { ...dragState.draftAnn, points: pts } });
      return;
    }

    if (dragState.mode === 'draw-shape' && dragState.draftAnn) {
      const isArrow = dragState.draftAnn.type === 'arrow';
      const x = isArrow ? dragState.startX : Math.min(dragState.startX, pt.x);
      const y = isArrow ? dragState.startY : Math.min(dragState.startY, pt.y);
      const width = isArrow ? pt.x - dragState.startX : Math.abs(pt.x - dragState.startX);
      const height = isArrow ? pt.y - dragState.startY : Math.abs(pt.y - dragState.startY);
      setDragState({
        ...dragState,
        draftAnn: { ...dragState.draftAnn, x, y, width, height },
      });
      return;
    }

    if (dragState.mode === 'move' && dragState.targetId) {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === dragState.targetId
            ? {
                ...a,
                x: Math.max(0, Math.min(0.95, (dragState.origX ?? a.x) + dx)),
                y: Math.max(0, Math.min(0.95, (dragState.origY ?? a.y) + dy)),
              }
            : a
        )
      );
      return;
    }

    if (dragState.mode === 'resize' && dragState.targetId) {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === dragState.targetId
            ? {
                ...a,
                width: Math.max(0.05, (dragState.origW ?? a.width) + dx),
                height: Math.max(0.03, (dragState.origH ?? a.height) + dy),
              }
            : a
        )
      );
    }
  };

  const handleOverlayPointerUp = () => {
    if (!dragState) return;
    if ((dragState.mode === 'draw-pen' || dragState.mode === 'draw-shape') && dragState.draftAnn) {
      pushHistory([...annotations, dragState.draftAnn]);
      setSelectedId(dragState.draftAnn.id);
    }
    setDragState(null);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, annotations]);
    setUndoStack((u) => u.slice(0, -1));
    setAnnotations(prev);
    setSelectedId(null);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, annotations]);
    setRedoStack((r) => r.slice(0, -1));
    setAnnotations(next);
  };

  const handleDeleteSelected = () => {
    if (!selectedId) return;
    pushHistory(annotations.filter((a) => a.id !== selectedId));
    setSelectedId(null);
  };

  const handleInsertSignature = (dataUrl: string) => {
    const newAnn: PdfAnnotation = {
      id: `sig-${Date.now()}`,
      pageNumber: currentPage,
      type: 'signature',
      x: 0.35,
      y: 0.7,
      width: 0.28,
      height: 0.12,
      color: '#0F172A',
      imageDataUrl: dataUrl,
    };
    pushHistory([...annotations, newAnn]);
    setSelectedId(newAnn.id);
    setActiveTool('select');
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const newAnn: PdfAnnotation = {
        id: `img-${Date.now()}`,
        pageNumber: currentPage,
        type: 'image',
        x: 0.25,
        y: 0.25,
        width: 0.35,
        height: 0.24,
        color: '#000000',
        imageDataUrl: dataUrl,
      };
      pushHistory([...annotations, newAnn]);
      setSelectedId(newAnn.id);
      setActiveTool('select');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await applyEditsToPdf(doc.data, annotations);
      await onSaveEditedPdf(updated, doc);
    } finally {
      setSaving(false);
    }
  };

  const selectedAnn = annotations.find((a) => a.id === selectedId) ?? null;

  const updateSelectedAnn = (patch: Partial<PdfAnnotation>) => {
    if (!selectedId) return;
    setAnnotations((prev) => prev.map((a) => (a.id === selectedId ? { ...a, ...patch } : a)));
  };

  const pageAnns = [
    ...annotations.filter((a) => a.pageNumber === currentPage),
    ...(dragState?.draftAnn ? [dragState.draftAnn] : []),
  ];

  const tools: Array<{ id: PdfAnnotationType | 'select'; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: dict.toolSelect, icon: <MousePointer2 className="w-4 h-4" /> },
    { id: 'text', label: dict.toolText, icon: <TypeIcon className="w-4 h-4" /> },
    { id: 'highlight', label: dict.toolHighlight, icon: <Highlighter className="w-4 h-4" /> },
    { id: 'underline', label: dict.toolUnderline, icon: <Underline className="w-4 h-4" /> },
    { id: 'strike', label: dict.toolStrike, icon: <Strikethrough className="w-4 h-4" /> },
    { id: 'pen', label: dict.toolPen, icon: <Pen className="w-4 h-4" /> },
    { id: 'rect', label: dict.toolRect, icon: <Square className="w-4 h-4" /> },
    { id: 'circle', label: dict.toolCircle, icon: <Circle className="w-4 h-4" /> },
    { id: 'arrow', label: dict.toolArrow, icon: <ArrowUpRight className="w-4 h-4" /> },
    { id: 'note', label: dict.toolNote, icon: <MessageSquarePlus className="w-4 h-4" /> },
  ];

  return (
    <div className="flex flex-col h-[calc(100vh-7.5rem)] lg:h-[calc(100vh-5.5rem)] gap-3">
      {/* Header Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[38px]"
          >
            {dict.back}
          </button>
          <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate max-w-[170px] sm:max-w-xs">
            {doc.name}
          </span>
        </div>

        {/* Page Switcher */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            aria-label="Prev page"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-35"
          >
            {lang === 'ar' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <span className="text-xs font-mono font-semibold tabular-nums px-1.5">
            {currentPage} / {numPages}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
            disabled={currentPage >= numPages}
            aria-label="Next page"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-35"
          >
            {lang === 'ar' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            aria-label={dict.undo}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-35"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            aria-label={dict.redo}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-35"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 min-h-[38px] whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? '...' : dict.savePdf}</span>
          </button>
        </div>
      </div>

      {/* Main Editor Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2 flex flex-wrap items-center gap-1 shrink-0">
        {tools.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTool(t.id)}
            className={`inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[36px] ${
              activeTool === t.id
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {t.icon}
            <span className="hidden xl:inline">{t.label}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => setSigModalOpen(true)}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 px-2 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap min-h-[36px]"
        >
          <PenTool className="w-4 h-4" />
          <span className="hidden xl:inline">{dict.toolSignature}</span>
        </button>

        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 px-2 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap min-h-[36px]"
        >
          <ImageIcon className="w-4 h-4" />
          <span className="hidden xl:inline">{dict.toolImage}</span>
        </button>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg"
          onChange={handleUploadImage}
          className="hidden"
        />

        {/* Color & Style Controls */}
        <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

        <input
          type="color"
          value={selectedAnn ? selectedAnn.color : color}
          onChange={(e) => {
            setColor(e.target.value);
            if (selectedAnn) updateSelectedAnn({ color: e.target.value });
          }}
          aria-label="Color"
          className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
        />

        <select
          value={selectedAnn?.fontFamily ?? fontFamily}
          onChange={(e) => {
            const val = e.target.value as 'sans' | 'serif' | 'mono';
            setFontFamily(val);
            if (selectedAnn) updateSelectedAnn({ fontFamily: val });
          }}
          aria-label="Font family"
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs min-h-[36px]"
        >
          <option value="sans">Sans</option>
          <option value="serif">Serif</option>
          <option value="mono">Mono</option>
        </select>

        <select
          value={selectedAnn?.fontSize ?? fontSize}
          onChange={(e) => {
            const val = Number(e.target.value);
            setFontSize(val);
            if (selectedAnn) updateSelectedAnn({ fontSize: val });
          }}
          aria-label="Font size"
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs font-mono min-h-[36px]"
        >
          {[12, 14, 16, 20, 24, 32, 42].map((sz) => (
            <option key={sz} value={sz}>
              {sz}px
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => {
            const next = !(selectedAnn ? selectedAnn.bold : bold);
            setBold(next);
            if (selectedAnn) updateSelectedAnn({ bold: next });
          }}
          aria-label="Bold"
          className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border ${
            (selectedAnn ? selectedAnn.bold : bold)
              ? 'bg-blue-600 text-white border-blue-600'
              : 'border-slate-200 dark:border-slate-700'
          }`}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !(selectedAnn ? selectedAnn.italic : italic);
            setItalic(next);
            if (selectedAnn) updateSelectedAnn({ italic: next });
          }}
          aria-label="Italic"
          className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border ${
            (selectedAnn ? selectedAnn.italic : italic)
              ? 'bg-blue-600 text-white border-blue-600'
              : 'border-slate-200 dark:border-slate-700'
          }`}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !(selectedAnn ? selectedAnn.underline : underlineText);
            setUnderlineText(next);
            if (selectedAnn) updateSelectedAnn({ underline: next });
          }}
          aria-label="Underline"
          className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border ${
            (selectedAnn ? selectedAnn.underline : underlineText)
              ? 'bg-blue-600 text-white border-blue-600'
              : 'border-slate-200 dark:border-slate-700'
          }`}
        >
          <Underline className="w-3.5 h-3.5" />
        </button>

        {selectedId && (
          <button
            type="button"
            onClick={handleDeleteSelected}
            className="inline-flex items-center gap-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 min-h-[36px]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{dict.deleteSelected}</span>
          </button>
        )}
      </div>

      {/* Interactive PDF Canvas + Vector/DOM Annotation Layer */}
      <div className="flex-1 min-h-0 rounded-2xl bg-slate-200/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-auto p-4 flex justify-center items-start">
        <div
          className="relative shadow-xl bg-white select-none"
          style={{ width: pageSizePx.width, height: pageSizePx.height }}
        >
          <canvas ref={bgCanvasRef} className="block w-full h-full pointer-events-none" />

          {/* SVG Layer for Pen & Shapes */}
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {pageAnns.map((ann) => {
              if (ann.type === 'pen' && ann.points && ann.points.length > 1) {
                const d = ann.points
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 1000} ${p.y * 1000}`)
                  .join(' ');
                return (
                  <path
                    key={ann.id}
                    d={d}
                    fill="none"
                    stroke={ann.color}
                    strokeWidth={(ann.strokeWidth ?? 3) * 1.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              }
              if (ann.type === 'rect') {
                return (
                  <rect
                    key={ann.id}
                    x={ann.x * 1000}
                    y={ann.y * 1000}
                    width={ann.width * 1000}
                    height={ann.height * 1000}
                    fill="none"
                    stroke={ann.color}
                    strokeWidth={(ann.strokeWidth ?? 2) * 1.5}
                  />
                );
              }
              if (ann.type === 'circle') {
                return (
                  <ellipse
                    key={ann.id}
                    cx={(ann.x + ann.width / 2) * 1000}
                    cy={(ann.y + ann.height / 2) * 1000}
                    rx={(ann.width / 2) * 1000}
                    ry={(ann.height / 2) * 1000}
                    fill="none"
                    stroke={ann.color}
                    strokeWidth={(ann.strokeWidth ?? 2) * 1.5}
                  />
                );
              }
              if (ann.type === 'arrow') {
                const x1 = ann.x * 1000;
                const y1 = ann.y * 1000;
                const x2 = (ann.x + ann.width) * 1000;
                const y2 = (ann.y + ann.height) * 1000;
                return (
                  <line
                    key={ann.id}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={ann.color}
                    strokeWidth={(ann.strokeWidth ?? 3) * 1.5}
                    strokeLinecap="round"
                  />
                );
              }
              if (ann.type === 'highlight') {
                return (
                  <rect
                    key={ann.id}
                    x={ann.x * 1000}
                    y={ann.y * 1000}
                    width={ann.width * 1000}
                    height={ann.height * 1000}
                    fill={ann.color}
                    opacity={ann.opacity ?? 0.35}
                  />
                );
              }
              if (ann.type === 'underline') {
                return (
                  <line
                    key={ann.id}
                    x1={ann.x * 1000}
                    y1={(ann.y + ann.height) * 1000}
                    x2={(ann.x + ann.width) * 1000}
                    y2={(ann.y + ann.height) * 1000}
                    stroke={ann.color}
                    strokeWidth={(ann.strokeWidth ?? 2.5) * 1.5}
                  />
                );
              }
              if (ann.type === 'strike') {
                return (
                  <line
                    key={ann.id}
                    x1={ann.x * 1000}
                    y1={(ann.y + ann.height / 2) * 1000}
                    x2={(ann.x + ann.width) * 1000}
                    y2={(ann.y + ann.height / 2) * 1000}
                    stroke={ann.color}
                    strokeWidth={(ann.strokeWidth ?? 2.5) * 1.5}
                  />
                );
              }
              return null;
            })}
          </svg>

          {/* Interactive Hit-Test Overlay */}
          <div
            ref={overlayRef}
            data-testid="pdf-editor-overlay"
            onPointerDown={handleOverlayPointerDown}
            onPointerMove={handleOverlayPointerMove}
            onPointerUp={handleOverlayPointerUp}
            className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
          >
            {pageAnns.map((ann) => {
              const isSelected = ann.id === selectedId;

              if (ann.type === 'text' || ann.type === 'note') {
                return (
                  <div
                    key={ann.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(ann.id);
                      const pt = getNormalizedCoords(e);
                      setDragState({
                        mode: 'move',
                        targetId: ann.id,
                        startX: pt.x,
                        startY: pt.y,
                        origX: ann.x,
                        origY: ann.y,
                      });
                    }}
                    style={{
                      left: `${ann.x * 100}%`,
                      top: `${ann.y * 100}%`,
                      width: `${Math.max(16, ann.width * 100)}%`,
                    }}
                    className={`absolute p-1 rounded cursor-move ${
                      ann.type === 'note'
                        ? 'bg-amber-100/95 border border-amber-400 text-amber-950 shadow-sm'
                        : ''
                    } ${isSelected ? 'ring-2 ring-blue-500' : ''}`}
                  >
                    <input
                      type="text"
                      value={ann.text ?? ''}
                      onChange={(e) => updateSelectedAnn({ text: e.target.value })}
                      onPointerDown={(e) => e.stopPropagation()}
                      style={{
                        color: ann.type === 'note' ? '#451A03' : ann.color,
                        fontSize: `${ann.fontSize ?? 14}px`,
                        fontFamily:
                          ann.fontFamily === 'serif'
                            ? 'Georgia, serif'
                            : ann.fontFamily === 'mono'
                            ? 'JetBrains Mono, monospace'
                            : 'inherit',
                        fontWeight: ann.bold ? 700 : 400,
                        fontStyle: ann.italic ? 'italic' : 'normal',
                        textDecoration: ann.underline ? 'underline' : 'none',
                      }}
                      className="w-full bg-transparent focus:outline-none"
                    />
                  </div>
                );
              }

              if ((ann.type === 'signature' || ann.type === 'image') && ann.imageDataUrl) {
                return (
                  <div
                    key={ann.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(ann.id);
                      const pt = getNormalizedCoords(e);
                      setDragState({
                        mode: 'move',
                        targetId: ann.id,
                        startX: pt.x,
                        startY: pt.y,
                        origX: ann.x,
                        origY: ann.y,
                      });
                    }}
                    style={{
                      left: `${ann.x * 100}%`,
                      top: `${ann.y * 100}%`,
                      width: `${ann.width * 100}%`,
                      height: `${ann.height * 100}%`,
                    }}
                    className={`absolute cursor-move ${isSelected ? 'ring-2 ring-blue-500' : ''}`}
                  >
                    <img
                      src={ann.imageDataUrl}
                      alt={ann.type}
                      className="w-full h-full object-contain pointer-events-none"
                    />
                    {isSelected && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const pt = getNormalizedCoords(e);
                          setDragState({
                            mode: 'resize',
                            targetId: ann.id,
                            startX: pt.x,
                            startY: pt.y,
                            origW: ann.width,
                            origH: ann.height,
                          });
                        }}
                        className="absolute -bottom-2 -end-2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              }

              return null;
            })}
          </div>
        </div>
      </div>

      <SignaturePadModal
        isOpen={sigModalOpen}
        onClose={() => setSigModalOpen(false)}
        onSave={handleInsertSignature}
        dict={dict}
      />
    </div>
  );
};
