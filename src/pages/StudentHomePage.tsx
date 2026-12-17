import React, { useCallback, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { AppRoute } from '@/src/components/Navbar';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import { triggerSignedDownload } from '@/src/lib/supabase';
import { getRecentlyViewedFiles } from '@/src/lib/recentHistory';
import { getReviewedFileIds } from '@/src/lib/studyProgress';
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
import {
  BOOK_SHELF_COLORS,
  DeskStillLifeIllustration,
  PaperNoteSheetCard,
  PinnedNoticeCard,
  SubjectIndexTabCard,
  WoodenShelfPlank,
} from '@/src/components/StudyDeskUI';
import { useAuth } from '@/src/contexts/AuthContext';
import { useToast } from '@/src/components/ToastProvider';

function getStudentGreeting(firstName: string): string {
  const hour = new Date().getHours();
  if (hour < 12) return `Good morning, ${firstName}`;
  if (hour < 17) return `Good afternoon, ${firstName}`;
  return `Good evening, ${firstName}`;
}

export function StudentHomePage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { user, fullName, isAdmin } = useAuth();
  const { showToast } = useToast();
  const { classes, subjects, units, files, notices, loading, error, reload } =
    useLibraryData(false);

  const [quickSearch, setQuickSearch] = useState('');
  const [recentTypeFilter, setRecentTypeFilter] = useState<'ALL' | 'PDF' | 'DOCX' | 'PPT' | 'SHEET' | 'IMG'>('ALL');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const firstName = fullName.split(/\s+/)[0] || 'Student';

  const reviewedIds = useMemo(
    () => (user && !isAdmin ? getReviewedFileIds(user.id) : new Set<string>()),
    [user?.id, isAdmin]
  );

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const fileMap = useMemo(() => new Map(files.map((f) => [f.id, f])), [files]);

  const classDetailsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        subjects: typeof subjects;
        files: typeof files;
        notices: typeof notices;
      }
    >();
    for (const c of classes) {
      map.set(c.id, { subjects: [], files: [], notices: [] });
    }
    for (const s of subjects) {
      map.get(s.class_id)?.subjects.push(s);
    }
    for (const f of files) {
      const unit = unitMap.get(f.unit_id);
      const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
      if (subject) {
        map.get(subject.class_id)?.files.push(f);
      }
    }
    for (const n of notices) {
      map.get(n.class_id)?.notices.push(n);
    }
    return map;
  }, [classes, subjects, files, notices, unitMap, subjectMap]);

  const subjectStats = useMemo(() => {
    const map = new Map<
      string,
      { unitCount: number; fileCount: number; reviewedCount: number }
    >();
    for (const s of subjects) {
      map.set(s.id, { unitCount: 0, fileCount: 0, reviewedCount: 0 });
    }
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

  const unitCountBySubject = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of units) {
      map.set(u.subject_id, (map.get(u.subject_id) || 0) + 1);
    }
    return map;
  }, [units]);

  const featuredNotice = useMemo(() => {
    const urgent = notices.find((n) => n.urgent);
    return urgent || notices[0] || null;
  }, [notices]);

  const continueStudying = useMemo(() => {
    const history = getRecentlyViewedFiles();
    return history
      .map((entry) => {
        const file = fileMap.get(entry.fileId);
        return file ? { file, viewedAt: entry.viewedAt } : null;
      })
      .filter((x): x is { file: (typeof files)[number]; viewedAt: string } => Boolean(x))
      .slice(0, 3);
  }, [fileMap, files]);

  const recentFiles = useMemo(() => {
    return [...files]
      .filter((f) => matchesFilterKind(getFileKind(f.mime_type, f.path), recentTypeFilter))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .slice(0, 6);
  }, [files, recentTypeFilter]);

  const selectedBookClass = useMemo(
    () => classes.find((c) => c.id === selectedBookId) || null,
    [classes, selectedBookId]
  );

  const handleDownload = useCallback(
    async (fileId: string, path: string, title: string, mimeType: string) => {
      setDownloadError(null);
      setDownloadingId(fileId);
      try {
        await triggerSignedDownload(path, title, mimeType);
        showToast(`Downloading "${title}"`);
      } catch (err) {
        const msg = toFriendlyError(err, 'Could not download this file right now.');
        setDownloadError(msg);
        showToast(msg, 'error');
      } finally {
        setDownloadingId(null);
      }
    },
    [showToast]
  );

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate({ page: 'search', query: quickSearch.trim() });
  };

  const totalReviewedInScope = useMemo(
    () => (!isAdmin ? files.filter((f) => reviewedIds.has(f.id)).length : 0),
    [files, reviewedIds, isAdmin]
  );

  if (loading) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 pb-24 md:pb-12 space-y-10">
        <div className="h-44 rounded-2xl bg-[#FFFDF8] border border-[#DFD5C0]" />
        <SkeletonCards count={3} />
        <SkeletonRow count={3} />
      </main>
    );
  }

  if (error) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-12 pb-24 md:pb-12">
        <div className="bg-light-error-container border border-light-error/30 rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-fraunces text-2xl font-bold text-light-on-error-container">
            Could not load your study desk
          </h1>
          <p className="text-base text-light-on-error-container">{error}</p>
          <button
            type="button"
            onClick={() => void reload()}
            className="min-h-11 px-5 rounded-xl bg-light-error text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </main>
    );
  }

  const indexMetrics = [
    { label: 'Joined Classes', value: classes.length, target: { page: 'join' } as AppRoute },
    { label: 'Subjects', value: subjects.length, target: { page: 'subjects' } as AppRoute },
    {
      label: 'Study Notes',
      value: files.length,
      sub: !isAdmin && files.length > 0 ? `${totalReviewedInScope} reviewed` : undefined,
      target: { page: 'search' } as AppRoute,
    },
    { label: 'Notices', value: notices.length, target: { page: 'notices' } as AppRoute },
  ];

  const deskHeaderContext =
    classes.length === 1
      ? classes[0].name
      : classes.length > 1
      ? `${classes.length} Joined Classrooms`
      : 'Student Study Desk';

  return (
    <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-11 pb-24 md:pb-14 space-y-12 sm:space-y-14">
      <PageTransition className="space-y-12 sm:space-y-14">
        {/* 1. Handcrafted Study Desk Greeting + Book Illustration */}
        <header className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs sm:text-sm font-medium text-[#6B5F4B] tracking-wide">
              {deskHeaderContext} · Department of Information Technology
            </p>
            <h1 className="font-fraunces text-[34px] sm:text-[44px] leading-[1.08] font-semibold tracking-tight text-navy-ink text-balance">
              {getStudentGreeting(firstName)}
            </h1>
            <p className="text-[15px] sm:text-base text-[#4B4438] max-w-xl leading-relaxed">
              {classes.length === 1
                ? `Open your ${classes[0].name} shelf, check off reviewed notes as you study, and keep up with class notices.`
                : 'Pull a joined class book off your shelf, open a subject folder, or pick up your latest lecture notes and notices right from your desk.'}
            </p>

            {/* Quick Search + Join Class */}
            <form onSubmit={handleQuickSearchSubmit} className="max-w-lg pt-1">
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-[#7D725D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    placeholder="Find a topic, unit, or PDF..."
                    aria-label="Quick search study material"
                    className="cs-input w-full h-11 pl-10 pr-4 rounded-xl text-sm font-medium"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-11 px-5 rounded-xl bg-navy-ink hover:bg-navy-ink/90 active:scale-[0.98] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-[background-color,transform] duration-150 cursor-pointer"
                >
                  Search
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#my-bookshelf"
                className="min-h-10 px-4 rounded-xl bg-cobalt hover:bg-light-on-primary-container active:scale-[0.98] text-white text-sm font-semibold inline-flex items-center gap-2 transition-[background-color,transform] duration-150 whitespace-nowrap"
              >
                <span>Open Class Shelf</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
              {(isAdmin || classes.length === 0) && (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'join' })}
                  className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white active:scale-[0.98] text-navy-ink text-sm font-semibold inline-flex items-center gap-1.5 transition-[background-color,transform] duration-150 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-cobalt" aria-hidden="true" />
                  <span>Join a class</span>
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <DeskStillLifeIllustration
              role="student"
              classes={classes}
              onNavigate={navigate}
            />
          </div>
        </header>

        {/* 2. Library Index Strip */}
        <section aria-label="Study desk summary index">
          <div className="border-y border-[#D8CEB8] py-4 sm:py-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-5 sm:gap-y-0 sm:divide-x sm:divide-[#D8CEB8]">
              {indexMetrics.map((item, idx) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.target)}
                  className={`group text-left flex flex-col justify-between cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt rounded-lg py-1 ${
                    idx === 0 ? 'sm:pr-6' : 'sm:px-6'
                  }`}
                >
                  <span className="text-xs font-medium text-[#6B5F4B] group-hover:text-cobalt transition-colors flex items-center justify-between gap-2">
                    <span>{item.label}</span>
                    <ArrowRight
                      className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-cobalt"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="font-fraunces text-3xl sm:text-[36px] leading-tight font-semibold text-navy-ink tabular-nums mt-1">
                    {item.value}
                  </span>
                  {item.sub && (
                    <span className="text-[11px] font-semibold text-[#0B7A65] mt-0.5 tabular-nums">
                      {item.sub}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Pinned Sticky Notice + Continue Studying */}
        {(featuredNotice || continueStudying.length > 0) && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {featuredNotice && (
              <div className={continueStudying.length > 0 ? 'lg:col-span-5 space-y-3' : 'lg:col-span-12 space-y-3'}>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-fraunces text-xl font-semibold text-navy-ink">
                    Pinned Notice
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'notices' })}
                    className="text-sm font-semibold text-cobalt hover:underline whitespace-nowrap cursor-pointer"
                  >
                    All notices →
                  </button>
                </div>
                <PinnedNoticeCard
                  title={featuredNotice.title}
                  body={featuredNotice.body}
                  classNameLabel={classMap.get(featuredNotice.class_id)?.name}
                  timestamp={featuredNotice.created_at}
                  urgent={featuredNotice.urgent}
                  onClick={() => navigate({ page: 'notices', classId: featuredNotice.class_id })}
                />
              </div>
            )}

            {continueStudying.length > 0 && (
              <div className={featuredNotice ? 'lg:col-span-7 space-y-3' : 'lg:col-span-12 space-y-3'}>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-cobalt" aria-hidden="true" />
                  <h2 className="font-fraunces text-xl font-semibold text-navy-ink">
                    Continue Studying
                  </h2>
                </div>
                <div className="space-y-3">
                  {continueStudying.map(({ file, viewedAt }) => {
                    const unit = unitMap.get(file.unit_id);
                    const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
                    const kind = getFileKind(file.mime_type, file.path);

                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => navigate({ page: 'file', fileId: file.id })}
                        className="w-full text-left bg-[#FFFDF9] border border-[#DDD2BA] hover:border-cobalt rounded-xl p-4 flex items-center gap-3.5 transition-colors cursor-pointer"
                      >
                        <FileTypeIcon kind={kind} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="font-fraunces font-semibold text-base text-navy-ink truncate">
                            {file.title}
                          </p>
                          <p className="text-xs text-[#6B5F4B] truncate tabular-nums mt-0.5">
                            {[subject?.name, unit?.title, `Opened ${formatShortDate(viewedAt)}`]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-cobalt shrink-0">Open →</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* 4. My Classes: 3D Books on a Wooden Shelf */}
        <section id="my-bookshelf" aria-labelledby="classes-heading" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 id="classes-heading" className="font-fraunces text-2xl sm:text-[26px] font-semibold text-navy-ink">
                Class Bookshelf
              </h2>
              <p className="text-xs sm:text-sm text-[#6B5F4B] mt-0.5">
                Hover a book to slide it out, or click to peek inside its subjects and notes.
              </p>
            </div>
            {(isAdmin || classes.length === 0) ? (
              <button
                type="button"
                onClick={() => navigate({ page: 'join' })}
                className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white text-sm font-semibold text-navy-ink inline-flex items-center gap-2 self-start sm:self-auto transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4 text-cobalt" aria-hidden="true" />
                <span>{classes.length === 0 ? 'Join your class' : 'Join pass'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate({ page: 'join' })}
                className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white text-xs sm:text-sm font-semibold text-[#5A5243] inline-flex items-center gap-2 self-start sm:self-auto transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Class Pass · 1 Class Active</span>
              </button>
            )}
          </div>

          {classes.length === 0 ? (
            <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-10 text-center space-y-4">
              <h3 className="font-fraunces text-xl font-semibold text-navy-ink">
                {isAdmin ? 'No classes created yet' : "You haven't joined any classes yet"}
              </h3>
              <p className="text-base text-[#5A5243] max-w-md mx-auto">
                {isAdmin
                  ? 'Open Teacher Portal to create classes or manage class codes.'
                  : 'Ask your teacher for your class code and enter it to place your class book on this shelf.'}
              </p>
              <button
                type="button"
                onClick={() => navigate(isAdmin ? { page: 'admin-classes' } : { page: 'join' })}
                className="min-h-11 px-6 rounded-xl bg-cobalt hover:bg-light-on-primary-container text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {isAdmin ? 'Manage Class Codes' : 'Join a Class'}
              </button>
            </div>
          ) : (
            <div>
              <div
                className={`grid gap-6 sm:gap-8 px-3 sm:px-8 pt-3 ${
                  classes.length === 1
                    ? 'grid-cols-1 max-w-md mx-auto'
                    : classes.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto'
                    : 'grid-cols-1 sm:grid-cols-3'
                }`}
              >
                {classes.map((cls, idx) => {
                  const style = BOOK_SHELF_COLORS[(cls.position ?? idx) % BOOK_SHELF_COLORS.length];
                  const detail = classDetailsMap.get(cls.id) || {
                    subjects: [],
                    files: [],
                    notices: [],
                  };
                  const isSelected = selectedBookId === cls.id;

                  return (
                    <button
                      key={cls.id}
                      type="button"
                      aria-expanded={isSelected}
                      data-selected={isSelected ? 'true' : 'false'}
                      onClick={() =>
                        setSelectedBookId((prev) => (prev === cls.id ? null : cls.id))
                      }
                      className={`shelf-book-3d ${style.cover} ${style.border} border rounded-r-xl rounded-l-md p-5 pl-7 pt-6 min-h-[204px] text-left flex flex-col justify-between cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt`}
                    >
                      <span
                        aria-hidden="true"
                        className={`inline-block self-start px-2 py-0.5 rounded text-[11px] font-semibold ${style.band} ${style.titleColor}`}
                      >
                        {isSelected ? 'Open Book' : `Shelf 0${idx + 1}`}
                      </span>

                      <div className="space-y-1.5 my-3">
                        <h3 className={`font-fraunces text-[21px] font-semibold leading-tight ${style.titleColor}`}>
                          {cls.name}
                        </h3>
                        <p className={`text-xs tabular-nums ${style.metaColor}`}>
                          {detail.subjects.length} {detail.subjects.length === 1 ? 'Subject' : 'Subjects'} ·{' '}
                          {detail.files.length} {detail.files.length === 1 ? 'Note' : 'Notes'} ·{' '}
                          {detail.notices.length} {detail.notices.length === 1 ? 'Notice' : 'Notices'}
                        </p>
                        {!isAdmin && detail.files.length > 0 && (() => {
                          const done = detail.files.filter((f) => reviewedIds.has(f.id)).length;
                          const pct = Math.round((done / detail.files.length) * 100);
                          return (
                            <div className="pt-1.5 space-y-1">
                              <div className="h-1.5 rounded-full bg-white/25 overflow-hidden">
                                <div
                                  className="h-full w-full rounded-full bg-[#FEF1B3] origin-left transition-transform duration-150"
                                  style={{ transform: `scaleX(${pct / 100})` }}
                                />
                              </div>
                              <p className={`text-[11px] font-medium tabular-nums ${style.metaColor}`}>
                                {done}/{detail.files.length} notes reviewed
                              </p>
                            </div>
                          );
                        })()}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/20 text-xs font-semibold">
                        <span className={style.titleColor}>
                          {isSelected ? 'Hide details' : 'Open book →'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <WoodenShelfPlank />
            </div>
          )}

          {/* Opened Class Book Spread */}
          {selectedBookClass && (() => {
            const detail = classDetailsMap.get(selectedBookClass.id) || {
              subjects: [],
              files: [],
              notices: [],
            };

            return (
              <div className="cs-page-turn bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E5DEC9]">
                  <div>
                    <h3 className="font-fraunces text-2xl font-semibold text-navy-ink">
                      {selectedBookClass.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#6B5F4B] tabular-nums mt-0.5">
                      {detail.subjects.length} subjects · {detail.files.length} study notes · {detail.notices.length} notices
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'subjects', classId: selectedBookClass.id })}
                      className="min-h-9 px-4 rounded-lg bg-cobalt hover:bg-light-on-primary-container text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Enter Shelf</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'notices', classId: selectedBookClass.id })}
                      className="min-h-9 px-3.5 rounded-lg border border-[#DFD5C0] bg-white hover:bg-[#F6F1E4] text-xs font-semibold text-navy-ink cursor-pointer"
                    >
                      Notices ({detail.notices.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedBookId(null)}
                      aria-label="Close book"
                      className="min-h-9 px-3 rounded-lg border border-[#DFD5C0] bg-white hover:bg-[#F6F1E4] text-xs font-semibold text-[#5A5243] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Close</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-0 md:divide-x md:divide-[#E5DEC9]">
                  <div className="md:pr-6 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-fraunces text-base font-semibold text-navy-ink">
                        Subjects in {selectedBookClass.name}
                      </h4>
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'subjects', classId: selectedBookClass.id })}
                        className="text-xs font-semibold text-cobalt hover:underline cursor-pointer"
                      >
                        All subjects →
                      </button>
                    </div>
                    {detail.subjects.length === 0 ? (
                      <p className="text-sm text-[#6B5F4B]">No subjects published yet.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {detail.subjects.slice(0, 6).map((subj) => (
                          <li key={subj.id}>
                            <button
                              type="button"
                              onClick={() => navigate({ page: 'subject', subjectId: subj.id })}
                              className="w-full text-left py-1.5 px-2.5 -mx-2.5 rounded-lg hover:bg-[#F6F1E4] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                            >
                              <span className="text-sm font-medium text-navy-ink truncate">
                                {subj.name}
                              </span>
                              <span className="text-xs text-[#6B5F4B] tabular-nums shrink-0">
                                {unitCountBySubject.get(subj.id) || 0} units →
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="md:pl-6 space-y-3">
                    <h4 className="font-fraunces text-base font-semibold text-navy-ink">
                      Latest Study Notes
                    </h4>
                    {detail.files.length === 0 ? (
                      <p className="text-sm text-[#6B5F4B]">No study notes shared yet.</p>
                    ) : (
                      <ul className="space-y-2">
                        {detail.files.slice(0, 5).map((file) => {
                          const unit = unitMap.get(file.unit_id);
                          return (
                            <li
                              key={file.id}
                              className="flex items-center justify-between gap-3 py-1"
                            >
                              <button
                                type="button"
                                onClick={() => navigate({ page: 'file', fileId: file.id })}
                                className="min-w-0 flex-1 text-left flex items-center gap-2 hover:text-cobalt transition-colors cursor-pointer"
                              >
                                {!isAdmin && reviewedIds.has(file.id) && (
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 text-[#0B7A65] shrink-0"
                                    aria-label="Reviewed"
                                  />
                                )}
                                <span className="text-sm font-medium text-navy-ink truncate">
                                  {file.title}
                                </span>
                                {unit && (
                                  <span className="text-[11px] font-semibold text-[#7A5B14] bg-[#FDE68A]/70 px-1.5 py-0.5 rounded shrink-0">
                                    {unit.title}
                                  </span>
                                )}
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => navigate({ page: 'file', fileId: file.id })}
                                  className="px-2 py-1 rounded border border-[#DFD5C0] bg-white hover:bg-[#F6F1E4] text-xs font-semibold text-navy-ink cursor-pointer"
                                  aria-label={`View ${file.title}`}
                                >
                                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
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
                                  className="px-2 py-1 rounded bg-cobalt text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                                  aria-label={`Download ${file.title}`}
                                >
                                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </section>

        {/* 5. Recent Notes as Fanned Paper Sheets (-> simple list on phones) */}
        <section aria-labelledby="recent-heading" className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 id="recent-heading" className="font-fraunces text-2xl sm:text-[26px] font-semibold text-navy-ink">
                Recent Notes
              </h2>
              <p className="text-xs sm:text-sm text-[#6B5F4B] mt-0.5">
                Fresh sheets placed on your desk with semester and unit highlighted
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <AnimatedSegmentedTabs
                ariaLabel="Filter recent notes by file type"
                value={recentTypeFilter}
                onChange={setRecentTypeFilter}
                options={[
                  { key: 'ALL', label: 'All' },
                  { key: 'PDF', label: 'PDF' },
                  { key: 'DOCX', label: 'Word' },
                  { key: 'PPT', label: 'Slides' },
                  { key: 'SHEET', label: 'Sheets' },
                  { key: 'IMG', label: 'Images' },
                ]}
              />
              <button
                type="button"
                onClick={() => navigate({ page: 'search' })}
                className="text-sm font-semibold text-cobalt hover:underline whitespace-nowrap cursor-pointer"
              >
                Browse all files →
              </button>
            </div>
          </div>

          {downloadError && (
            <div
              role="alert"
              className="rounded-xl bg-light-error-container border border-light-error/30 p-4 text-sm text-light-on-error-container"
            >
              {downloadError}
            </div>
          )}

          {recentFiles.length === 0 ? (
            <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-8 text-center text-[#5A5243]">
              {files.length === 0
                ? 'No published study materials yet in your joined classes.'
                : `No ${recentTypeFilter} files found in your recent notes.`}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {recentFiles.map((file, idx) => {
                const unit = unitMap.get(file.unit_id);
                const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
                const cls = subject ? classMap.get(subject.class_id) : undefined;

                return (
                  <PaperNoteSheetCard
                    key={file.id}
                    index={idx}
                    title={file.title}
                    mimeType={file.mime_type}
                    path={file.path}
                    sizeBytes={file.size_bytes}
                    createdAt={file.created_at}
                    classNameLabel={cls?.name}
                    unitTitle={unit?.title}
                    subjectName={subject?.name}
                    pinned={file.pinned}
                    reviewed={!isAdmin && reviewedIds.has(file.id)}
                    downloading={downloadingId === file.id}
                    onView={() => navigate({ page: 'file', fileId: file.id })}
                    onDownload={() =>
                      void handleDownload(file.id, file.path, file.title, file.mime_type)
                    }
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* 6. Subjects as Layered Index Tabs */}
        {subjects.length > 0 && (
          <section aria-labelledby="subjects-heading" className="space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 id="subjects-heading" className="font-fraunces text-2xl sm:text-[26px] font-semibold text-navy-ink">
                  Subjects Index
                </h2>
                <p className="text-xs sm:text-sm text-[#6B5F4B] mt-0.5">
                  Open any subject tab folder to view unit-by-unit materials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate({ page: 'subjects' })}
                className="text-sm font-semibold text-cobalt hover:underline whitespace-nowrap cursor-pointer"
              >
                All subjects →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
              {subjects.slice(0, 8).map((subject, idx) => {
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
          </section>
        )}
      </PageTransition>
    </main>
  );
}
