import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Search,
} from 'lucide-react';
import type { AppRoute } from '@/src/components/Navbar';
import { CustomSelect } from '@/src/components/CustomSelect';
import { useToast } from '@/src/components/ToastProvider';
import { useAuth } from '@/src/contexts/AuthContext';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import { getReviewedFileIds, toggleFileReviewed } from '@/src/lib/studyProgress';
import { triggerSignedDownload } from '@/src/lib/supabase';
import {
  formatBytes,
  formatShortDate,
  getFileKind,
  matchesFilterKind,
  toFriendlyError,
} from '@/src/lib/theme';
import { FileTypeIcon } from '@/src/components/FileTypeIcon';
import {
  AnimatedSegmentedTabs,
  PageTransition,
  SkeletonCards,
  SkeletonRow,
} from '@/src/components/MotionPrimitives';
import { BOOK_SHELF_COLORS, SubjectIndexTabCard } from '@/src/components/StudyDeskUI';

export function SubjectsListPage({
  initialClassId,
  navigate,
}: {
  initialClassId?: string;
  navigate: (next: AppRoute) => void;
}) {
  const { user, isAdmin } = useAuth();
  const { classes, subjects, units, files, loading, error, reload } = useLibraryData(false);
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId || 'all');
  const [subjectQuery, setSubjectQuery] = useState('');

  const reviewedIds = useMemo(
    () => (user && !isAdmin ? getReviewedFileIds(user.id) : new Set<string>()),
    [user?.id, isAdmin]
  );

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  const subjectStats = useMemo(() => {
    const map = new Map<
      string,
      { unitCount: number; fileCount: number; reviewedCount: number }
    >();
    for (const s of subjects) map.set(s.id, { unitCount: 0, fileCount: 0, reviewedCount: 0 });
    for (const u of units) {
      const entry = map.get(u.subject_id);
      if (entry) entry.unitCount += 1;
    }
    for (const f of files) {
      const unit = unitMap.get(f.unit_id);
      if (unit) {
        const entry = map.get(unit.subject_id);
        if (entry) {
          entry.fileCount += 1;
          if (reviewedIds.has(f.id)) entry.reviewedCount += 1;
        }
      }
    }
    return map;
  }, [subjects, units, files, unitMap, reviewedIds]);

  const visibleSubjects = useMemo(() => {
    const q = subjectQuery.trim().toLowerCase();
    return subjects.filter((s) => {
      if (selectedClassId !== 'all' && s.class_id !== selectedClassId) return false;
      if (!q) return true;
      const clsName = classMap.get(s.class_id)?.name || '';
      return `${s.name} ${clsName}`.toLowerCase().includes(q);
    });
  }, [subjects, selectedClassId, subjectQuery, classMap]);

  if (loading) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-10 pb-24 md:pb-12 space-y-8">
        <SkeletonCards count={4} />
      </main>
    );
  }

  if (error) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-10 pb-24 md:pb-12">
        <div className="bg-light-error-container border border-light-error/30 rounded-xl p-8 text-center space-y-3">
          <p className="font-fraunces text-xl font-bold text-light-on-error-container">{error}</p>
          <button
            type="button"
            onClick={() => void reload()}
            className="min-h-10 px-5 rounded-lg bg-light-error text-white text-sm font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  const classTabOptions = [
    { key: 'all', label: 'All Classes' },
    ...classes.map((cls) => ({ key: cls.id, label: cls.name })),
  ];

  return (
    <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-11 pb-24 md:pb-14 space-y-8">
      <PageTransition className="space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div>
            <button
              type="button"
              onClick={() => navigate({ page: 'home' })}
              className="text-sm font-semibold text-cobalt hover:underline inline-flex items-center gap-1.5 mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Study Desk</span>
            </button>
            <h1 className="font-fraunces text-[32px] sm:text-[38px] leading-tight font-semibold text-navy-ink">
              Subjects Index
            </h1>
            <p className="text-base text-[#5A5243] mt-1">
              Pick an index tab folder to read its unit notes and download materials.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#7D725D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={subjectQuery}
                onChange={(e) => setSubjectQuery(e.target.value)}
                placeholder="Filter subjects..."
                aria-label="Filter subjects by name"
                className="cs-input w-full sm:w-56 h-11 pl-10 pr-3.5 rounded-xl text-sm font-medium"
              />
            </div>

            {classes.length > 0 && (
              <AnimatedSegmentedTabs
                ariaLabel="Filter subjects by class"
                value={selectedClassId}
                onChange={setSelectedClassId}
                options={classTabOptions}
              />
            )}
          </div>
        </div>

        {visibleSubjects.length === 0 ? (
          <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-10 text-center space-y-3">
            <h2 className="font-fraunces text-xl font-semibold text-navy-ink">No subjects found</h2>
            <p className="text-base text-[#5A5243]">
              {classes.length === 0
                ? 'Join a class with a class code to see its subjects.'
                : subjectQuery
                ? `No subjects match "${subjectQuery}".`
                : 'No subjects have been added to this class yet.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
            {visibleSubjects.map((subject, idx) => {
              const cls = classMap.get(subject.class_id);
              const stats = subjectStats.get(subject.id) || {
                unitCount: 0,
                fileCount: 0,
                reviewedCount: 0,
              };

              return (
                <SubjectIndexTabCard
                  key={subject.id}
                  subjectName={subject.name}
                  classNameLabel={cls?.name}
                  unitCount={stats.unitCount}
                  fileCount={stats.fileCount}
                  reviewedCount={!isAdmin ? stats.reviewedCount : undefined}
                  colorIndex={cls?.position ?? idx}
                  onClick={() => navigate({ page: 'subject', subjectId: subject.id })}
                />
              );
            })}
          </div>
        )}
      </PageTransition>
    </main>
  );
}

export function SubjectDetailPage({
  subjectId,
  navigate,
}: {
  subjectId: string;
  navigate: (next: AppRoute) => void;
}) {
  const { user, isAdmin } = useAuth();
  const { classes, subjects, units, files, loading, error, reload } = useLibraryData(false);
  const { showToast } = useToast();
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PDF' | 'DOCX' | 'PPT' | 'SHEET' | 'IMG'>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'unit' | 'title'>('newest');
  const [collapsedUnits, setCollapsedUnits] = useState<Record<string, boolean>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(() =>
    user && !isAdmin ? getReviewedFileIds(user.id) : new Set()
  );

  useEffect(() => {
    setReviewedIds(user && !isAdmin ? getReviewedFileIds(user.id) : new Set());
  }, [user?.id, isAdmin]);

  const handleToggleReviewed = (fileId: string, title: string) => {
    if (!user) return;
    const wasReviewed = reviewedIds.has(fileId);
    const updated = toggleFileReviewed(user.id, fileId);
    setReviewedIds(updated);
    showToast(wasReviewed ? `Unmarked "${title}"` : `Marked "${title}" as reviewed`);
  };

  const subject = useMemo(
    () => subjects.find((s) => s.id === subjectId) || null,
    [subjects, subjectId]
  );
  const cls = useMemo(
    () => (subject ? classes.find((c) => c.id === subject.class_id) || null : null),
    [classes, subject]
  );

  const subjectUnits = useMemo(
    () =>
      units
        .filter((u) => u.subject_id === subjectId)
        .sort((a, b) => a.position - b.position),
    [units, subjectId]
  );

  const subjectFiles = useMemo(() => {
    const unitIds = new Set(subjectUnits.map((u) => u.id));
    return files.filter((f) => unitIds.has(f.unit_id));
  }, [files, subjectUnits]);

  const counts = useMemo(() => {
    const res = { ALL: subjectFiles.length, PDF: 0, DOCX: 0, PPT: 0, SHEET: 0, IMG: 0 };
    for (const f of subjectFiles) {
      const k = getFileKind(f.mime_type, f.path);
      if (matchesFilterKind(k, 'PDF')) res.PDF += 1;
      else if (matchesFilterKind(k, 'DOCX')) res.DOCX += 1;
      else if (matchesFilterKind(k, 'PPT')) res.PPT += 1;
      else if (matchesFilterKind(k, 'SHEET')) res.SHEET += 1;
      else if (matchesFilterKind(k, 'IMG')) res.IMG += 1;
    }
    return res;
  }, [subjectFiles]);

  const allCollapsed = useMemo(
    () =>
      subjectUnits.length > 0 &&
      subjectUnits.every((u) => Boolean(collapsedUnits[u.id])),
    [subjectUnits, collapsedUnits]
  );

  const toggleAllUnits = () => {
    if (allCollapsed) {
      setCollapsedUnits({});
    } else {
      const next: Record<string, boolean> = {};
      for (const u of subjectUnits) next[u.id] = true;
      setCollapsedUnits(next);
    }
  };

  const toggleUnit = (unitId: string) => {
    setCollapsedUnits((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  };

  const handleDownload = async (fileId: string, path: string, title: string, mimeType: string) => {
    setDownloadingId(fileId);
    try {
      await triggerSignedDownload(path, title, mimeType);
      showToast(`Downloading "${title}"`);
    } catch (err) {
      showToast(toFriendlyError(err, 'Could not download this file right now.'), 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 pb-24 md:pb-12 space-y-6">
        <div className="h-44 rounded-2xl bg-[#FFFDF8] border border-[#DFD5C0]" />
        <SkeletonRow count={4} />
      </main>
    );
  }

  if (error || !subject) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-12 pb-24 md:pb-12">
        <div className="bg-[#FFFDF8] border border-[#DFD5C0] rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-fraunces text-2xl font-bold text-navy-ink">
            {error ? 'Could not load subject' : 'Subject not found'}
          </h1>
          <p className="text-base text-[#5A5243]">
            {error || 'This subject may no longer exist or you may not have joined its class.'}
          </p>
          <div className="flex items-center justify-center gap-3">
            {error && (
              <button
                type="button"
                onClick={() => void reload()}
                className="min-h-10 px-4 rounded-lg bg-cobalt text-white text-sm font-semibold cursor-pointer"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate({ page: 'subjects' })}
              className="min-h-10 px-4 rounded-lg border border-[#D8CEB8] bg-white text-sm font-semibold text-navy-ink cursor-pointer"
            >
              Back to Subjects
            </button>
          </div>
        </div>
      </main>
    );
  }

  const bookStyle = BOOK_SHELF_COLORS[Math.abs(cls?.position ?? 0) % BOOK_SHELF_COLORS.length];

  return (
    <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 pb-24 md:pb-14">
      <PageTransition>
        {/* Folder-Style Subject Page */}
        <div className="relative pt-8">
          {/* Manila Folder Top Tab */}
          <div className="inline-flex items-center gap-2 h-8 px-4 rounded-t-xl bg-[#E8CE93] border border-b-0 border-[#C6A35B] text-xs font-semibold text-[#5C4415]">
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{cls?.name || 'Subject Folder'}</span>
          </div>

          {/* Manila Outer Folder Pocket */}
          <div className="rounded-b-2xl rounded-tr-2xl bg-[#EFE0B8] border border-[#C9A75F] p-2.5 sm:p-4 shadow-sm">
            {/* Crisp Cream Folder Paper Interior */}
            <div className="bg-[#FFFDF8] border border-[#DCD0B5] rounded-xl p-5 sm:p-8 space-y-7">
              {/* Folder Sheet Header */}
              <header className="pb-6 border-b border-dashed border-[#D8CEB8] space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'subjects', classId: cls?.id })}
                    className="font-semibold text-cobalt hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Subjects Index</span>
                  </button>
                  {cls && (
                    <>
                      <span className="text-[#8B7D63]" aria-hidden="true">·</span>
                      <span className="font-semibold text-navy-ink">{cls.name}</span>
                    </>
                  )}
                </div>

                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <h1 className="font-fraunces text-[30px] sm:text-[38px] leading-tight font-semibold text-navy-ink text-balance">
                      {subject.name}
                    </h1>
                    <p className="text-sm sm:text-base text-[#5A5243] mt-1.5 tabular-nums">
                      {subjectUnits.length} {subjectUnits.length === 1 ? 'Unit' : 'Units'} ·{' '}
                      {subjectFiles.length} {subjectFiles.length === 1 ? 'Study Note' : 'Study Notes'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'search', query: subject.name })}
                    className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-white hover:bg-[#F6F1E4] active:scale-[0.98] text-sm font-semibold text-navy-ink inline-flex items-center gap-2 self-start md:self-auto transition-[background-color,transform] duration-150 whitespace-nowrap cursor-pointer"
                  >
                    <Search className="w-4 h-4 text-cobalt" aria-hidden="true" />
                    <span>Search in subject</span>
                  </button>
                </div>

                {!isAdmin && subjectFiles.length > 0 && (() => {
                  const reviewedInSubject = subjectFiles.filter((f) => reviewedIds.has(f.id)).length;
                  const pct = Math.round((reviewedInSubject / subjectFiles.length) * 100);
                  return (
                    <div className="pt-2 space-y-1.5 max-w-md">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#5A5243] tabular-nums">
                        <span className="inline-flex items-center gap-1.5 text-[#0B7A65]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            Your study progress: {reviewedInSubject} of {subjectFiles.length} reviewed
                          </span>
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EFE7D5] overflow-hidden">
                        <div
                          className="h-full w-full rounded-full bg-[#0FA68A] origin-left transition-transform duration-150"
                          style={{ transform: `scaleX(${pct / 100})` }}
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Quick Jump Unit Index Tabs */}
                {subjectUnits.length > 1 && (
                  <div className="pt-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-[#6B5F4B] mr-1">
                      Jump to unit:
                    </span>
                    {subjectUnits.map((unit, uIdx) => (
                      <a
                        key={unit.id}
                        href={`#unit-${unit.id}`}
                        onClick={() =>
                          setCollapsedUnits((prev) => ({ ...prev, [unit.id]: false }))
                        }
                        className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#FDE68A]/70 hover:bg-[#FDE68A] text-navy-ink tabular-nums transition-colors"
                      >
                        {String(uIdx + 1).padStart(2, '0')}. {unit.title}
                      </a>
                    ))}
                  </div>
                )}
              </header>

              {/* Filter & Sort Toolbar inside Folder */}
              <div
                aria-label="Filter and sort files"
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-20"
              >
                <AnimatedSegmentedTabs
                  ariaLabel="File type filter"
                  value={typeFilter}
                  onChange={setTypeFilter}
                  options={[
                    { key: 'ALL', label: `All (${counts.ALL})` },
                    { key: 'PDF', label: `PDF (${counts.PDF})` },
                    { key: 'DOCX', label: `Word (${counts.DOCX})` },
                    { key: 'PPT', label: `Slides (${counts.PPT})` },
                    { key: 'SHEET', label: `Sheets (${counts.SHEET})` },
                    { key: 'IMG', label: `Image (${counts.IMG})` },
                  ]}
                />

                <div className="flex flex-wrap items-center gap-3">
                  {subjectUnits.length > 1 && (
                    <button
                      type="button"
                      onClick={toggleAllUnits}
                      className="min-h-10 px-3.5 rounded-xl border border-[#D8CEB8] bg-white hover:bg-[#F6F1E4] text-xs font-semibold text-navy-ink transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {allCollapsed ? 'Expand all units' : 'Collapse all units'}
                    </button>
                  )}
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="subject-sort-select"
                      className="text-xs font-semibold text-[#5A5243] shrink-0"
                    >
                      Sort by
                    </label>
                    <CustomSelect
                      id="subject-sort-select"
                      ariaLabel="Sort files by"
                      size="sm"
                      menuAlign="right"
                      className="w-40"
                      value={sortBy}
                      onChange={(val) => setSortBy(val as 'newest' | 'unit' | 'title')}
                      options={[
                        { value: 'newest', label: 'Newest first' },
                        { value: 'unit', label: 'Unit order' },
                        { value: 'title', label: 'Title A–Z' },
                      ]}
                    />
                  </div>
                </div>
              </div>

              {/* Numbered Unit Divider Sheets inside Folder */}
              {subjectUnits.length === 0 ? (
                <div className="py-10 text-center space-y-2 border-t border-dashed border-[#DFD5C0]">
                  <FileText className="w-8 h-8 text-[#8B7D63] mx-auto" aria-hidden="true" />
                  <h2 className="font-fraunces text-xl font-semibold text-navy-ink">
                    No units added yet
                  </h2>
                  <p className="text-base text-[#5A5243]">
                    Your teacher hasn&apos;t added units or notes to {subject.name} yet.
                  </p>
                </div>
              ) : (
                <section className="space-y-5">
                  {subjectUnits.map((unit, uIdx) => {
                    const unitFiles = subjectFiles
                      .filter((f) => f.unit_id === unit.id)
                      .filter((f) => matchesFilterKind(getFileKind(f.mime_type, f.path), typeFilter))
                      .sort((a, b) => {
                        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
                        if (sortBy === 'title') return a.title.localeCompare(b.title);
                        if (sortBy === 'newest') {
                          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
                        }
                        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                      });

                    const isOpen = !collapsedUnits[unit.id];
                    const unitPalette =
                      BOOK_SHELF_COLORS[uIdx % BOOK_SHELF_COLORS.length] || bookStyle;
                    const unitNumber = String(uIdx + 1).padStart(2, '0');
                    const unitAllFiles = subjectFiles.filter((f) => f.unit_id === unit.id);
                    const unitReviewedCount = unitAllFiles.filter((f) => reviewedIds.has(f.id)).length;

                    return (
                      <div
                        key={unit.id}
                        id={`unit-${unit.id}`}
                        className="bg-[#FFFDF9] border border-[#DFD5C0] rounded-xl overflow-hidden scroll-mt-24"
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleUnit(unit.id)}
                          className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 bg-[#FAF6EC] hover:bg-[#F5EFE0] text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-4 min-w-0">
                            <span
                              className={`w-10 h-10 rounded-lg ${unitPalette.cover} ${unitPalette.titleColor} font-fraunces font-semibold text-base flex items-center justify-center shrink-0 tabular-nums`}
                            >
                              {unitNumber}
                            </span>
                            <div className="min-w-0">
                              <h2 className="font-fraunces text-lg sm:text-xl font-semibold text-navy-ink truncate">
                                {unit.title}
                              </h2>
                              <p className="text-xs sm:text-sm text-[#6B5F4B] tabular-nums">
                                {unitFiles.length} {unitFiles.length === 1 ? 'File' : 'Files'}
                                {!isAdmin && unitAllFiles.length > 0
                                  ? ` · ${unitReviewedCount}/${unitAllFiles.length} reviewed`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-cobalt inline-flex items-center gap-1 shrink-0">
                            <span>{isOpen ? 'Hide' : 'Show'}</span>
                            <ChevronDown
                              className={`w-4 h-4 transition-transform duration-150 ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </span>
                        </button>

                        {isOpen && (
                          <div className="divide-y divide-[#EDE4D2] border-t border-[#DFD5C0]">
                            {unitFiles.length === 0 ? (
                              <div className="p-6 text-sm text-[#6B5F4B]">
                                No matching files in this unit.
                              </div>
                            ) : (
                              unitFiles.map((file) => {
                                const kind = getFileKind(file.mime_type, file.path);
                                const isReviewed = !isAdmin && reviewedIds.has(file.id);
                                return (
                                  <div
                                    key={file.id}
                                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAF6EC]/60 transition-colors"
                                  >
                                    <div className="flex items-center gap-4 min-w-0">
                                      <FileTypeIcon kind={kind} size="md" />
                                      <div className="min-w-0 space-y-1">
                                        <button
                                          type="button"
                                          onClick={() => navigate({ page: 'file', fileId: file.id })}
                                          className="font-fraunces font-semibold text-base sm:text-lg text-navy-ink hover:text-cobalt text-left transition-colors cursor-pointer block truncate max-w-full"
                                        >
                                          {file.title}
                                        </button>
                                        <p className="text-xs sm:text-sm text-[#6B5F4B] tabular-nums">
                                          {[
                                            isReviewed ? 'Reviewed ✓' : null,
                                            file.pinned ? 'Pinned by teacher' : null,
                                            formatBytes(file.size_bytes),
                                            `Uploaded ${formatShortDate(file.created_at)}`,
                                          ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                                      {!isAdmin && (
                                        <button
                                          type="button"
                                          onClick={() => handleToggleReviewed(file.id, file.title)}
                                          aria-pressed={isReviewed}
                                          className={`min-h-10 px-3.5 rounded-lg border text-sm font-semibold inline-flex items-center gap-1.5 transition-transform duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                                            isReviewed
                                              ? 'bg-[#E8F7F2] border-[#0FA68A]/50 text-[#0B7A65]'
                                              : 'bg-[#FFFDF8] border-[#D8CEB8] hover:bg-[#F6F1E4] text-navy-ink'
                                          }`}
                                        >
                                          <Check className="w-4 h-4" aria-hidden="true" />
                                          <span>{isReviewed ? 'Reviewed' : 'Mark Read'}</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => navigate({ page: 'file', fileId: file.id })}
                                        className="min-h-10 px-4 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#F6F1E4] text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                                      >
                                        <Eye className="w-4 h-4" aria-hidden="true" />
                                        <span>View</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={downloadingId === file.id}
                                        onClick={() =>
                                          void handleDownload(
                                            file.id,
                                            file.path,
                                            file.title,
                                            file.mime_type
                                          )
                                        }
                                        className="min-h-10 px-4 rounded-lg bg-cobalt hover:bg-light-on-primary-container active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-[background-color,transform] duration-150 whitespace-nowrap cursor-pointer"
                                      >
                                        <Download className="w-4 h-4" aria-hidden="true" />
                                        <span>
                                          {downloadingId === file.id ? 'Preparing...' : 'Download'}
                                        </span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}
            </div>
          </div>
        </div>
      </PageTransition>
    </main>
  );
}
