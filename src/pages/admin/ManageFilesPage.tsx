import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, Plus, RefreshCw, Search } from 'lucide-react';
import type { AppRoute } from '@/src/components/Navbar';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import {
  buildStoragePath,
  deleteStoragePaths,
  supabase,
  uploadFileToNotesBucket,
} from '@/src/lib/supabase';
import {
  formatShortDate,
  getFileKind,
  toFriendlyError,
  UPLOAD_ACCEPT_ATTR,
  validateUploadFile,
} from '@/src/lib/theme';
import type { FileRow } from '@/src/types/database';
import {
  AnimatedModal,
  AnimatedSegmentedTabs,
  PageTransition,
  SkeletonRow,
} from '@/src/components/MotionPrimitives';
import { CustomSelect } from '@/src/components/CustomSelect';
import { FileTypeIcon } from '@/src/components/FileTypeIcon';
import { useToast } from '@/src/components/ToastProvider';

export function ManageFilesPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { classes, subjects, units, files, loading, error, reload } = useLibraryData(true);
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'published' | 'draft' | 'hidden' | 'pinned'
  >('all');

  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FileRow | null>(null);

  const [editTarget, setEditTarget] = useState<FileRow | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editUnitId, setEditUnitId] = useState('');
  const [editStatus, setEditStatus] = useState<'published' | 'draft'>('published');
  const [savingEdit, setSavingEdit] = useState(false);

  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<FileRow | null>(null);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((f) => {
      const unit = unitMap.get(f.unit_id);
      const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
      const cls = subject ? classMap.get(subject.class_id) : undefined;

      if (classFilter !== 'all' && cls?.id !== classFilter) return false;
      if (statusFilter === 'published' && (f.status !== 'published' || f.hidden)) return false;
      if (statusFilter === 'draft' && f.status !== 'draft') return false;
      if (statusFilter === 'hidden' && !f.hidden) return false;
      if (statusFilter === 'pinned' && !f.pinned) return false;

      if (!q) return true;
      return `${f.title} ${subject?.name || ''} ${unit?.title || ''} ${cls?.name || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [files, searchQuery, classFilter, statusFilter, unitMap, subjectMap, classMap]);

  const unitOptions = useMemo(
    () =>
      units.map((u) => {
        const sub = subjectMap.get(u.subject_id);
        const cls = sub ? classMap.get(sub.class_id) : undefined;
        return {
          value: u.id,
          label: u.title,
          hint: [cls?.name, sub?.name].filter(Boolean).join(' · ') || undefined,
        };
      }),
    [units, subjectMap, classMap]
  );

  const openEditModal = (file: FileRow) => {
    setEditTarget(file);
    setEditTitle(file.title);
    setEditNote(file.note || '');
    setEditUnitId(file.unit_id);
    setEditStatus(file.status === 'draft' ? 'draft' : 'published');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !editTitle.trim()) return;
    setSavingEdit(true);
    setActionError(null);
    try {
      const { error: err } = await supabase
        .from('files')
        .update({
          title: editTitle.trim(),
          note: editNote.trim() || null,
          unit_id: editUnitId,
          status: editStatus,
        })
        .eq('id', editTarget.id);
      if (err) throw new Error('Could not update file details.');
      setEditTarget(null);
      showToast('File details saved.');
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not update file details.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleField = async (
    file: FileRow,
    patch: Partial<Pick<FileRow, 'hidden' | 'pinned' | 'status'>>,
    toastMessage: string
  ) => {
    setBusyId(file.id);
    setActionError(null);
    try {
      const { error: err } = await supabase.from('files').update(patch).eq('id', file.id);
      if (err) throw new Error('Could not update file status.');
      showToast(toastMessage);
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not update file status.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setActionError(null);
    try {
      await deleteStoragePaths([deleteTarget.path]);
      const { error: err } = await supabase.from('files').delete().eq('id', deleteTarget.id);
      if (err) throw new Error('Could not delete file.');
      const removedTitle = deleteTarget.title;
      setDeleteTarget(null);
      showToast(`Deleted "${removedTitle}"`);
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not delete file.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const newFile = e.target.files?.[0];
    const target = replaceTarget;
    e.target.value = '';
    setReplaceTarget(null);
    if (!newFile || !target) return;

    const check = validateUploadFile(newFile);
    if (!check.valid) {
      setActionError(check.error);
      return;
    }

    setBusyId(target.id);
    setActionError(null);
    try {
      const unit = unitMap.get(target.unit_id);
      const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
      const classId = subject?.class_id || 'misc';
      const subjectId = unit?.subject_id || 'misc';

      const newPath = buildStoragePath(classId, subjectId, target.unit_id, newFile.name);
      await uploadFileToNotesBucket(newPath, newFile, undefined, check.mimeType);

      const { error: updateErr } = await supabase
        .from('files')
        .update({
          path: newPath,
          mime_type: check.mimeType,
          size_bytes: newFile.size,
        })
        .eq('id', target.id);

      if (updateErr) throw new Error('Could not save replacement file.');

      if (target.path && target.path !== newPath) {
        await deleteStoragePaths([target.path]);
      }

      showToast(`Replaced "${target.title}"`);
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not replace file.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="font-inter max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-11 space-y-6">
      <PageTransition className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#6B5F4B] tracking-wide mb-1">
              Faculty Desk · Paper Index
            </p>
            <h1 className="font-fraunces text-[30px] sm:text-[36px] leading-tight font-semibold text-navy-ink">
              Manage Files
            </h1>
            <p className="text-base text-[#5A5243] mt-1">
              Edit details, replace a file, hide drafts, pin important notes, or delete files.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ page: 'admin-upload' })}
            className="min-h-11 px-4 rounded-xl bg-cobalt hover:bg-light-on-primary-container active:scale-[0.98] text-white text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap transition-[background-color,transform] duration-150 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Upload File</span>
          </button>
        </div>

        {/* Hidden input for Replace File */}
        <input
          ref={replaceInputRef}
          type="file"
          accept={UPLOAD_ACCEPT_ATTR}
          onChange={(e) => void handleReplaceFile(e)}
          className="sr-only"
        />

        {/* Paper Index Filter Bar */}
        <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs relative z-20">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-[#7D725D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title, unit, or subject..."
                aria-label="Filter files"
                className="cs-input w-full h-10 pl-10 pr-3.5 rounded-xl text-sm font-medium"
              />
            </div>

            <CustomSelect
              ariaLabel="Filter by class"
              size="sm"
              className="w-full sm:w-52"
              value={classFilter}
              onChange={setClassFilter}
              options={[
                { value: 'all', label: 'All Classes' },
                ...classes.map((cls) => ({ value: cls.id, label: cls.name })),
              ]}
            />
          </div>

          <AnimatedSegmentedTabs
            ariaLabel="Filter files by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { key: 'all', label: 'All' },
              { key: 'published', label: 'Published' },
              { key: 'draft', label: 'Drafts' },
              { key: 'hidden', label: 'Hidden' },
              { key: 'pinned', label: 'Pinned' },
            ]}
          />
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-xl bg-light-error-container border border-light-error/30 p-4 flex items-center gap-2.5 text-sm text-light-on-error-container"
          >
            <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Delete Confirmation Slip */}
        {deleteTarget && (
          <div
            role="alertdialog"
            aria-label="Confirm file deletion"
            className="cs-page-turn bg-[#FFEBE6] border border-[#E7A295] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <p className="font-fraunces font-semibold text-base text-[#8F2211]">
                Delete &ldquo;{deleteTarget.title}&rdquo;?
              </p>
              <p className="text-sm text-[#8F2211]">
                This removes the file from Storage and students will no longer be able to view or download it.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={() => setDeleteTarget(null)}
                className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] text-navy-ink text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={() => void handleConfirmDelete()}
                className="min-h-10 px-4 rounded-xl bg-light-error text-white text-sm font-semibold cursor-pointer"
              >
                {busyId === deleteTarget.id ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <SkeletonRow count={4} />
        ) : error ? (
          <div className="bg-light-error-container border border-light-error/30 rounded-2xl p-8 text-center space-y-3">
            <p className="font-fraunces text-lg font-semibold text-light-on-error-container">{error}</p>
            <button
              type="button"
              onClick={() => void reload()}
              className="min-h-10 px-4 rounded-xl bg-light-error text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-10 text-center text-[#5A5243] shadow-xs">
            No matching files found in the index.
          </div>
        ) : (
          <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl overflow-x-auto shadow-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D8CEB8] bg-[#F5EFE0] text-xs font-semibold text-[#5A5243]">
                  <th className="py-3.5 px-5">File Sheet</th>
                  <th className="py-3.5 px-5">Sem · Subject · Unit</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-[#DFD5C0] text-sm">
                {filteredFiles.map((file) => {
                  const unit = unitMap.get(file.unit_id);
                  const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
                  const cls = subject ? classMap.get(subject.class_id) : undefined;
                  const kind = getFileKind(file.mime_type, file.path);
                  const isBusy = busyId === file.id;

                  return (
                    <tr key={file.id} className="hover:bg-[#FAF5E7] transition-colors">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <FileTypeIcon kind={kind} size="md" />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => navigate({ page: 'file', fileId: file.id })}
                              className="font-fraunces font-semibold text-base text-navy-ink hover:text-cobalt text-left transition-colors cursor-pointer"
                            >
                              {file.title}
                            </button>
                            <p className="text-xs text-[#6B5F4B] tabular-nums">
                              {formatShortDate(file.created_at)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-5">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          {cls?.name && (
                            <span className="font-semibold text-cobalt bg-[#EBF0FD] px-2 py-0.5 rounded whitespace-nowrap">
                              {cls.name}
                            </span>
                          )}
                          {unit?.title && (
                            <span className="font-semibold text-navy-ink bg-[#FDE68A]/75 px-2 py-0.5 rounded whitespace-nowrap">
                              {unit.title}
                            </span>
                          )}
                          {subject?.name && (
                            <span className="font-medium text-[#5A5243] whitespace-nowrap">
                              {subject.name}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <span
                            className={`px-2.5 py-1 rounded-md ${
                              file.hidden
                                ? 'bg-[#EFE7D6] text-[#5A5243]'
                                : file.status === 'published'
                                ? 'bg-light-secondary-container text-light-on-secondary-container'
                                : 'bg-[#FEF6CB] text-[#7A5B14]'
                            }`}
                          >
                            {file.hidden
                              ? 'Hidden'
                              : file.status === 'published'
                              ? 'Published'
                              : 'Draft'}
                          </span>
                          {file.pinned && (
                            <span className="text-cobalt font-semibold">· Pinned</span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-5">
                        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditModal(file)}
                            className="min-h-9 px-3 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F5EFE0] text-xs font-semibold text-navy-ink cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setReplaceTarget(file);
                              replaceInputRef.current?.click();
                            }}
                            className="min-h-9 px-3 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F5EFE0] text-xs font-semibold text-navy-ink cursor-pointer"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleToggleField(
                                file,
                                {
                                  status: file.status === 'published' ? 'draft' : 'published',
                                },
                                file.status === 'published'
                                  ? `"${file.title}" moved to Draft`
                                  : `"${file.title}" published`
                              )
                            }
                            className="min-h-9 px-3 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F5EFE0] text-xs font-semibold text-navy-ink cursor-pointer"
                          >
                            {file.status === 'published' ? 'To Draft' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleToggleField(
                                file,
                                { hidden: !file.hidden },
                                file.hidden ? `"${file.title}" visible` : `"${file.title}" hidden`
                              )
                            }
                            className="min-h-9 px-3 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F5EFE0] text-xs font-semibold text-navy-ink cursor-pointer"
                          >
                            {file.hidden ? 'Unhide' : 'Hide'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleToggleField(
                                file,
                                { pinned: !file.pinned },
                                file.pinned ? `"${file.title}" unpinned` : `"${file.title}" pinned`
                              )
                            }
                            className={`min-h-9 px-3 rounded-lg border bg-white hover:bg-[#F5EFE0] text-xs font-semibold cursor-pointer ${
                              file.pinned ? 'text-cobalt border-cobalt/45' : 'text-navy-ink border-[#D8CEB8]'
                            }`}
                          >
                            {file.pinned ? 'Unpin' : 'Pin'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(file)}
                            className="min-h-9 px-3 rounded-lg border border-light-error/30 bg-light-error-container text-xs font-semibold text-light-on-error-container cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </PageTransition>

      {/* Edit File Modal */}
      <AnimatedModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit study file"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <h2 className="font-fraunces text-xl font-semibold text-navy-ink">Edit File Details</h2>

          <div>
            <label htmlFor="edit-file-title" className="block text-sm font-semibold text-navy-ink mb-1.5">
              Title
            </label>
            <input
              id="edit-file-title"
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              required
              className="cs-input w-full h-11 px-3.5 rounded-xl text-sm font-medium"
            />
          </div>

          <div className="relative z-20">
            <label htmlFor="edit-file-unit" className="block text-sm font-semibold text-navy-ink mb-1.5">
              Unit
            </label>
            <CustomSelect
              id="edit-file-unit"
              ariaLabel="Select unit"
              value={editUnitId}
              onChange={setEditUnitId}
              options={unitOptions}
            />
          </div>

          <div className="relative z-10">
            <label htmlFor="edit-file-status" className="block text-sm font-semibold text-navy-ink mb-1.5">
              Status
            </label>
            <CustomSelect
              id="edit-file-status"
              ariaLabel="Select file status"
              value={editStatus}
              onChange={(val) => setEditStatus(val as 'published' | 'draft')}
              options={[
                { value: 'published', label: 'Published', hint: 'Visible to enrolled students' },
                { value: 'draft', label: 'Draft', hint: 'Only visible to teacher' },
              ]}
            />
          </div>

          <div>
            <label htmlFor="edit-file-note" className="block text-sm font-semibold text-navy-ink mb-1.5">
              Teacher&apos;s note
            </label>
            <textarea
              id="edit-file-note"
              rows={3}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="cs-textarea w-full p-3.5 rounded-xl text-sm leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-dashed border-[#DFD5C0]">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-white text-sm font-semibold text-navy-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="min-h-10 px-5 rounded-xl bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </AnimatedModal>
    </main>
  );
}
