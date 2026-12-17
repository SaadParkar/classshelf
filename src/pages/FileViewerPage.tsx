import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  Presentation,
  RefreshCw,
} from 'lucide-react';
import type { AppRoute } from '@/src/components/Navbar';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import { createSignedNoteUrl, triggerSignedDownload } from '@/src/lib/supabase';
import { recordRecentlyViewedFile } from '@/src/lib/recentHistory';
import { getReviewedFileIds, toggleFileReviewed } from '@/src/lib/studyProgress';
import {
  formatBytes,
  formatShortDate,
  getFileKind,
  isImageKind,
  isPresentationSupported,
  toFriendlyError,
} from '@/src/lib/theme';
import {
  BOARD_COLORS,
  exportAnnotatedDeckAsPdf,
  exportAnnotatedImage,
  THICKNESS_PRESETS,
  type BoardTool,
  type DeckExportSlide,
} from '@/src/lib/annotations';
import { useDeckAnnotations } from '@/src/hooks/useDeckAnnotations';
import { PageTransition, SkeletonRow } from '@/src/components/MotionPrimitives';
import { useAuth } from '@/src/contexts/AuthContext';
import { FileTypeIcon } from '@/src/components/FileTypeIcon';
import { TeacherAnnotationToolbar } from '@/src/components/TeacherAnnotationToolbar';
import { AnnotationOverlay } from '@/src/components/AnnotationOverlay';
import { useToast } from '@/src/components/ToastProvider';

const LazyPdfViewer = React.lazy(() => import('@/src/components/PdfViewer'));
const LazyCsvViewer = React.lazy(() => import('@/src/components/CsvViewer'));
const LazyDocxViewer = React.lazy(() => import('@/src/components/DocxViewer'));
const LazyTeacherPresentationModal = React.lazy(
  () => import('@/src/components/TeacherPresentationModal')
);

export function FileViewerPage({
  fileId,
  navigate,
}: {
  fileId: string;
  navigate: (next: AppRoute) => void;
}) {
  const { user, isAdmin } = useAuth();
  const { showToast } = useToast();
  const { classes, subjects, units, files, loading, error } = useLibraryData(isAdmin);

  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [imgZoom, setImgZoom] = useState<'fit' | '100'>('fit');
  const [focusMode, setFocusMode] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [isReviewed, setIsReviewed] = useState(false);

  useEffect(() => {
    if (user && !isAdmin && fileId) {
      setIsReviewed(getReviewedFileIds(user.id).has(fileId));
    } else {
      setIsReviewed(false);
    }
  }, [user?.id, isAdmin, fileId]);

  // Teacher Smart Board Presentation Mode
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [presentationInitialPage, setPresentationInitialPage] = useState(1);
  const [annotationSyncKey, setAnnotationSyncKey] = useState(0);

  // Inline Teacher Image Reader-Mode Ink
  const [imgTool, setImgTool] = useState<BoardTool>('view');
  const [imgColor, setImgColor] = useState<string>(BOARD_COLORS[0].hex);
  const [imgWidthNorm, setImgWidthNorm] = useState<number>(THICKNESS_PRESETS[1].widthNorm);
  const [imgExporting, setImgExporting] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgBoxSize, setImgBoxSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const file = useMemo(() => files.find((f) => f.id === fileId) || null, [files, fileId]);
  const unit = useMemo(
    () => (file ? units.find((u) => u.id === file.unit_id) || null : null),
    [units, file]
  );
  const subject = useMemo(
    () => (unit ? subjects.find((s) => s.id === unit.subject_id) || null : null),
    [subjects, unit]
  );
  const cls = useMemo(
    () => (subject ? classes.find((c) => c.id === subject.class_id) || null : null),
    [classes, subject]
  );

  const unitFiles = useMemo(() => {
    if (!unit) return [];
    return files
      .filter((f) => f.unit_id === unit.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }, [files, unit]);

  const currentIdx = unitFiles.findIndex((f) => f.id === fileId);
  const prevFile = currentIdx > 0 ? unitFiles[currentIdx - 1] : null;
  const nextFile =
    currentIdx >= 0 && currentIdx < unitFiles.length - 1 ? unitFiles[currentIdx + 1] : null;

  const kind = file ? getFileKind(file.mime_type, file.path) : 'FILE';
  const isImage = isImageKind(kind);
  const canPreviewInBrowser =
    kind === 'PDF' || isImage || kind === 'CSV' || kind === 'DOCX';
  const canPresent = isAdmin && isPresentationSupported(kind);

  const imgInkEnabled = Boolean(isAdmin && isImage && file?.id);
  const {
    deck: imgDeck,
    addAnnotation: addImgAnnotation,
    eraseAnnotations: eraseImgAnnotations,
    clearPage: clearImgPage,
    undoPage: undoImgPage,
    redoPage: redoImgPage,
    reloadFromStorage: reloadImgDeck,
    canUndo: canUndoImg,
    canRedo: canRedoImg,
  } = useDeckAnnotations(file?.id || '', imgInkEnabled);

  useEffect(() => {
    if (imgInkEnabled) {
      reloadImgDeck();
    }
  }, [imgInkEnabled, annotationSyncKey, reloadImgDeck]);

  // Measure rendered image dimensions accurately so ink stays locked across Fit / 100% zoom
  const measureImgBox = useCallback(() => {
    const el = imgRef.current;
    if (!el) return;
    if (el.clientWidth > 0 && el.clientHeight > 0) {
      setImgBoxSize({ width: el.clientWidth, height: el.clientHeight });
    }
  }, []);

  useEffect(() => {
    if (!isImage || !signedUrl) return;
    measureImgBox();
    const el = imgRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureImgBox());
    ro.observe(el);
    return () => ro.disconnect();
  }, [isImage, signedUrl, imgZoom, focusMode, measureImgBox]);

  // Record in local Continue Studying history
  useEffect(() => {
    if (file?.id) {
      recordRecentlyViewedFile(file.id);
    }
  }, [file?.id]);

  const loadSignedUrl = useCallback(async (path: string) => {
    setUrlLoading(true);
    setUrlError(null);
    try {
      const url = await createSignedNoteUrl(path, 300);
      setSignedUrl(url);
    } catch (err) {
      setUrlError(toFriendlyError(err, 'Could not open file preview.'));
    } finally {
      setUrlLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!file) {
      setSignedUrl(null);
      return;
    }
    if (canPreviewInBrowser) {
      void loadSignedUrl(file.path);
    } else {
      setSignedUrl(null);
      setUrlLoading(false);
    }
  }, [file?.id, file?.path, canPreviewInBrowser, loadSignedUrl]);

  const handleDownload = async () => {
    if (!file) return;
    setDownloading(true);
    try {
      await triggerSignedDownload(file.path, file.title, file.mime_type);
    } catch (err) {
      setUrlError(toFriendlyError(err, 'Download failed. Please try again.'));
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenPresentation = useCallback((initialPage = 1) => {
    setPresentationInitialPage(initialPage);
    setPresentationOpen(true);
  }, []);

  const handleClosePresentation = useCallback(() => {
    setPresentationOpen(false);
    setAnnotationSyncKey((k) => k + 1);
  }, []);

  const handleDownloadImgAnnotated = useCallback(async () => {
    if (!signedUrl || !file) return;
    setImgExporting(true);
    try {
      if (imgDeck.whiteboards.length > 0) {
        const slides: DeckExportSlide[] = [];
        for (const wb of imgDeck.whiteboards) {
          if (wb.afterSlideIndex === -1) {
            slides.push({ type: 'whiteboard', whiteboard: wb, key: `wb:${wb.id}` });
          }
        }
        slides.push({ type: 'image-page', key: 'img:1' });
        for (const wb of imgDeck.whiteboards) {
          if (wb.afterSlideIndex >= 0) {
            slides.push({ type: 'whiteboard', whiteboard: wb, key: `wb:${wb.id}` });
          }
        }
        await exportAnnotatedDeckAsPdf({
          sourceKind: 'image',
          sourceUrl: signedUrl,
          slides,
          pagesMap: imgDeck.pages,
          title: file.title,
        });
      } else {
        await exportAnnotatedImage(signedUrl, imgDeck.pages['img:1'] || [], file.title);
      }
      showToast('Downloaded annotated copy.');
    } catch {
      showToast('Could not export annotated copy right now.', 'error');
    } finally {
      setImgExporting(false);
    }
  }, [signedUrl, file, imgDeck.whiteboards, imgDeck.pages, showToast]);

  if (loading) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 pb-24 md:pb-12">
        <SkeletonRow count={4} />
      </main>
    );
  }

  if (error || !file) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-12 pb-24 md:pb-12">
        <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-fraunces text-2xl font-semibold text-navy-ink">
            {error ? 'Could not load file' : 'File not found'}
          </h1>
          <p className="text-base text-[#5A5243]">
            {error || 'This study file is unavailable or was removed.'}
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className="min-h-10 px-5 rounded-lg bg-cobalt text-white text-sm font-semibold cursor-pointer"
          >
            Back to Study Desk
          </button>
        </div>
      </main>
    );
  }

  const imgAnnotations = imgInkEnabled ? imgDeck.pages['img:1'] || [] : [];

  return (
    <div className="font-inter min-h-screen pb-20 md:pb-12">
      {/* Study Sheet Viewer Sub-header */}
      <div className="bg-[#FFFDF8] border-b border-[#DFD5C0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() =>
                subject
                  ? navigate({ page: 'subject', subjectId: subject.id })
                  : navigate({ page: 'home' })
              }
              className="min-h-10 px-3.5 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#F6F1E4] text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Folder</span>
            </button>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {cls?.name && (
                  <span className="font-semibold text-cobalt bg-[#EBF0FD] px-2 py-0.5 rounded">
                    {cls.name}
                  </span>
                )}
                {unit?.title && (
                  <span className="font-semibold text-navy-ink bg-[#FDE68A]/75 px-2 py-0.5 rounded">
                    {unit.title}
                  </span>
                )}
                {subject?.name && (
                  <span className="font-medium text-[#5A5243] truncate">{subject.name}</span>
                )}
              </div>
              <h1 className="font-fraunces text-lg sm:text-[22px] font-semibold text-navy-ink truncate">
                {file.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!isAdmin && user && (
              <button
                type="button"
                onClick={() => {
                  const updated = toggleFileReviewed(user.id, file.id);
                  const nextVal = updated.has(file.id);
                  setIsReviewed(nextVal);
                  showToast(
                    nextVal ? `Marked "${file.title}" as reviewed` : `Unmarked "${file.title}"`
                  );
                }}
                aria-pressed={isReviewed}
                className={`min-h-10 px-3.5 rounded-lg border text-sm font-semibold inline-flex items-center gap-1.5 transition-transform duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                  isReviewed
                    ? 'bg-[#E8F7F2] border-[#0FA68A]/50 text-[#0B7A65]'
                    : 'bg-[#FFFDF8] border-[#D8CEB8] hover:bg-[#F6F1E4] text-navy-ink'
                }`}
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{isReviewed ? 'Reviewed' : 'Mark Reviewed'}</span>
              </button>
            )}

            {canPresent && signedUrl && (
              <button
                type="button"
                onClick={() => handleOpenPresentation(1)}
                className="min-h-10 px-4 rounded-lg bg-navy-ink hover:bg-[#1E293B] text-white text-sm font-semibold inline-flex items-center gap-2 transition-transform duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer shadow-xs"
              >
                <Presentation className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
                <span>Smart Board</span>
              </button>
            )}

            {canPreviewInBrowser && (
              <button
                type="button"
                onClick={() => setFocusMode((prev) => !prev)}
                className="hidden lg:inline-flex min-h-10 px-3.5 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#F6F1E4] text-sm font-semibold text-navy-ink items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                {focusMode ? (
                  <>
                    <Minimize2 className="w-4 h-4" aria-hidden="true" />
                    <span>Show Notes Panel</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-4 h-4" aria-hidden="true" />
                    <span>Reader Mode</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="min-h-10 px-5 rounded-lg bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 transition-transform duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>
                {downloading
                  ? 'Preparing...'
                  : `Download ${kind} (${formatBytes(file.size_bytes)})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <PageTransition>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Document Preview Stage */}
            <section
              aria-label="Document Preview"
              className={`${
                focusMode ? 'lg:col-span-12' : 'lg:col-span-8'
              } bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl overflow-hidden shadow-xs`}
            >
              {!canPreviewInBrowser ? (
                <div className="p-10 sm:p-16 text-center space-y-5 bg-[#FAF5E7]">
                  <div className="flex justify-center">
                    <FileTypeIcon kind={kind} size="lg" />
                  </div>
                  <div className="space-y-2 max-w-md mx-auto">
                    <h2 className="font-fraunces text-2xl font-semibold text-navy-ink">
                      {file.title}
                    </h2>
                    <p className="text-base text-[#5A5243]">
                      {kind === 'PPT' || kind === 'PPTX'
                        ? 'Presentation slides open directly on your device. Download this file to view or present it.'
                        : kind === 'XLS' || kind === 'XLSX'
                        ? 'Excel workbooks open directly on your device. Download this file to inspect all sheets and formulas.'
                        : kind === 'DOC'
                        ? 'Legacy Word documents open directly on your device. Download this file to read or print it.'
                        : 'Download this study file to open it on your device.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={() => void handleDownload()}
                    className="min-h-12 px-6 rounded-xl bg-cobalt hover:bg-light-on-primary-container text-white text-[15px] font-semibold inline-flex items-center gap-2 transition-transform duration-150 active:scale-[0.98] cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {downloading
                        ? 'Preparing download...'
                        : `Download ${kind} (${formatBytes(file.size_bytes)})`}
                    </span>
                  </button>
                </div>
              ) : urlLoading ? (
                <div className="p-8 space-y-4">
                  <div className="h-10 rounded bg-[#EFE7D5]" />
                  <div className="h-[520px] rounded bg-[#F6F1E4]" />
                </div>
              ) : urlError || !signedUrl ? (
                <div className="p-10 text-center space-y-4">
                  <FileText className="w-8 h-8 text-light-error mx-auto" aria-hidden="true" />
                  <p className="font-fraunces text-lg font-semibold text-navy-ink">
                    {urlError || 'Could not load preview.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadSignedUrl(file.path)}
                    className="min-h-10 px-4 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>Retry Preview</span>
                  </button>
                </div>
              ) : kind === 'PDF' ? (
                <Suspense
                  fallback={
                    <div className="p-8">
                      <div className="h-[520px] rounded bg-[#F6F1E4]" />
                    </div>
                  }
                >
                  <LazyPdfViewer
                    url={signedUrl}
                    title={file.title}
                    fileId={file.id}
                    isTeacher={isAdmin}
                    annotationSyncKey={annotationSyncKey}
                    onOpenPresentation={handleOpenPresentation}
                  />
                </Suspense>
              ) : kind === 'CSV' ? (
                <Suspense
                  fallback={
                    <div className="p-8">
                      <div className="h-[460px] rounded bg-[#F6F1E4]" />
                    </div>
                  }
                >
                  <LazyCsvViewer url={signedUrl} title={file.title} />
                </Suspense>
              ) : kind === 'DOCX' ? (
                <Suspense
                  fallback={
                    <div className="p-8">
                      <div className="h-[480px] rounded bg-[#F6F1E4]" />
                    </div>
                  }
                >
                  <LazyDocxViewer
                    url={signedUrl}
                    title={file.title}
                    sizeLabel={formatBytes(file.size_bytes)}
                    downloading={downloading}
                    onDownload={() => void handleDownload()}
                  />
                </Suspense>
              ) : (
                <div>
                  <div className="px-5 py-3 border-b border-dashed border-[#DFD5C0] bg-[#FAF5E7] flex items-center justify-between gap-4">
                    <span className="font-mono text-xs text-navy-ink">
                      {kind} Image Sheet Preview
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setImgZoom('100')}
                        className={`min-h-9 px-3 rounded border text-xs font-semibold cursor-pointer ${
                          imgZoom === '100'
                            ? 'bg-cobalt text-white border-cobalt'
                            : 'border-[#D8CEB8] bg-[#FFFDF8] text-navy-ink'
                        }`}
                      >
                        100%
                      </button>
                      <button
                        type="button"
                        onClick={() => setImgZoom('fit')}
                        className={`min-h-9 px-3 rounded border text-xs font-semibold cursor-pointer ${
                          imgZoom === 'fit'
                            ? 'bg-cobalt text-white border-cobalt'
                            : 'border-[#D8CEB8] bg-[#FFFDF8] text-navy-ink'
                        }`}
                      >
                        Fit Width
                      </button>
                    </div>
                  </div>

                  {imgInkEnabled && (
                    <TeacherAnnotationToolbar
                      tool={imgTool}
                      onChangeTool={setImgTool}
                      color={imgColor}
                      onChangeColor={setImgColor}
                      widthNorm={imgWidthNorm}
                      onChangeWidthNorm={setImgWidthNorm}
                      canUndo={canUndoImg('img:1')}
                      canRedo={canRedoImg('img:1')}
                      hasAnnotations={imgAnnotations.length > 0}
                      exporting={imgExporting}
                      onUndo={() => undoImgPage('img:1')}
                      onRedo={() => redoImgPage('img:1')}
                      onClearPage={() => {
                        clearImgPage('img:1');
                        showToast('Cleared annotations on this image.');
                      }}
                      onDownloadAnnotated={() => void handleDownloadImgAnnotated()}
                      onOpenPresentation={() => handleOpenPresentation(1)}
                    />
                  )}

                  <div className="p-4 sm:p-8 bg-[#F4EEE0] overflow-auto flex justify-center">
                    <div className="relative inline-block rounded-lg border border-[#D8CEB8] bg-white shadow-sm overflow-hidden">
                      <img
                        ref={imgRef}
                        src={signedUrl}
                        alt={file.title}
                        referrerPolicy="no-referrer"
                        onLoad={measureImgBox}
                        draggable={false}
                        className={`block ${
                          imgZoom === 'fit' ? 'max-w-full h-auto' : 'max-w-none'
                        }`}
                      />
                      {imgInkEnabled && imgBoxSize.width > 0 && imgBoxSize.height > 0 && (
                        <AnnotationOverlay
                          width={imgBoxSize.width}
                          height={imgBoxSize.height}
                          items={imgAnnotations}
                          tool={imgTool}
                          color={imgColor}
                          widthNorm={imgWidthNorm}
                          shapeKind="arrow"
                          onAddAnnotation={(item) => addImgAnnotation('img:1', item)}
                          onEraseAnnotations={(ids) => eraseImgAnnotations('img:1', ids)}
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Teacher's Note Sticky Sheet & Unit Index Card */}
            {!focusMode && (
              <aside className="lg:col-span-4 space-y-6">
                <div className="relative bg-[#FEF6CB] border border-[#E6CF73] rounded-sm p-6 pt-7 space-y-3 shadow-xs">
                  <span
                    aria-hidden="true"
                    className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-cobalt border-2 border-[#1E44B8]"
                  />
                  <div>
                    <h2 className="font-fraunces text-lg font-semibold text-navy-ink">
                      Teacher&apos;s Note
                    </h2>
                    <p className="text-xs text-[#6B5F4B] tabular-nums mt-0.5">
                      Uploaded {formatShortDate(file.created_at)} · {formatBytes(file.size_bytes)}
                    </p>
                  </div>

                  <p className="text-sm sm:text-base text-[#3D362A] leading-relaxed whitespace-pre-line">
                    {file.note?.trim()
                      ? file.note
                      : 'No additional note was added for this file.'}
                  </p>

                  <div className="pt-3 border-t border-dashed border-[#DFC460] flex items-center gap-2 text-xs font-semibold text-[#6B5F4B]">
                    <span>{kind}</span>
                    {file.pinned && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#925400]">Pinned by Teacher</span>
                      </>
                    )}
                  </div>
                </div>

                {unitFiles.length > 1 && (
                  <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 space-y-4 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-fraunces text-lg font-semibold text-navy-ink truncate">
                        In {unit?.title || 'this unit'}
                      </h2>
                      <span className="font-mono text-xs text-[#6B5F4B] tabular-nums shrink-0">
                        {currentIdx + 1}/{unitFiles.length}
                      </span>
                    </div>

                    <div className="divide-y divide-dashed divide-[#DFD5C0] border-t border-dashed border-[#DFD5C0]">
                      {unitFiles.map((item) => {
                        const isCurrent = item.id === file.id;
                        const itemKind = getFileKind(item.mime_type, item.path);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => navigate({ page: 'file', fileId: item.id })}
                            className={`w-full py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                              isCurrent
                                ? 'text-cobalt font-semibold'
                                : 'text-navy-ink hover:text-cobalt'
                            }`}
                          >
                            <FileTypeIcon kind={itemKind} size="sm" />
                            <span className="text-sm truncate flex-1">{item.title}</span>
                          </button>
                        );
                      })}
                    </div>

                    {(prevFile || nextFile) && (
                      <div className="grid grid-cols-2 gap-2.5 pt-2">
                        <button
                          type="button"
                          disabled={!prevFile}
                          onClick={() =>
                            prevFile && navigate({ page: 'file', fileId: prevFile.id })
                          }
                          className="min-h-10 px-3 rounded-lg border border-[#D8CEB8] bg-[#FAF5E7] hover:bg-[#F3EBD6] disabled:opacity-40 text-xs font-semibold text-navy-ink transition-colors cursor-pointer"
                        >
                          ← Previous
                        </button>
                        <button
                          type="button"
                          disabled={!nextFile}
                          onClick={() =>
                            nextFile && navigate({ page: 'file', fileId: nextFile.id })
                          }
                          className="min-h-10 px-3 rounded-lg border border-[#D8CEB8] bg-[#FAF5E7] hover:bg-[#F3EBD6] disabled:opacity-40 text-xs font-semibold text-navy-ink transition-colors cursor-pointer"
                        >
                          Next →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </aside>
            )}
          </div>
        </PageTransition>
      </main>

      {/* Teacher Smart Board Presentation Mode (lazy-loaded only when opened) */}
      {canPresent && signedUrl && presentationOpen && (
        <Suspense fallback={null}>
          <LazyTeacherPresentationModal
            open={presentationOpen}
            onClose={handleClosePresentation}
            fileId={file.id}
            title={file.title}
            sourceKind={kind === 'PDF' ? 'pdf' : 'image'}
            sourceUrl={signedUrl}
            initialPdfPage={presentationInitialPage}
          />
        </Suspense>
      )}
    </div>
  );
}
