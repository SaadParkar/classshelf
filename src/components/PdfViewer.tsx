import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import {
  BOARD_COLORS,
  exportAnnotatedDeckAsPdf,
  THICKNESS_PRESETS,
  type BoardTool,
  type DeckExportSlide,
} from '@/src/lib/annotations';
import { useDeckAnnotations } from '@/src/hooks/useDeckAnnotations';
import { TeacherAnnotationToolbar } from '@/src/components/TeacherAnnotationToolbar';
import { AnnotationOverlay } from '@/src/components/AnnotationOverlay';
import { useToast } from '@/src/components/ToastProvider';

// Configure PDF.js worker for Vite bundling
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface PdfViewerProps {
  url: string;
  title: string;
  fileId?: string;
  isTeacher?: boolean;
  annotationSyncKey?: number;
  onOpenPresentation?: (page: number) => void;
}

const PdfViewer = React.memo(function PdfViewer({
  url,
  title,
  fileId = '',
  isTeacher = false,
  annotationSyncKey = 0,
  onOpenPresentation,
}: PdfViewerProps) {
  const { showToast } = useToast();
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoomMode, setZoomMode] = useState<'fit' | '100' | '135'>('fit');
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [renderError, setRenderError] = useState(false);
  const [pageSize, setPageSize] = useState<{ width: number; height: number }>({
    width: 680,
    height: 880,
  });

  // Teacher Reader-Mode Ink State
  const inkEnabled = Boolean(isTeacher && fileId);
  const {
    deck,
    addAnnotation,
    eraseAnnotations,
    clearPage,
    undoPage,
    redoPage,
    reloadFromStorage,
    canUndo,
    canRedo,
  } = useDeckAnnotations(fileId, inkEnabled);
  const [tool, setTool] = useState<BoardTool>('view');
  const [color, setColor] = useState<string>(BOARD_COLORS[0].hex);
  const [widthNorm, setWidthNorm] = useState<number>(THICKNESS_PRESETS[1].widthNorm);
  const [exporting, setExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const nearbyCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());

  useEffect(() => {
    if (inkEnabled) {
      reloadFromStorage();
    }
  }, [inkEnabled, annotationSyncKey, reloadFromStorage]);

  useEffect(() => {
    setPageInput(String(pageNumber));
  }, [pageNumber]);

  useEffect(() => {
    let cancelled = false;
    setLoadingDoc(true);
    setRenderError(false);
    setPageNumber(1);
    nearbyCacheRef.current.clear();

    const loadingTask = pdfjsLib.getDocument({ url });
    loadingTask.promise
      .then((doc) => {
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setLoadingDoc(false);
      })
      .catch(() => {
        if (!cancelled) {
          setRenderError(true);
          setLoadingDoc(false);
        }
      });

    return () => {
      cancelled = true;
      nearbyCacheRef.current.clear();
      void loadingTask.destroy();
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup();
        pdfDocRef.current = null;
      }
    };
  }, [url]);

  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || loadingDoc || renderError) return;

    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    async function renderPage() {
      if (!doc || !canvas) return;
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const containerWidth = containerRef.current
          ? Math.max(280, containerRef.current.clientWidth - 48)
          : 720;

        const scale =
          zoomMode === 'fit'
            ? containerWidth / baseViewport.width
            : zoomMode === '135'
            ? 1.55
            : 1.2;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssWidth = Math.max(240, Math.floor(baseViewport.width * scale));
        const cssHeight = Math.max(180, Math.floor(baseViewport.height * scale));
        const cacheKey = `${pageNumber}@${cssWidth}x${dpr}`;

        setPageSize({ width: cssWidth, height: cssHeight });

        canvas.width = Math.floor(cssWidth * dpr);
        canvas.height = Math.floor(cssHeight * dpr);
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        const cached = nearbyCacheRef.current.get(cacheKey);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        if (cached) {
          ctx.drawImage(cached, 0, 0, canvas.width, canvas.height);
        } else {
          const viewport = page.getViewport({ scale: scale * dpr });
          renderTask = page.render({ canvasContext: ctx, viewport, canvas });
          await renderTask.promise;
          if (!cancelled) {
            const copy = document.createElement('canvas');
            copy.width = canvas.width;
            copy.height = canvas.height;
            copy.getContext('2d')?.drawImage(canvas, 0, 0);
            nearbyCacheRef.current.set(cacheKey, copy);
            if (nearbyCacheRef.current.size > 5) {
              const firstKey = nearbyCacheRef.current.keys().next().value;
              if (firstKey) nearbyCacheRef.current.delete(firstKey);
            }
          }
        }

        // Pre-render ONLY adjacent pages (page - 1, page + 1) in background
        const adjacent = [pageNumber + 1, pageNumber - 1].filter(
          (n) => n >= 1 && n <= doc.numPages
        );
        for (const n of adjacent) {
          if (cancelled) return;
          const adjPage = await doc.getPage(n);
          if (cancelled) return;
          const adjBase = adjPage.getViewport({ scale: 1 });
          const adjScale =
            zoomMode === 'fit'
              ? containerWidth / adjBase.width
              : zoomMode === '135'
              ? 1.55
              : 1.2;
          const adjW = Math.max(240, Math.floor(adjBase.width * adjScale));
          const adjH = Math.max(180, Math.floor(adjBase.height * adjScale));
          const adjKey = `${n}@${adjW}x${dpr}`;
          if (!nearbyCacheRef.current.has(adjKey)) {
            const off = document.createElement('canvas');
            off.width = Math.floor(adjW * dpr);
            off.height = Math.floor(adjH * dpr);
            const offCtx = off.getContext('2d');
            if (offCtx) {
              const adjVp = adjPage.getViewport({ scale: adjScale * dpr });
              await adjPage.render({ canvasContext: offCtx, viewport: adjVp, canvas: off }).promise;
              if (!cancelled) {
                nearbyCacheRef.current.set(adjKey, off);
                if (nearbyCacheRef.current.size > 5) {
                  const firstKey = nearbyCacheRef.current.keys().next().value;
                  if (firstKey) nearbyCacheRef.current.delete(firstKey);
                }
              }
            }
          }
        }
      } catch {
        // Ignore cancellation errors when switching pages quickly
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pageNumber, zoomMode, loadingDoc, renderError]);

  const handlePageJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(pageInput, 10);
    if (!Number.isNaN(parsed) && numPages > 0) {
      const clamped = Math.min(numPages, Math.max(1, parsed));
      setPageNumber(clamped);
    } else {
      setPageInput(String(pageNumber));
    }
  };

  const pageKey = `pdf:${pageNumber}`;
  const currentAnnotations = inkEnabled ? deck.pages[pageKey] || [] : [];

  const handleDownloadAnnotated = useCallback(async () => {
    if (!inkEnabled || numPages <= 0) return;
    setExporting(true);
    try {
      const slides: DeckExportSlide[] = [];
      const pushWhiteboardsAfter = (origIdx: number) => {
        for (const wb of deck.whiteboards) {
          if (wb.afterSlideIndex === origIdx) {
            slides.push({ type: 'whiteboard', whiteboard: wb, key: `wb:${wb.id}` });
          }
        }
      };
      pushWhiteboardsAfter(-1);
      for (let i = 0; i < numPages; i += 1) {
        slides.push({
          type: 'pdf-page',
          pdfPageNumber: i + 1,
          key: `pdf:${i + 1}`,
        });
        pushWhiteboardsAfter(i);
      }

      await exportAnnotatedDeckAsPdf({
        sourceKind: 'pdf',
        sourceUrl: url,
        slides,
        pagesMap: deck.pages,
        title,
      });
      showToast('Downloaded annotated copy.');
    } catch {
      showToast('Could not export annotated copy right now.', 'error');
    } finally {
      setExporting(false);
    }
  }, [inkEnabled, numPages, deck.whiteboards, deck.pages, url, title, showToast]);

  if (renderError) {
    return (
      <div className="space-y-4">
        <div className="px-5 py-3.5 border-b border-[#DFD5C0] bg-[#F6F0E0] flex items-center justify-between gap-4">
          <span className="font-mono text-xs text-navy-ink">PDF Document</span>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-9 px-3 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#FAF5E7] text-xs font-semibold text-navy-ink inline-flex items-center gap-1.5"
          >
            <span>Open in new tab</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
        <iframe
          src={url}
          title={title}
          className="w-full h-[680px] border-0 bg-[#FFFDF8]"
        />
      </div>
    );
  }

  return (
    <div>
      {/* Navigation & Zoom Toolbar */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#DFD5C0] bg-[#F6F0E0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageNumber <= 1 || loadingDoc}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
            className="min-h-9 px-2.5 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white disabled:opacity-40 text-navy-ink inline-flex items-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          {loadingDoc ? (
            <span className="font-mono text-xs font-medium text-navy-ink px-2">
              Loading PDF...
            </span>
          ) : (
            <form onSubmit={handlePageJump} className="inline-flex items-center gap-1.5">
              <label htmlFor="pdf-page-jump" className="sr-only">
                Jump to page
              </label>
              <input
                id="pdf-page-jump"
                type="text"
                inputMode="numeric"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={handlePageJump}
                className="cs-input w-12 h-8 px-1.5 rounded-lg text-center font-mono text-xs font-semibold tabular-nums"
              />
              <span className="font-mono text-xs font-medium text-[#5A5243] tabular-nums">
                of {numPages}
              </span>
            </form>
          )}

          <button
            type="button"
            disabled={pageNumber >= numPages || loadingDoc}
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            aria-label="Next page"
            className="min-h-9 px-2.5 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white disabled:opacity-40 text-navy-ink inline-flex items-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'fit', label: 'Fit Width' },
              { id: '100', label: '100%' },
              { id: '135', label: '135%' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setZoomMode(opt.id)}
              className={`min-h-9 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                zoomMode === opt.id
                  ? 'bg-cobalt text-white border-cobalt'
                  : 'border-[#D8CEB8] bg-[#FFFDF8] text-navy-ink hover:bg-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Teacher Reader-Mode Ink Toolbar */}
      {inkEnabled && !loadingDoc && (
        <TeacherAnnotationToolbar
          tool={tool}
          onChangeTool={setTool}
          color={color}
          onChangeColor={setColor}
          widthNorm={widthNorm}
          onChangeWidthNorm={setWidthNorm}
          canUndo={canUndo(pageKey)}
          canRedo={canRedo(pageKey)}
          hasAnnotations={currentAnnotations.length > 0}
          exporting={exporting}
          onUndo={() => undoPage(pageKey)}
          onRedo={() => redoPage(pageKey)}
          onClearPage={() => {
            clearPage(pageKey);
            showToast('Cleared annotations on this page.');
          }}
          onDownloadAnnotated={() => void handleDownloadAnnotated()}
          onOpenPresentation={() => onOpenPresentation?.(pageNumber)}
        />
      )}

      {/* Paper Page Stage */}
      <div
        ref={containerRef}
        className="p-4 sm:p-8 bg-[#EFE7D5] overflow-x-auto flex justify-center min-h-[540px]"
      >
        {loadingDoc ? (
          <div className="w-full max-w-2xl h-[560px] rounded-lg bg-[#FFFDF8] border border-[#D8CEB8]" />
        ) : (
          <div
            style={{ width: pageSize.width, height: pageSize.height }}
            className="relative shrink-0 bg-white border border-[#D8CEB8] rounded-lg shadow-sm overflow-hidden"
          >
            <canvas ref={canvasRef} className="block" />
            {inkEnabled && (
              <AnnotationOverlay
                width={pageSize.width}
                height={pageSize.height}
                items={currentAnnotations}
                tool={tool}
                color={color}
                widthNorm={widthNorm}
                shapeKind="arrow"
                onAddAnnotation={(item) => addAnnotation(pageKey, item)}
                onEraseAnnotations={(ids) => eraseAnnotations(pageKey, ids)}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export default PdfViewer;
