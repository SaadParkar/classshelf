import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, FolderOpen, Plus, RefreshCw } from 'lucide-react';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import { deleteStoragePaths, supabase } from '@/src/lib/supabase';
import { toFriendlyError } from '@/src/lib/theme';
import type { SubjectRow, UnitRow } from '@/src/types/database';
import {
  AnimatedModal,
  AnimatedSegmentedTabs,
  PageTransition,
  SkeletonRow,
} from '@/src/components/MotionPrimitives';
import { BOOK_SHELF_COLORS } from '@/src/components/StudyDeskUI';
import { CustomSelect } from '@/src/components/CustomSelect';
import { useToast } from '@/src/components/ToastProvider';

export function ManageSubjectsPage() {
  const { classes, subjects, units, files, loading, error, reload } = useLibraryData(true);
  const { showToast } = useToast();

  const [newSubjectClassId, setNewSubjectClassId] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [creatingSubject, setCreatingSubject] = useState(false);
  const [filterClassId, setFilterClassId] = useState('all');

  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add Unit Modal
  const [addUnitSubject, setAddUnitSubject] = useState<SubjectRow | null>(null);
  const [newUnitTitle, setNewUnitTitle] = useState('');

  // Rename Subject / Unit Modal
  const [renameSubject, setRenameSubject] = useState<SubjectRow | null>(null);
  const [renameSubjectValue, setRenameSubjectValue] = useState('');
  const [renameUnit, setRenameUnit] = useState<UnitRow | null>(null);
  const [renameUnitValue, setRenameUnitValue] = useState('');

  // Delete Confirmation Modal (Subject or Unit)
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'subject'; item: SubjectRow }
    | { type: 'unit'; item: UnitRow }
    | null
  >(null);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const visibleSubjects = useMemo(() => {
    if (filterClassId === 'all') return subjects;
    return subjects.filter((s) => s.class_id === filterClassId);
  }, [subjects, filterClassId]);

  const fileCountsByUnit = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of files) {
      map.set(f.unit_id, (map.get(f.unit_id) || 0) + 1);
    }
    return map;
  }, [files]);

  useEffect(() => {
    if (!newSubjectClassId && classes.length > 0) {
      setNewSubjectClassId(classes[0].id);
    }
  }, [classes, newSubjectClassId]);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!newSubjectClassId || !newSubjectName.trim()) {
      setActionError('Select a class and enter a subject name.');
      return;
    }
    setCreatingSubject(true);
    try {
      const createdName = newSubjectName.trim();
      const { error: err } = await supabase.from('subjects').insert({
        class_id: newSubjectClassId,
        name: createdName,
      });
      if (err) throw new Error('Could not add subject.');
      setNewSubjectName('');
      showToast(`Added subject "${createdName}"`);
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not add subject.'));
    } finally {
      setCreatingSubject(false);
    }
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addUnitSubject || !newUnitTitle.trim()) return;
    setBusyId(addUnitSubject.id);
    setActionError(null);
    try {
      const subjectUnits = units.filter((u) => u.subject_id === addUnitSubject.id);
      const nextPos =
        subjectUnits.length > 0
          ? Math.max(...subjectUnits.map((u) => u.position)) + 1
          : 1;
      const unitName = newUnitTitle.trim();
      const { error: err } = await supabase.from('units').insert({
        subject_id: addUnitSubject.id,
        title: unitName,
        position: nextPos,
      });
      if (err) throw new Error('Could not add unit.');
      setAddUnitSubject(null);
      setNewUnitTitle('');
      showToast(`Added unit "${unitName}"`);
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not add unit.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRenameSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameSubject || !renameSubjectValue.trim()) return;
    setBusyId(renameSubject.id);
    try {
      const { error: err } = await supabase
        .from('subjects')
        .update({ name: renameSubjectValue.trim() })
        .eq('id', renameSubject.id);
      if (err) throw new Error('Could not rename subject.');
      setRenameSubject(null);
      showToast('Subject renamed.');
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not rename subject.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRenameUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameUnit || !renameUnitValue.trim()) return;
    setBusyId(renameUnit.id);
    try {
      const { error: err } = await supabase
        .from('units')
        .update({ title: renameUnitValue.trim() })
        .eq('id', renameUnit.id);
      if (err) throw new Error('Could not rename unit.');
      setRenameUnit(null);
      showToast('Unit renamed.');
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not rename unit.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveUnit = async (unit: UnitRow, direction: -1 | 1) => {
    const siblingUnits = units
      .filter((u) => u.subject_id === unit.subject_id)
      .sort((a, b) => a.position - b.position);
    const idx = siblingUnits.findIndex((u) => u.id === unit.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblingUnits.length) return;

    const other = siblingUnits[swapIdx];
    setBusyId(unit.id);
    try {
      const posA = unit.position;
      const posB = other.position === unit.position ? unit.position + direction : other.position;
      await Promise.all([
        supabase.from('units').update({ position: posB }).eq('id', unit.id),
        supabase.from('units').update({ position: posA }).eq('id', other.id),
      ]);
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not reorder unit.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.item.id);
    setActionError(null);

    try {
      if (deleteTarget.type === 'unit') {
        const unitFiles = files.filter((f) => f.unit_id === deleteTarget.item.id);
        const paths = unitFiles.map((f) => f.path);
        await deleteStoragePaths(paths);
        if (unitFiles.length > 0) {
          const { error: delFilesErr } = await supabase
            .from('files')
            .delete()
            .eq('unit_id', deleteTarget.item.id);
          if (delFilesErr) throw new Error('Could not remove unit files.');
        }
        const { error: delUnitErr } = await supabase
          .from('units')
          .delete()
          .eq('id', deleteTarget.item.id);
        if (delUnitErr) throw new Error('Could not delete unit.');
        showToast('Unit deleted.');
      } else {
        const subUnits = units.filter((u) => u.subject_id === deleteTarget.item.id);
        const unitIds = subUnits.map((u) => u.id);
        const subFiles = files.filter((f) => unitIds.includes(f.unit_id));
        await deleteStoragePaths(subFiles.map((f) => f.path));

        if (unitIds.length > 0) {
          const { error: delFilesErr } = await supabase
            .from('files')
            .delete()
            .in('unit_id', unitIds);
          if (delFilesErr) throw new Error('Could not remove subject files.');

          const { error: delUnitsErr } = await supabase
            .from('units')
            .delete()
            .eq('subject_id', deleteTarget.item.id);
          if (delUnitsErr) throw new Error('Could not delete subject units.');
        }

        const { error: delSubErr } = await supabase
          .from('subjects')
          .delete()
          .eq('id', deleteTarget.item.id);
        if (delSubErr) throw new Error('Could not delete subject.');
        showToast('Subject deleted.');
      }

      setDeleteTarget(null);
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not complete deletion.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="font-inter max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-11 space-y-8">
      <PageTransition className="space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#6B5F4B] tracking-wide mb-1">
              Faculty Desk · Folder Tabs
            </p>
            <h1 className="font-fraunces text-[30px] sm:text-[36px] leading-tight font-semibold text-navy-ink">
              Manage Subjects &amp; Units
            </h1>
            <p className="text-base text-[#5A5243] mt-1">
              Organize subject folders and arrange syllabus unit order. Deleting a unit or subject also removes its uploaded files.
            </p>
          </div>
          {classes.length > 1 && (
            <AnimatedSegmentedTabs
              ariaLabel="Filter subjects by class"
              value={filterClassId}
              onChange={setFilterClassId}
              options={[
                { key: 'all', label: 'All Classes' },
                ...classes.map((cls) => ({ key: cls.id, label: cls.name })),
              ]}
            />
          )}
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Add Subject Index Card (4 cols) */}
          <section className="lg:col-span-4 relative pt-4 z-20">
            <span
              aria-hidden="true"
              className="inline-flex items-center h-6 px-4 rounded-t-lg bg-[#E5C787] border border-b-0 border-[#C9A860] text-[11px] font-semibold text-[#5C4415] ml-4"
            >
              New Subject Tab
            </span>
            <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-b-2xl rounded-tr-2xl p-6 space-y-4 shadow-xs">
              <h2 className="font-fraunces text-[22px] font-semibold text-navy-ink">
                Add New Subject
              </h2>
              <form onSubmit={handleAddSubject} className="space-y-4">
                <div className="relative z-20">
                  <label htmlFor="sub-class" className="block text-sm font-semibold text-navy-ink mb-1.5">
                    Class
                  </label>
                  <CustomSelect
                    id="sub-class"
                    ariaLabel="Select class"
                    size="lg"
                    value={newSubjectClassId}
                    onChange={setNewSubjectClassId}
                    placeholder="No classes available"
                    options={classes.map((cls) => ({ value: cls.id, label: cls.name }))}
                  />
                </div>
                <div>
                  <label htmlFor="sub-name" className="block text-sm font-semibold text-navy-ink mb-1.5">
                    Subject name
                  </label>
                  <input
                    id="sub-name"
                    type="text"
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    placeholder="e.g. Software Project Management"
                    required
                    className="cs-input w-full h-12 px-4 rounded-xl text-[15px] font-medium"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingSubject}
                  className="w-full min-h-12 px-6 rounded-xl bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-[15px] font-semibold transition-transform duration-150 active:scale-[0.98] cursor-pointer shadow-xs"
                >
                  {creatingSubject ? 'Adding...' : 'Add Subject'}
                </button>
              </form>
            </div>
          </section>

          {/* Subject Folder Tabs & Unit List (8 cols) */}
          <section className="lg:col-span-8 space-y-6">
            {loading ? (
              <SkeletonRow count={3} />
            ) : error ? (
              <div className="bg-light-error-container border border-light-error/30 rounded-2xl p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-light-on-error-container">{error}</p>
                <button
                  type="button"
                  onClick={() => void reload()}
                  className="min-h-9 px-4 rounded-xl bg-light-error text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            ) : visibleSubjects.length === 0 ? (
              <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-10 text-center text-[#5A5243] shadow-xs">
                {subjects.length === 0
                  ? 'No subjects created yet. Add a subject using the tab card on the left.'
                  : 'No subjects in this class yet.'}
              </div>
            ) : (
              visibleSubjects.map((subject, idx) => {
                const cls = classMap.get(subject.class_id);
                const bookColor =
                  BOOK_SHELF_COLORS[Math.abs(cls?.position ?? idx) % BOOK_SHELF_COLORS.length];
                const subjectUnits = units
                  .filter((u) => u.subject_id === subject.id)
                  .sort((a, b) => a.position - b.position);

                return (
                  <div key={subject.id} className="relative pt-5">
                    {/* Colored Subject Folder Tab */}
                    <span
                      className={`inline-flex items-center gap-1.5 h-6 px-3.5 rounded-t-lg ${bookColor.tabHex} ${bookColor.titleColor} text-[11px] font-semibold ml-4`}
                    >
                      <FolderOpen className="w-3 h-3" aria-hidden="true" />
                      <span>{cls?.name || 'Class'}</span>
                    </span>

                    <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-b-2xl rounded-tr-2xl overflow-hidden shadow-xs">
                      <div className="p-6 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="font-fraunces text-[22px] font-semibold text-navy-ink">
                              {subject.name}
                            </h3>
                            <p className="text-xs text-[#6B5F4B] tabular-nums mt-0.5">
                              {subjectUnits.length} {subjectUnits.length === 1 ? 'Unit' : 'Units'}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setAddUnitSubject(subject);
                                setNewUnitTitle('');
                              }}
                              className="min-h-10 px-3.5 rounded-xl border border-[#D8CEB8] bg-[#FAF5E7] hover:bg-[#F2E9D2] text-sm font-semibold text-cobalt inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-4 h-4" aria-hidden="true" />
                              <span>Add Unit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenameSubject(subject);
                                setRenameSubjectValue(subject.name);
                              }}
                              className="min-h-10 px-3 rounded-xl border border-[#D8CEB8] bg-white hover:bg-[#F5EFE0] text-xs font-semibold text-navy-ink cursor-pointer"
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: 'subject', item: subject })}
                              className="min-h-10 px-3 rounded-xl border border-light-error/30 bg-light-error-container text-xs font-semibold text-light-on-error-container cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        {subjectUnits.length === 0 ? (
                          <p className="text-sm text-[#5A5243] border-t border-dashed border-[#DFD5C0] pt-4">
                            No units yet. Click &ldquo;+ Add Unit&rdquo; to create Unit 1.
                          </p>
                        ) : (
                          <div className="divide-y divide-dashed divide-[#DFD5C0] border-t border-dashed border-[#DFD5C0]">
                            {subjectUnits.map((unit, uIdx) => {
                              const fileCount = fileCountsByUnit.get(unit.id) || 0;
                              return (
                                <div
                                  key={unit.id}
                                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <span className="font-fraunces text-base font-semibold text-navy-ink">
                                      {unit.title}
                                    </span>
                                    <span className="ml-2 text-xs text-[#6B5F4B] tabular-nums">
                                      · {fileCount} {fileCount === 1 ? 'File' : 'Files'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={uIdx === 0 || busyId === unit.id}
                                      onClick={() => void handleMoveUnit(unit, -1)}
                                      aria-label={`Move ${unit.title} up`}
                                      className="min-h-8 px-2 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F5EFE0] disabled:opacity-40 text-navy-ink cursor-pointer"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={uIdx === subjectUnits.length - 1 || busyId === unit.id}
                                      onClick={() => void handleMoveUnit(unit, 1)}
                                      aria-label={`Move ${unit.title} down`}
                                      className="min-h-8 px-2 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F5EFE0] disabled:opacity-40 text-navy-ink cursor-pointer"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenameUnit(unit);
                                        setRenameUnitValue(unit.title);
                                      }}
                                      className="min-h-8 px-2.5 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F5EFE0] text-xs font-semibold text-navy-ink cursor-pointer"
                                    >
                                      Rename
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget({ type: 'unit', item: unit })}
                                      className="min-h-8 px-2.5 rounded-lg border border-light-error/30 bg-light-error-container text-xs font-semibold text-light-on-error-container cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      </PageTransition>

      {/* Add Unit Modal */}
      <AnimatedModal
        open={Boolean(addUnitSubject)}
        onClose={() => setAddUnitSubject(null)}
        title="Add unit"
      >
        <form onSubmit={handleAddUnit} className="space-y-4">
          <h2 className="font-fraunces text-xl font-semibold text-navy-ink">
            Add Unit to {addUnitSubject?.name}
          </h2>
          <div>
            <label htmlFor="new-unit-title" className="block text-sm font-semibold text-navy-ink mb-1.5">
              Unit title
            </label>
            <input
              id="new-unit-title"
              type="text"
              value={newUnitTitle}
              onChange={(e) => setNewUnitTitle(e.target.value)}
              placeholder="e.g. Unit 1: Effort Estimation"
              required
              autoFocus
              className="cs-input w-full h-11 px-3.5 rounded-xl text-sm font-medium"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-dashed border-[#DFD5C0]">
            <button
              type="button"
              onClick={() => setAddUnitSubject(null)}
              className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-white text-sm font-semibold text-navy-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === addUnitSubject?.id}
              className="min-h-10 px-5 rounded-xl bg-cobalt text-white text-sm font-semibold cursor-pointer"
            >
              Add Unit
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Rename Subject Modal */}
      <AnimatedModal
        open={Boolean(renameSubject)}
        onClose={() => setRenameSubject(null)}
        title="Rename subject"
      >
        <form onSubmit={handleRenameSubject} className="space-y-4">
          <h2 className="font-fraunces text-xl font-semibold text-navy-ink">Rename Subject</h2>
          <input
            type="text"
            value={renameSubjectValue}
            onChange={(e) => setRenameSubjectValue(e.target.value)}
            required
            className="cs-input w-full h-11 px-3.5 rounded-xl text-sm font-medium"
          />
          <div className="flex justify-end gap-3 pt-2 border-t border-dashed border-[#DFD5C0]">
            <button
              type="button"
              onClick={() => setRenameSubject(null)}
              className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-white text-sm font-semibold text-navy-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-10 px-5 rounded-xl bg-cobalt text-white text-sm font-semibold cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Rename Unit Modal */}
      <AnimatedModal
        open={Boolean(renameUnit)}
        onClose={() => setRenameUnit(null)}
        title="Rename unit"
      >
        <form onSubmit={handleRenameUnit} className="space-y-4">
          <h2 className="font-fraunces text-xl font-semibold text-navy-ink">Rename Unit</h2>
          <input
            type="text"
            value={renameUnitValue}
            onChange={(e) => setRenameUnitValue(e.target.value)}
            required
            className="cs-input w-full h-11 px-3.5 rounded-xl text-sm font-medium"
          />
          <div className="flex justify-end gap-3 pt-2 border-t border-dashed border-[#DFD5C0]">
            <button
              type="button"
              onClick={() => setRenameUnit(null)}
              className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-white text-sm font-semibold text-navy-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-10 px-5 rounded-xl bg-cobalt text-white text-sm font-semibold cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Confirm Delete Modal */}
      <AnimatedModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm deletion"
      >
        <div className="space-y-4">
          <h2 className="font-fraunces text-xl font-semibold text-light-on-error-container">
            Delete {deleteTarget?.type === 'subject' ? 'Subject' : 'Unit'}?
          </h2>
          <p className="text-sm text-[#5A5243]">
            {deleteTarget?.type === 'subject'
              ? `Deleting "${deleteTarget.item.name}" will permanently delete all of its units and study files inside it.`
              : `Deleting "${deleteTarget?.item.title}" will permanently delete all study files inside it.`}
          </p>
          <div className="flex justify-end gap-3 pt-2 border-t border-dashed border-[#DFD5C0]">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-white text-sm font-semibold text-navy-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyId === deleteTarget?.item.id}
              onClick={() => void handleConfirmDelete()}
              className="min-h-10 px-5 rounded-xl bg-light-error text-white text-sm font-semibold cursor-pointer"
            >
              {busyId === deleteTarget?.item.id ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </div>
        </div>
      </AnimatedModal>
    </main>
  );
}
