import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Eraser,
  FilePlus2,
  Flashlight,
  Highlighter,
  Minus,
  MousePointer,
  PanelLeft,
  PenTool,
  Plus,
  Pointer,
  Radio,
  Redo2,
  Shapes,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BOARD_COLORS,
  exportAnnotatedDeckAsPdf,
  exportAnnotatedImage,
  THICKNESS_PRESETS,
  type BoardTool,
  type DeckExportSlide,
  type ShapeKind,
  type WhiteboardPageDef,
} from '@/src/lib/annotations';
import { AnnotationOverlay } from '@/src/components/AnnotationOverlay';
import { useDeckAnnotations } from '@/src/hooks/useDeckAnnotations';
import { useToast } from '@/src/components/ToastProvider';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

type DeckSlide =
  | { type: 'pdf-page'; pdfPageNumber: number; key: string; label: string }
  | { type: 'image-page'; key: string; label: string }
  | { type: 'whiteboard'; whiteboard: WhiteboardPageDef; key: string; label: string };

interface TeacherPresentationModalProps {
  open: boolean;
  onClose: () => void;
  fileId: string;
  title: string;
  sourceKind: 'pdf' | 'image';
  sourceUrl: string;
  initialPdfPage?: number;
}

const ThumbnailPreview = React.memo(function ThumbnailPreview({
  pdfDoc,
  slide,
  imageUrl,
  isNear,
}: {
  pdfDoc: pdfjsLib.PDFDocumentProxy | null;
  slide: DeckSlide;
  imageUrl: string;
  isNear: boolean;
}) {
  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderedRef = useRef<string | null>(null);

  useEffect(() => {
    if (slide.type !== 'pdf-page' || !pdfDoc || !isNear) return;
    const renderKey = `${slide.key}`;
    if (renderedRef.current === renderKey) return;

    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    async function renderThumb() {
      if (!pdfDoc || !thumbCanvasRef.current || slide.type !== 'pdf-page') return;
      try {
        const page = await pdfDoc.getPage(slide.pdfPageNumber);
        if (cancelled || !thumbCanvasRef.current) return;
        const base = page.getViewport({ scale: 1 });
        const scale = 112 / base.width;
        const vp = page.getViewport({ scale });
        const canvas = thumbCanvasRef.current;
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        renderTask = page.render({ canvasContext: ctx, viewport: vp, canvas });
        await renderTask.promise;
        if (!cancelled) renderedRef.current = renderKey;
      } catch {
        // Ignore cancelled thumbnail renders
      }
    }

    void renderThumb();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, slide, isNear]);

  if (slide.type === 'whiteboard') {
    return (
      <div className="w-full h-16 rounded bg-[#FFFDF8] border border-dashed border-[#94A3B8] flex items-center justify-center text-[10px] font-semibold text-[#475569]">
        Whiteboard
      </div>
    );
  }

  if (slide.type === 'image-page') {
    return (
      <img
        src={imageUrl}
        alt=""
        referrerPolicy="no-referrer"
        className="w-full h-16 object-cover rounded bg-white"
      />
    );
  }

  return (
    <div className="w-full min-h-14 bg-white rounded overflow-hidden flex items-center justify-center">
      <canvas ref={thumbCanvasRef} className="max-w-full h-auto block" />
    </div>
  );
});

const TeacherPresentationModal = React.memo(function TeacherPresentationModal({
  open,
  onClose,
  fileId,
  title,
  sourceKind,
  sourceUrl,
  initialPdfPage = 1,
}: TeacherPresentationModalProps) {
  const { showToast } = useToast();
  const {
    deck,
    addAnnotation,
    eraseAnnotations,
    clearPage,
    undoPage,
    redoPage,
    addWhiteboardPage,
    removeWhiteboardPage,
    reloadFromStorage,
    canUndo,
    canRedo,
  } = useDeckAnnotations(fileId, open);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(sourceKind === 'image' ? 1 : 0);
  const [loadingDoc, setLoadingDoc] = useState(sourceKind === 'pdf');
  const [currentSlideIdx, setCurrentSlideIdx] = useState(0);
  const [showThumbnails, setShowThumbnails] = useState(true);

  // Tool Dock State
  const [tool, setTool] = useState<BoardTool>('pen');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('arrow');
  const [showShapeMenu, setShowShapeMenu] = useState(false);
  const [color, setColor] = useState<string>(BOARD_COLORS[0].hex);
  const [widthNorm, setWidthNorm] = useState<number>(THICKNESS_PRESETS[1].widthNorm);
  const [spotlightRadiusPx, setSpotlightRadiusPx] = useState(125);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [exporting, setExporting] = useState(false);

  // Stage geometry & base PDF canvas
  const stageAreaRef = useRef<HTMLDivElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nearbyCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const pendingJumpWbIdRef = useRef<string | null>(null);
  const [stageBounds, setStageBounds] = useState({ width: 960, height: 640 });
  const [slideSize, setSlideSize] = useState({ width: 800, height: 560 });
  const [baseAspect, setBaseAspect] = useState(1.414);

  useEffect(() => {
    if (open) {
      reloadFromStorage();
      setZoomScale(1);
    }
  }, [open, reloadFromStorage]);

  // Measure available stage area dynamically
  useEffect(() => {
    if (!open) return;
    const measure = () => {
      if (!stageAreaRef.current) return;
      setStageBounds({
        width: Math.max(320, stageAreaRef.current.clientWidth - 48),
        height: Math.max(280, stageAreaRef.current.clientHeight - 48),
      });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, showThumbnails]);

  // Load PDF document when Presentation opens for PDF files
  useEffect(() => {
    if (!open || sourceKind !== 'pdf') {
      setPdfDoc(null);
      return;
    }
    let cancelled = false;
    setLoadingDoc(true);
    nearbyCacheRef.current.clear();

    const loadingTask = pdfjsLib.getDocument({ url: sourceUrl });
    loadingTask.promise
      .then((doc) => {
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setCurrentSlideIdx(Math.max(0, Math.min(doc.numPages - 1, initialPdfPage - 1)));
        setLoadingDoc(false);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingDoc(false);
          showToast('Could not load document into Smart Board.', 'error');
        }
      });

    return () => {
      cancelled = true;
      void loadingTask.destroy();
      nearbyCacheRef.current.clear();
    };
  }, [open, sourceKind, sourceUrl, initialPdfPage, showToast]);

  // Build ordered slide deck interleaving original slides and inserted blank whiteboards
  const slides: DeckSlide[] = useMemo(() => {
    const list: DeckSlide[] = [];
    const baseCount = sourceKind === 'image' ? 1 : Math.max(0, numPages);

    const pushWhiteboardsAfter = (origIdx: number) => {
      for (const wb of deck.whiteboards) {
        if (wb.afterSlideIndex === origIdx) {
          list.push({
            type: 'whiteboard',
            whiteboard: wb,
            key: `wb:${wb.id}`,
            label: wb.title,
          });
        }
      }
    };

    pushWhiteboardsAfter(-1);
    for (let i = 0; i < baseCount; i += 1) {
      if (sourceKind === 'image') {
        list.push({ type: 'image-page', key: 'img:1', label: 'Image Sheet' });
      } else {
        list.push({
          type: 'pdf-page',
          pdfPageNumber: i + 1,
          key: `pdf:${i + 1}`,
          label: `Page ${i + 1}`,
        });
      }
      pushWhiteboardsAfter(i);
    }
    return list;
  }, [sourceKind, numPages, deck.whiteboards]);

  const safeSlideIdx = Math.max(0, Math.min(slides.length - 1, currentSlideIdx));
  const currentSlide = slides[safeSlideIdx] || null;
  const currentKey = currentSlide?.key || '';
  const currentAnnotations = currentKey ? deck.pages[currentKey] || [] : [];

  // Render active PDF page + pre-render ONLY nearby pages (prev / next)
  useEffect(() => {
    if (!open || !currentSlide) return;

    const fitScaleForAspect = (aspect: number) => {
      let w = stageBounds.width;
      let h = w / aspect;
      if (h > stageBounds.height) {
        h = stageBounds.height;
        w = h * aspect;
      }
      return {
        width: Math.max(240, Math.round(w * zoomScale)),
        height: Math.max(180, Math.round(h * zoomScale)),
      };
    };

    if (currentSlide.type === 'whiteboard') {
      setSlideSize(fitScaleForAspect(currentSlide.whiteboard.aspectRatio || baseAspect));
      return;
    }

    if (currentSlide.type === 'image-page') {
      setSlideSize(fitScaleForAspect(baseAspect));
      return;
    }

    if (currentSlide.type === 'pdf-page' && pdfDoc) {
      let cancelled = false;
      let renderTask: pdfjsLib.RenderTask | null = null;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const renderPdfPageToTarget = async (pageNum: number) => {
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) return;
        const baseVp = page.getViewport({ scale: 1 });
        const aspect = baseVp.width / Math.max(1, baseVp.height);
        setBaseAspect(aspect);

        const nextDims = fitScaleForAspect(aspect);
        setSlideSize(nextDims);

        const targetScale = nextDims.width / baseVp.width;
        const cacheKey = `${pageNum}@${Math.round(nextDims.width)}x${dpr}`;
        const cached = nearbyCacheRef.current.get(cacheKey);
        const canvas = baseCanvasRef.current;
        if (!canvas) return;

        canvas.width = Math.floor(nextDims.width * dpr);
        canvas.height = Math.floor(nextDims.height * dpr);

        if (cached) {
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(cached, 0, 0, canvas.width, canvas.height);
        } else {
          const vp = page.getViewport({ scale: targetScale * dpr });
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          renderTask = page.render({ canvasContext: ctx, viewport: vp, canvas });
          await renderTask.promise;
          if (!cancelled) {
            const copy = document.createElement('canvas');
            copy.width = canvas.width;
            copy.height = canvas.height;
            copy.getContext('2d')?.drawImage(canvas, 0, 0);
            nearbyCacheRef.current.set(cacheKey, copy);
            if (nearbyCacheRef.current.size > 6) {
              const firstKey = nearbyCacheRef.current.keys().next().value;
              if (firstKey) nearbyCacheRef.current.delete(firstKey);
            }
          }
        }

        // Pre-warm ONLY nearby adjacent PDF pages (+1 / -1) in background
        const nearbyNums = [pageNum + 1, pageNum - 1].filter((n) => n >= 1 && n <= pdfDoc.numPages);
        for (const n of nearbyNums) {
          const nearPage = await pdfDoc.getPage(n);
          if (cancelled) return;
          const nearBase = nearPage.getViewport({ scale: 1 });
          const nearAspect = nearBase.width / Math.max(1, nearBase.height);
          const nearDims = fitScaleForAspect(nearAspect);
          const nearKey = `${n}@${Math.round(nearDims.width)}x${dpr}`;
          if (!nearbyCacheRef.current.has(nearKey)) {
            const off = document.createElement('canvas');
            off.width = Math.floor(nearDims.width * dpr);
            off.height = Math.floor(nearDims.height * dpr);
            const offCtx = off.getContext('2d');
            if (offCtx) {
              const nearVp = nearPage.getViewport({
                scale: (nearDims.width / nearBase.width) * dpr,
              });
              await nearPage.render({ canvasContext: offCtx, viewport: nearVp, canvas: off }).promise;
              if (!cancelled) nearbyCacheRef.current.set(nearKey, off);
            }
          }
        }
      };

      void renderPdfPageToTarget(currentSlide.pdfPageNumber).catch(() => {});

      return () => {
        cancelled = true;
        renderTask?.cancel();
      };
    }
  }, [open, currentSlide, pdfDoc, stageBounds, zoomScale, baseAspect]);

  useEffect(() => {
    if (!pendingJumpWbIdRef.current) return;
    const targetIdx = slides.findIndex(
      (s) => s.type === 'whiteboard' && s.whiteboard.id === pendingJumpWbIdRef.current
    );
    if (targetIdx >= 0) {
      pendingJumpWbIdRef.current = null;
      setCurrentSlideIdx(targetIdx);
    }
  }, [slides]);

  const handleInsertWhiteboard = useCallback(() => {
    if (!currentSlide) return;
    let afterIdx = 0;
    if (currentSlide.type === 'pdf-page') {
      afterIdx = currentSlide.pdfPageNumber - 1;
    } else if (currentSlide.type === 'image-page') {
      afterIdx = 0;
    } else {
      afterIdx = currentSlide.whiteboard.afterSlideIndex;
    }
    const wb = addWhiteboardPage(afterIdx, baseAspect);
    pendingJumpWbIdRef.current = wb.id;
    setTool('pen');
    showToast(`Added ${wb.title}`);
  }, [currentSlide, addWhiteboardPage, baseAspect, showToast]);

  const goPrev = useCallback(() => {
    setCurrentSlideIdx((idx) => Math.max(0, idx - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentSlideIdx((idx) => Math.min(slides.length - 1, idx + 1));
  }, [slides.length]);

  const handleDownloadAnnotated = useCallback(async () => {
    setExporting(true);
    try {
      const hasWhiteboards = deck.whiteboards.length > 0;
      if (sourceKind === 'image' && !hasWhiteboards) {
        await exportAnnotatedImage(sourceUrl, deck.pages['img:1'] || [], title);
      } else {
        const exportSlides: DeckExportSlide[] = slides.map((s) => {
          if (s.type === 'pdf-page') {
            return { type: 'pdf-page', pdfPageNumber: s.pdfPageNumber, key: s.key };
          }
          if (s.type === 'image-page') {
            return { type: 'image-page', key: s.key };
          }
          return { type: 'whiteboard', whiteboard: s.whiteboard, key: s.key };
        });
        await exportAnnotatedDeckAsPdf({
          sourceKind,
          sourceUrl,
          slides: exportSlides,
          pagesMap: deck.pages,
          title,
        });
      }
      showToast('Downloaded annotated copy.');
    } catch {
      showToast('Could not export annotated copy right now.', 'error');
    } finally {
      setExporting(false);
    }
  }, [deck.pages, deck.whiteboards.length, sourceKind, sourceUrl, slides, title, showToast]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (tool === 'spotlight') {
          setTool('pen');
        } else {
          onClose();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redoPage(currentKey);
        } else {
          undoPage(currentKey);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoPage(currentKey);
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goPrev();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoomScale((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoomScale((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoomScale(1);
      } else {
        const lower = e.key.toLowerCase();
        if (lower === 'v') setTool('view');
        else if (lower === 'p') setTool('pen');
        else if (lower === 'h') setTool('highlighter');
        else if (lower === 'k') setTool('pointer-stick');
        else if (lower === 'l') setTool('laser');
        else if (lower === 's') setTool('shape');
        else if (lower === 't') setTool('text');
        else if (lower === 'n') setTool('sticky-note');
        else if (lower === 'e') setTool('eraser');
        else if (lower === 'g') setTool((prev) => (prev === 'spotlight' ? 'pen' : 'spotlight'));
        else if (lower === 'b') handleInsertWhiteboard();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, tool, currentKey, onClose, goNext, goPrev, undoPage, redoPage, handleInsertWhiteboard]);

  if (!open) return null;

  const toolItems: Array<{
    id: BoardTool;
    label: string;
    shortcut: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'view', label: 'Navigate', shortcut: 'V', icon: MousePointer },
    { id: 'pen', label: 'Pen', shortcut: 'P', icon: PenTool },
    { id: 'highlighter', label: 'Highlight', shortcut: 'H', icon: Highlighter },
    { id: 'pointer-stick', label: 'Pointer', shortcut: 'K', icon: Pointer },
    { id: 'laser', label: 'Laser', shortcut: 'L', icon: Radio },
    { id: 'shape', label: 'Shapes', shortcut: 'S', icon: Shapes },
    { id: 'text', label: 'Text', shortcut: 'T', icon: Type },
    { id: 'sticky-note', label: 'Sticky Note', shortcut: 'N', icon: StickyNote },
    { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser },
    { id: 'spotlight', label: 'Spotlight', shortcut: 'G', icon: Flashlight },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Teacher Presentation Smart Board"
      className="fixed inset-0 z-50 bg-[#0D1117] text-[#F1F5F9] flex flex-col select-none font-inter"
    >
      {/* Top Dark Smart Board Bar */}
      <header className="h-14 px-3 sm:px-5 bg-[#151B26] border-b border-[#263042] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setShowThumbnails((s) => !s)}
            aria-label="Toggle page thumbnails"
            title="Toggle thumbnails"
            className={`min-h-9 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              showThumbnails
                ? 'bg-[#263248] border-[#3C4D6D] text-white'
                : 'bg-[#1A2230] border-[#2C374D] text-[#CBD5E1] hover:text-white'
            }`}
          >
            <PanelLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Pages</span>
          </button>

          <div className="min-w-0">
            <h2 className="font-fraunces text-sm sm:text-base font-semibold text-white truncate">
              {title}
            </h2>
          </div>
        </div>

        {/* Center Slide Counter + Prev/Next */}
        <div className="flex items-center gap-1.5 bg-[#1C2433] border border-[#2D384C] rounded-lg px-1.5 py-1">
          <button
            type="button"
            disabled={safeSlideIdx <= 0}
            onClick={goPrev}
            aria-label="Previous slide"
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#2A354B] disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="font-mono text-xs font-semibold px-2 tabular-nums whitespace-nowrap">
            {slides.length > 0 ? `${safeSlideIdx + 1} / ${slides.length}` : '0 / 0'}
            {currentSlide?.type === 'whiteboard' ? ' · Board' : ''}
          </span>
          <button
            type="button"
            disabled={safeSlideIdx >= slides.length - 1}
            onClick={goNext}
            aria-label="Next slide"
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#2A354B] disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Right Actions: Export + Exit */}
        <div className="flex items-center gap-2 shrink-0">
          {tool === 'spotlight' && (
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#1D2535] border border-[#2F3B52] text-xs">
              <span className="text-[#94A3B8]">Beam</span>
              <input
                type="range"
                min={70}
                max={240}
                value={spotlightRadiusPx}
                onChange={(e) => setSpotlightRadiusPx(Number(e.target.value))}
                aria-label="Spotlight size"
                className="w-20 accent-[#2F5BEA] cursor-pointer"
              />
            </div>
          )}

          <button
            type="button"
            disabled={exporting || slides.length === 0}
            onClick={() => void handleDownloadAnnotated()}
            className="min-h-9 px-3 sm:px-4 rounded-lg bg-cobalt hover:bg-[#254ED2] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">
              {exporting ? 'Preparing copy...' : 'Download annotated copy'}
            </span>
            <span className="sm:hidden">{exporting ? '...' : 'Export'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-9 px-3 rounded-lg border border-[#323F56] bg-[#1D2535] hover:bg-[#283349] text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </header>

      {/* Main Stage Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Collapsible Page Thumbnails */}
        {showThumbnails && (
          <aside className="w-40 sm:w-44 bg-[#131822] border-r border-[#252F40] flex flex-col shrink-0">
            <div className="px-3 py-2.5 border-b border-[#252F40] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#94A3B8]">Slides ({slides.length})</span>
              <button
                type="button"
                onClick={handleInsertWhiteboard}
                title="Insert blank whiteboard page (B)"
                className="text-[11px] font-semibold text-[#60A5FA] hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Board</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
              {slides.map((slide, idx) => {
                const isActive = idx === safeSlideIdx;
                const isNear = Math.abs(idx - safeSlideIdx) <= 4;
                const count = (deck.pages[slide.key] || []).length;

                return (
                  <div
                    key={slide.key}
                    className={`rounded-xl p-1.5 border transition-colors ${
                      isActive
                        ? 'border-cobalt bg-[#1C2742]'
                        : 'border-[#252F40] bg-[#181F2C] hover:border-[#3A4863]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setCurrentSlideIdx(idx)}
                      className="w-full text-left space-y-1.5 cursor-pointer"
                    >
                      <ThumbnailPreview
                        pdfDoc={pdfDoc}
                        slide={slide}
                        imageUrl={sourceUrl}
                        isNear={isNear}
                      />
                      <div className="flex items-center justify-between gap-1 px-0.5">
                        <span className="font-mono text-[11px] text-[#CBD5E1] truncate tabular-nums">
                          {idx + 1}. {slide.label}
                        </span>
                        {count > 0 && (
                          <span
                            title={`${count} annotations`}
                            className="w-2 h-2 rounded-full bg-[#FACC15] shrink-0"
                          />
                        )}
                      </div>
                    </button>

                    {slide.type === 'whiteboard' && (
                      <button
                        type="button"
                        onClick={() => {
                          removeWhiteboardPage(slide.whiteboard.id);
                          setCurrentSlideIdx((p) => Math.max(0, p - 1));
                        }}
                        className="mt-1 w-full py-0.5 rounded text-[10px] font-semibold text-[#FCA5A5] hover:bg-[#3A1E24] cursor-pointer"
                      >
                        Remove whiteboard
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Center Dark Smart Board Canvas Area */}
        <div
          ref={stageAreaRef}
          className="flex-1 min-w-0 overflow-auto flex items-center justify-center p-4 sm:p-6 bg-[#0B0F17] relative"
        >
          {loadingDoc ? (
            <div className="w-full max-w-2xl h-[540px] rounded-xl bg-[#161D2A] border border-[#263144] flex items-center justify-center text-sm text-[#94A3B8]">
              Preparing smart board...
            </div>
          ) : !currentSlide ? (
            <div className="text-sm text-[#94A3B8]">No pages available to present.</div>
          ) : (
            <div
              style={{ width: slideSize.width, height: slideSize.height }}
              className="relative shrink-0 rounded-lg overflow-hidden shadow-2xl bg-white border border-[#2B364A]"
            >
              {/* Slide Content Layer */}
              {currentSlide.type === 'whiteboard' ? (
                <div className="w-full h-full bg-[#FFFDF8] relative">
                  <div className="absolute top-3 left-4 text-[11px] font-mono text-[#94A3B8] pointer-events-none">
                    {currentSlide.label} · Teacher Whiteboard
                  </div>
                </div>
              ) : currentSlide.type === 'image-page' ? (
                <img
                  src={sourceUrl}
                  alt={title}
                  referrerPolicy="no-referrer"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    if (img.naturalWidth && img.naturalHeight) {
                      setBaseAspect(img.naturalWidth / img.naturalHeight);
                    }
                  }}
                  draggable={false}
                  className="w-full h-full object-contain block bg-white pointer-events-none"
                />
              ) : (
                <canvas
                  ref={baseCanvasRef}
                  className="w-full h-full block pointer-events-none"
                />
              )}

              {/* Smooth Dual-Canvas Annotation & Interactive Overlay */}
              <AnnotationOverlay
                width={slideSize.width}
                height={slideSize.height}
                items={currentAnnotations}
                tool={tool}
                color={color}
                widthNorm={widthNorm}
                shapeKind={shapeKind}
                spotlightRadiusPx={spotlightRadiusPx}
                onAddAnnotation={(item) => addAnnotation(currentKey, item)}
                onEraseAnnotations={(ids) => eraseAnnotations(currentKey, ids)}
              />
            </div>
          )}

          {/* Subtle Bottom Keyboard / Zoom Status Hint */}
          <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 hidden lg:flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-[#151B26]/95 border border-[#273142] text-[11px] text-[#94A3B8] pointer-events-none shadow-lg">
            <span>←/→ Pages</span>
            <span>·</span>
            <span>P Pen</span>
            <span>·</span>
            <span>H Highlight</span>
            <span>·</span>
            <span>L Laser</span>
            <span>·</span>
            <span>G Spotlight</span>
            <span>·</span>
            <span>B New Board</span>
            <span>·</span>
            <span>Esc Exit</span>
          </div>
        </div>

        {/* Right Vertical Smart Board Tool Dock */}
        <aside
          aria-label="Presentation tools dock"
          className="w-[74px] sm:w-[82px] bg-[#151B26] border-l border-[#263042] flex flex-col items-center py-2.5 px-1.5 gap-2 overflow-y-auto shrink-0 relative"
        >
          {/* Main Interactive Tools */}
          <div className="w-full space-y-1">
            {toolItems.map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'shape') {
                      setTool('shape');
                      setShowShapeMenu((s) => !s);
                    } else {
                      setShowShapeMenu(false);
                      setTool(item.id);
                    }
                  }}
                  title={`${item.label} (${item.shortcut})`}
                  className={`w-full py-1.5 px-1 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-cobalt border-[#4B74F2] text-white'
                      : 'bg-transparent border-transparent text-[#CBD5E1] hover:bg-[#1E2736] hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span className="text-[10px] font-medium leading-tight text-center">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Shape Sub-picker */}
          {showShapeMenu && tool === 'shape' && (
            <div className="w-full p-1 rounded-xl bg-[#1D2534] border border-[#33415C] grid grid-cols-2 gap-1">
              {(
                [
                  { id: 'line', label: 'Line', icon: Minus },
                  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
                  { id: 'rect', label: 'Rect', icon: Square },
                  { id: 'circle', label: 'Circle', icon: Circle },
                ] as const
              ).map((sh) => {
                const Icon = sh.icon;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    aria-label={sh.label}
                    onClick={() => {
                      setShapeKind(sh.id);
                      setShowShapeMenu(false);
                    }}
                    className={`p-1.5 rounded-lg flex items-center justify-center cursor-pointer ${
                      shapeKind === sh.id
                        ? 'bg-cobalt text-white'
                        : 'text-[#CBD5E1] hover:bg-[#2A354B]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}

          <div className="w-10 border-t border-[#263042]" />

          {/* Colour Palette */}
          <div className="grid grid-cols-2 gap-1.5 py-0.5" aria-label="Colors">
            {BOARD_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={c.label}
                title={c.label}
                onClick={() => setColor(c.hex)}
                style={{ backgroundColor: c.hex }}
                className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                  color === c.hex
                    ? 'border-white scale-110 ring-2 ring-cobalt'
                    : 'border-white/25 hover:scale-105'
                }`}
              />
            ))}
          </div>

          {/* Thickness Dots */}
          <div className="grid grid-cols-2 gap-1 w-full px-1" aria-label="Line thickness">
            {THICKNESS_PRESETS.map((preset) => {
              const active = Math.abs(widthNorm - preset.widthNorm) < 0.0008;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={`${preset.label} thickness`}
                  aria-label={`${preset.label} thickness`}
                  onClick={() => setWidthNorm(preset.widthNorm)}
                  className={`h-7 rounded-lg border flex items-center justify-center cursor-pointer ${
                    active
                      ? 'bg-[#25324D] border-[#5E82F5]'
                      : 'bg-[#1A2230] border-[#293447] hover:border-[#3E4E6B]'
                  }`}
                >
                  <span
                    style={{ width: Math.min(12, preset.pxPreview), height: Math.min(12, preset.pxPreview) }}
                    className="rounded-full bg-white block"
                  />
                </button>
              );
            })}
          </div>

          <div className="w-10 border-t border-[#263042]" />

          {/* Blank Whiteboard Page */}
          <button
            type="button"
            onClick={handleInsertWhiteboard}
            title="Insert blank whiteboard page (B)"
            className="w-full py-1.5 px-1 rounded-xl bg-[#1D2738] border border-[#31415E] hover:bg-[#27354D] text-[#E2E8F0] flex flex-col items-center gap-0.5 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
            <span className="text-[10px] font-medium leading-tight text-center">Whiteboard</span>
          </button>

          {/* Undo / Redo / Clear Page */}
          <div className="grid grid-cols-2 gap-1 w-full px-0.5">
            <button
              type="button"
              disabled={!canUndo(currentKey)}
              onClick={() => undoPage(currentKey)}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="h-8 rounded-lg bg-[#1A2230] border border-[#293447] hover:bg-[#253045] disabled:opacity-35 flex items-center justify-center cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!canRedo(currentKey)}
              onClick={() => redoPage(currentKey)}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="h-8 rounded-lg bg-[#1A2230] border border-[#293447] hover:bg-[#253045] disabled:opacity-35 flex items-center justify-center cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            disabled={currentAnnotations.length === 0}
            onClick={() => {
              clearPage(currentKey);
              showToast('Cleared annotations on this slide.');
            }}
            title="Clear current page annotations"
            className="w-full py-1.5 px-1 rounded-xl bg-[#2A191E] border border-[#5B2930] hover:bg-[#3B2128] disabled:opacity-35 text-[#FCA5A5] flex flex-col items-center gap-0.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="text-[10px] font-medium leading-tight">Clear</span>
          </button>

          <div className="w-10 border-t border-[#263042]" />

          {/* Zoom Controls */}
          <div className="w-full space-y-1 px-0.5">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                title="Zoom Out (-)"
                aria-label="Zoom out"
                className="h-8 rounded-lg bg-[#1A2230] border border-[#293447] hover:bg-[#253045] flex items-center justify-center cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                title="Zoom In (+)"
                aria-label="Zoom in"
                className="h-8 rounded-lg bg-[#1A2230] border border-[#293447] hover:bg-[#253045] flex items-center justify-center cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setZoomScale(1)}
              title="Reset zoom to Fit (0)"
              className="w-full py-1 rounded-md bg-[#1A2230] border border-[#293447] font-mono text-[10px] text-[#CBD5E1] hover:text-white cursor-pointer tabular-nums"
            >
              {Math.round(zoomScale * 100)}%
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
});

export default TeacherPresentationModal;
