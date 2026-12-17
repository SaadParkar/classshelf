import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FileUp, FolderOpen, Trash2, UploadCloud } from 'lucide-react';
import type { AppRoute } from '@/src/components/Navbar';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import {
  buildStoragePath,
  supabase,
  uploadFileToNotesBucket,
} from '@/src/lib/supabase';
import {
  formatBytes,
  getFileKind,
  toFriendlyError,
  UPLOAD_ACCEPT_ATTR,
  validateUploadFile,
} from '@/src/lib/theme';
import { consumeQueuedUploadFiles } from '@/src/lib/pendingUploadQueue';
import { PageTransition } from '@/src/components/MotionPrimitives';
import { CustomSelect } from '@/src/components/CustomSelect';
import { FileTypeIcon } from '@/src/components/FileTypeIcon';
import { useToast } from '@/src/components/ToastProvider';

interface QueuedFile {
  id: string;
  file: File;
  mimeType: string;
  title: string;
  progress: number;
  status: 'ready' | 'uploading' | 'done' | 'error';
  error?: string;
}

function defaultTitleFromFilename(name: string): string {
  return name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

export function UploadMaterialPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { classes, subjects, units, loading, reload } = useLibraryData(true);
  const { showToast } = useToast();
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{ count: number; mode: 'published' | 'draft' } | null>(
    null
  );

  const filteredSubjects = useMemo(
    () => subjects.filter((s) => s.class_id === selectedClassId),
    [subjects, selectedClassId]
  );

  const filteredUnits = useMemo(
    () =>
      units
        .filter((u) => u.subject_id === selectedSubjectId)
        .sort((a, b) => a.position - b.position),
    [units, selectedSubjectId]
  );

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  useEffect(() => {
    if (filteredSubjects.length > 0) {
      if (!filteredSubjects.some((s) => s.id === selectedSubjectId)) {
        setSelectedSubjectId(filteredSubjects[0].id);
      }
    } else {
      setSelectedSubjectId('');
    }
  }, [filteredSubjects, selectedSubjectId]);

  useEffect(() => {
    if (filteredUnits.length > 0) {
      if (!filteredUnits.some((u) => u.id === selectedUnitId)) {
        setSelectedUnitId(filteredUnits[0].id);
      }
    } else {
      setSelectedUnitId('');
    }
  }, [filteredUnits, selectedUnitId]);

  const enqueueValidatedFiles = (fileArray: File[]) => {
    const rejected: string[] = [];
    const accepted: QueuedFile[] = [];

    for (const f of fileArray) {
      const check = validateUploadFile(f);
      if (!check.valid) {
        rejected.push(check.error);
        continue;
      }
      accepted.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file: f,
        mimeType: check.mimeType,
        title: defaultTitleFromFilename(f.name),
        progress: 0,
        status: 'ready',
      });
    }

    if (accepted.length > 0) {
      setQueue((prev) => [...prev, ...accepted]);
    }
    if (rejected.length > 0) {
      setGlobalError(rejected[0]);
    }
  };

  useEffect(() => {
    const dropped = consumeQueuedUploadFiles();
    if (dropped.length > 0) {
      enqueueValidatedFiles(dropped);
    }
  }, []);

  const addFilesToQueue = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setGlobalError(null);
    setSuccessInfo(null);
    enqueueValidatedFiles(Array.from(fileList));
  };

  const removeQueueItem = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const updateQueueTitle = (id: string, title: string) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, title } : item)));
  };

  const handleUploadAll = async (publishStatus: 'published' | 'draft') => {
    setGlobalError(null);
    setSuccessInfo(null);

    if (queue.length === 0) {
      setGlobalError('Please select or drop at least one file to upload.');
      return;
    }

    if (!selectedClassId || !selectedSubjectId || !selectedUnitId) {
      setGlobalError('Please choose a class, subject, and unit first.');
      return;
    }

    const pendingItems = queue.filter((q) => q.status !== 'done');
    if (pendingItems.length === 0) {
      setGlobalError('All queued files are already uploaded. Add more files to upload again.');
      return;
    }

    setSubmitting(true);
    let uploadedCount = 0;

    for (const item of pendingItems) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: 'uploading', progress: 5, error: undefined } : q
        )
      );

      try {
        const storagePath = buildStoragePath(
          selectedClassId,
          selectedSubjectId,
          selectedUnitId,
          item.file.name
        );

        await uploadFileToNotesBucket(
          storagePath,
          item.file,
          (pct) => {
            setQueue((prev) =>
              prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q))
            );
          },
          item.mimeType
        );

        const { error: insertError } = await supabase.from('files').insert({
          unit_id: selectedUnitId,
          title: item.title.trim() || defaultTitleFromFilename(item.file.name),
          note: note.trim() || null,
          path: storagePath,
          mime_type: item.mimeType,
          size_bytes: item.file.size,
          status: publishStatus,
          hidden: false,
          pinned: false,
        });

        if (insertError) {
          throw new Error('Could not save uploaded file details.');
        }

        uploadedCount += 1;
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'done', progress: 100 } : q))
        );
      } catch (err) {
        const message = toFriendlyError(err, 'Could not upload this file. Please try again.');
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'error', error: message } : q))
        );
      }
    }

    setSubmitting(false);

    if (uploadedCount > 0) {
      setSuccessInfo({ count: uploadedCount, mode: publishStatus });
      showToast(
        `${uploadedCount} ${uploadedCount === 1 ? 'file' : 'files'} ${
          publishStatus === 'published' ? 'published' : 'saved as draft'
        }.`
      );
      await reload();
    }
  };

  return (
    <main className="font-inter max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-11 space-y-8">
      <PageTransition className="space-y-8">
        <div>
          <p className="text-xs font-semibold text-[#6B5F4B] tracking-wide mb-1">
            Faculty Desk · Notes Tray
          </p>
          <h1 className="font-fraunces text-[30px] sm:text-[36px] leading-tight font-semibold text-navy-ink">
            Upload Study Material
          </h1>
          <p className="text-base text-[#5A5243] mt-1">
            Upload PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, CSV, JPG, or PNG files up to 50 MB each.
          </p>
        </div>

        {/* Manila Folder Upload Workspace */}
        <div className="relative pt-7">
          <div
            aria-hidden="true"
            className="inline-flex items-center gap-2 h-8 px-4 rounded-t-xl bg-[#DEC07E] border border-b-0 border-[#C6A35B] text-xs font-semibold text-[#5C4415] ml-4"
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Study Material Folder</span>
          </div>

          <div className="rounded-b-2xl rounded-tr-2xl bg-[#EFE0B8] border border-[#C9A75F] p-2.5 sm:p-4 shadow-xs">
            <div className="bg-[#FFFDF8] border border-[#DCD0B5] rounded-xl p-5 sm:p-8 space-y-6">
              {/* Drag & Drop Paper Sheet */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  addFilesToQueue(e.dataTransfer.files);
                }}
                className={`border-2 border-dashed rounded-2xl p-8 text-center space-y-3 transition-colors duration-150 ${
                  isDragging
                    ? 'border-cobalt bg-[#EBF0FD]'
                    : 'border-[#C9A75F] bg-[#FAF5E7]'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-cobalt text-white mx-auto flex items-center justify-center shadow-xs">
                  <UploadCloud className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="font-fraunces text-xl font-semibold text-navy-ink">
                  {isDragging
                    ? 'Release files into this folder'
                    : 'Drag and drop study materials here'}
                </p>
                <p className="text-sm text-[#5A5243]">
                  PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, CSV, JPG, PNG · Max 50 MB per file
                </p>
                <label className="inline-flex items-center gap-2 min-h-11 px-5 rounded-xl bg-[#FFFDF8] border border-[#C9A75F] text-[15px] font-semibold text-navy-ink cursor-pointer hover:bg-white transition-colors shadow-2xs">
                  <FileUp className="w-4 h-4 text-cobalt" aria-hidden="true" />
                  <span>Choose Files from Computer</span>
                  <input
                    type="file"
                    multiple
                    accept={UPLOAD_ACCEPT_ATTR}
                    onChange={(e) => {
                      addFilesToQueue(e.target.files);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {/* Queued Files & Real Progress Bars */}
              {queue.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-fraunces text-base font-semibold text-navy-ink tabular-nums">
                      Queued Files ({queue.length})
                    </h2>
                    {!submitting && (
                      <button
                        type="button"
                        onClick={() => setQueue([])}
                        className="text-xs font-semibold text-[#6B5F4B] hover:text-navy-ink cursor-pointer"
                      >
                        Clear queue
                      </button>
                    )}
                  </div>

                  {queue.map((item) => {
                    const kind = getFileKind(item.mimeType, item.file.name);
                    return (
                      <div
                        key={item.id}
                        className="bg-[#FAF5E7] border border-[#DFD5C0] rounded-xl p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
                            <FileTypeIcon kind={kind} size="md" />
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <input
                                type="text"
                                value={item.title}
                                disabled={submitting || item.status === 'done'}
                                onChange={(e) => updateQueueTitle(item.id, e.target.value)}
                                aria-label={`Title for ${item.file.name}`}
                                className="cs-input w-full h-10 px-3.5 rounded-xl text-sm font-semibold"
                              />
                              <p className="text-xs text-[#6B5F4B] truncate tabular-nums">
                                {item.file.name} · {formatBytes(item.file.size)} · {item.mimeType}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                item.status === 'done'
                                  ? 'text-light-secondary'
                                  : item.status === 'error'
                                  ? 'text-light-error'
                                  : 'text-cobalt'
                              }`}
                            >
                              {item.status === 'done'
                                ? 'Uploaded 100%'
                                : item.status === 'error'
                                ? 'Failed'
                                : item.status === 'uploading'
                                ? `${item.progress}%`
                                : 'Ready'}
                            </span>
                            {!submitting && item.status !== 'done' && (
                              <button
                                type="button"
                                onClick={() => removeQueueItem(item.id)}
                                aria-label={`Remove ${item.file.name}`}
                                className="p-2 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] text-[#6B5F4B] hover:text-light-error cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="w-full h-2 rounded-full bg-[#E9E0CB] overflow-hidden">
                          <div
                            style={{
                              transform: `scaleX(${
                                (item.status === 'done'
                                  ? 100
                                  : item.status === 'uploading'
                                  ? item.progress
                                  : 0) / 100
                              })`,
                            }}
                            className={`h-full w-full origin-left rounded-full transition-transform duration-150 ${
                              item.status === 'done'
                                ? 'bg-teal'
                                : item.status === 'error'
                                ? 'bg-light-error'
                                : 'bg-cobalt'
                            }`}
                          />
                        </div>

                        {item.error && (
                          <p className="text-xs text-light-error font-medium">{item.error}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Class, Subject, Unit Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 relative z-20">
                <div>
                  <label htmlFor="up-class" className="block text-sm font-semibold text-navy-ink mb-1.5">
                    Class
                  </label>
                  <CustomSelect
                    id="up-class"
                    ariaLabel="Select class"
                    size="lg"
                    value={selectedClassId}
                    disabled={loading || submitting}
                    onChange={setSelectedClassId}
                    placeholder="No classes available"
                    options={classes.map((cls) => ({ value: cls.id, label: cls.name }))}
                  />
                </div>

                <div>
                  <label htmlFor="up-subject" className="block text-sm font-semibold text-navy-ink mb-1.5">
                    Subject
                  </label>
                  <CustomSelect
                    id="up-subject"
                    ariaLabel="Select subject"
                    size="lg"
                    value={selectedSubjectId}
                    disabled={loading || submitting || filteredSubjects.length === 0}
                    onChange={setSelectedSubjectId}
                    placeholder="No subjects in class"
                    options={filteredSubjects.map((sub) => ({ value: sub.id, label: sub.name }))}
                  />
                </div>

                <div>
                  <label htmlFor="up-unit" className="block text-sm font-semibold text-navy-ink mb-1.5">
                    Unit
                  </label>
                  <CustomSelect
                    id="up-unit"
                    ariaLabel="Select unit"
                    size="lg"
                    value={selectedUnitId}
                    disabled={loading || submitting || filteredUnits.length === 0}
                    onChange={setSelectedUnitId}
                    placeholder="No units in subject"
                    options={filteredUnits.map((unit) => ({ value: unit.id, label: unit.title }))}
                  />
                </div>
              </div>

              {!loading && (filteredSubjects.length === 0 || filteredUnits.length === 0) && (
                <div className="rounded-xl bg-[#FEF6CB] border border-[#E6CF73] p-3.5 text-sm text-[#6B4E12] flex items-center justify-between gap-3">
                  <span>Create a subject and at least one unit before uploading notes.</span>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'admin-subjects' })}
                    className="font-semibold underline shrink-0 cursor-pointer"
                  >
                    Manage Subjects →
                  </button>
                </div>
              )}

              <div>
                <label htmlFor="up-note" className="block text-sm font-semibold text-navy-ink mb-1.5">
                  Teacher&apos;s note (optional, applied to uploaded files)
                </label>
                <textarea
                  id="up-note"
                  rows={3}
                  value={note}
                  disabled={submitting}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Focus on the worked numerical on pages 7–10 for internal exams."
                  className="cs-textarea w-full p-4 rounded-xl text-[15px] leading-relaxed"
                />
              </div>

              {globalError && (
                <div
                  role="alert"
                  className="rounded-xl bg-light-error-container border border-light-error/30 p-4 flex items-center gap-2.5 text-sm text-light-on-error-container"
                >
                  <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{globalError}</span>
                </div>
              )}

              {successInfo && (
                <div
                  role="status"
                  className="cs-page-turn rounded-xl bg-light-secondary-container border border-light-secondary/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-2.5 text-light-on-secondary-container">
                    <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <p className="text-sm font-semibold">
                      {successInfo.count} {successInfo.count === 1 ? 'file' : 'files'}{' '}
                      {successInfo.mode === 'published' ? 'published' : 'saved as draft'}!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'admin-files' })}
                    className="text-sm font-semibold text-light-secondary underline shrink-0 cursor-pointer"
                  >
                    View in Manage Files →
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2 border-t border-dashed border-[#DFD5C0]">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleUploadAll('draft')}
                  className="w-full sm:w-auto min-h-12 px-6 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#F5EFE0] active:scale-[0.98] disabled:opacity-60 text-[15px] font-semibold text-navy-ink transition-[background-color,transform] duration-150 cursor-pointer"
                >
                  {submitting ? 'Uploading...' : 'Save as Draft'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleUploadAll('published')}
                  className="w-full sm:w-auto min-h-12 px-6 rounded-xl bg-cobalt hover:bg-light-on-primary-container active:scale-[0.98] disabled:opacity-60 text-white text-[15px] font-semibold transition-[background-color,transform] duration-150 cursor-pointer shadow-xs"
                >
                  {submitting ? 'Uploading...' : 'Publish Now'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </PageTransition>
    </main>
  );
}
