import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  Copy,
  Eye,
  FileUp,
  FolderOpen,
  Lock,
  Plus,
  Presentation,
  RefreshCw,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { AppRoute } from '@/src/components/Navbar';
import { useAdminMemberships, useLibraryData } from '@/src/hooks/useLibraryData';
import { queueFilesForUpload } from '@/src/lib/pendingUploadQueue';
import {
  formatBytes,
  formatDateTime,
  formatShortDate,
  getFileKind,
  isPresentationSupported,
  UPLOAD_ACCEPT_ATTR,
  validateUploadFile,
} from '@/src/lib/theme';
import { PageTransition, SkeletonCards, SkeletonRow } from '@/src/components/MotionPrimitives';
import {
  BOOK_SHELF_COLORS,
  DeskStillLifeIllustration,
  WoodenShelfPlank,
} from '@/src/components/StudyDeskUI';
import { FileTypeIcon } from '@/src/components/FileTypeIcon';
import { useToast } from '@/src/components/ToastProvider';

function summarizeFileFormats(fileList: Array<{ mime_type: string; path: string }>) {
  let pdf = 0;
  let word = 0;
  let slides = 0;
  let sheets = 0;
  let images = 0;
  for (const f of fileList) {
    const kind = getFileKind(f.mime_type, f.path);
    if (kind === 'PDF') pdf += 1;
    else if (kind === 'DOC' || kind === 'DOCX') word += 1;
    else if (kind === 'PPT' || kind === 'PPTX') slides += 1;
    else if (kind === 'XLS' || kind === 'XLSX' || kind === 'CSV') sheets += 1;
    else if (kind === 'JPG' || kind === 'PNG') images += 1;
  }
  return [
    { label: 'PDF', count: pdf },
    { label: 'Slides', count: slides },
    { label: 'Word', count: word },
    { label: 'Sheets', count: sheets },
    { label: 'Images', count: images },
  ].filter((item) => item.count > 0);
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning, Ma'am";
  if (hour < 17) return "Good afternoon, Ma'am";
  return "Good evening, Ma'am";
}

function formatTodayLabel(): string {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function TeacherDashboardPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { classes, classCodes, subjects, units, files, notices, loading, error, reload } =
    useLibraryData(true);
  const { memberships } = useAdminMemberships();
  const { showToast } = useToast();
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [copiedClassId, setCopiedClassId] = useState<string | null>(null);
  const [folderDragging, setFolderDragging] = useState(false);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const codeMap = useMemo(() => new Map(classCodes.map((cc) => [cc.class_id, cc])), [classCodes]);

  const publishedCount = useMemo(
    () => files.filter((f) => f.status === 'published' && !f.hidden).length,
    [files]
  );
  const draftOrHiddenCount = useMemo(
    () => files.filter((f) => f.status !== 'published' || f.hidden).length,
    [files]
  );

  const classDetailsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        subjects: typeof subjects;
        files: typeof files;
        notices: typeof notices;
        activeStudents: typeof memberships;
      }
    >();
    for (const c of classes) {
      map.set(c.id, { subjects: [], files: [], notices: [], activeStudents: [] });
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
    for (const m of memberships) {
      if (!m.removed) {
        map.get(m.class_id)?.activeStudents.push(m);
      }
    }
    return map;
  }, [classes, subjects, files, notices, memberships, unitMap, subjectMap]);

  const unitCountBySubject = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of units) {
      map.set(u.subject_id, (map.get(u.subject_id) || 0) + 1);
    }
    return map;
  }, [units]);

  const fileCountBySubject = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of files) {
      const unit = unitMap.get(f.unit_id);
      if (unit) {
        map.set(unit.subject_id, (map.get(unit.subject_id) || 0) + 1);
      }
    }
    return map;
  }, [files, unitMap]);

  const recentUploads = useMemo(() => files.slice(0, 6), [files]);
  const recentNotices = useMemo(() => notices.slice(0, 4), [notices]);
  const formatMix = useMemo(() => summarizeFileFormats(files), [files]);
  const activeStudentsCount = useMemo(
    () => memberships.filter((m) => !m.removed).length,
    [memberships]
  );
  const recentStudentJoins = useMemo(
    () => memberships.filter((m) => !m.removed).slice(0, 5),
    [memberships]
  );

  const selectedBookClass = useMemo(
    () => classes.find((c) => c.id === selectedBookId) || null,
    [classes, selectedBookId]
  );

  const handleCopyCode = async (clsId: string, clsName: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedClassId(clsId);
      showToast(`Copied ${clsName} code: ${code}`);
      window.setTimeout(() => {
        setCopiedClassId((prev) => (prev === clsId ? null : prev));
      }, 1800);
    } catch {
      showToast('Could not copy to clipboard.', 'error');
    }
  };

  const handleIncomingFolderFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const validFiles: File[] = [];
    let firstError: string | null = null;
    for (const file of Array.from(fileList)) {
      const check = validateUploadFile(file);
      if (check.valid) {
        validFiles.push(file);
      } else if (!firstError) {
        firstError = check.error;
      }
    }
    if (firstError) {
      showToast(firstError, 'error');
    }
    const count = validFiles.length > 0 ? queueFilesForUpload(validFiles) : 0;
    if (count > 0) {
      showToast(`${count} ${count === 1 ? 'file' : 'files'} placed in upload folder.`);
      navigate({ page: 'admin-upload' });
    }
  };

  if (loading) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        <div className="h-36 rounded-2xl bg-[#FFFDF8] border border-[#DFD5C0]" />
        <SkeletonCards count={3} />
        <SkeletonRow count={3} />
      </main>
    );
  }

  if (error) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-light-error-container border border-light-error/30 rounded-2xl p-8 text-center space-y-3">
          <h1 className="font-fraunces text-2xl font-bold text-light-on-error-container">
            Could not load study desk
          </h1>
          <p className="text-base text-light-on-error-container">{error}</p>
          <button
            type="button"
            onClick={() => void reload()}
            className="min-h-10 px-5 rounded-xl bg-light-error text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </main>
    );
  }

  const indexMetrics: { label: string; value: number; target: AppRoute }[] = [
    { label: 'Classes', value: classes.length, target: { page: 'admin-classes' } },
    { label: 'Subjects', value: subjects.length, target: { page: 'admin-subjects' } },
    { label: 'Published Files', value: publishedCount, target: { page: 'admin-files' } },
    { label: 'Drafts & Hidden', value: draftOrHiddenCount, target: { page: 'admin-files' } },
    { label: 'Notices', value: notices.length, target: { page: 'admin-notices' } },
  ];

  const bookColors = BOOK_SHELF_COLORS;

  return (
    <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-11 space-y-12 sm:space-y-14">
      <PageTransition className="space-y-12 sm:space-y-14">
        {/* 1. Editorial Study Desk Greeting + Layered Desk Still-Life */}
        <header className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <p className="text-xs sm:text-sm font-medium text-[#6B5F4B] tracking-wide">
              {formatTodayLabel()} · Department of Information Technology
            </p>
            <h1 className="font-fraunces text-[34px] sm:text-[46px] leading-[1.08] font-semibold tracking-tight text-navy-ink text-balance">
              {getTimeGreeting()}
            </h1>
            <p className="text-[15px] sm:text-base text-[#4B4438] max-w-xl leading-relaxed">
              Your study desk is ready. Drop lecture notes straight into the folder, pin a class notice, or pull a book from the shelf to check codes and students.
            </p>
          </div>

          <div className="lg:col-span-5">
            <DeskStillLifeIllustration
              role="teacher"
              classes={classes}
              onNavigate={navigate}
            />
          </div>
        </header>

        {/* 2. Library Index Strip (Single refined catalog bar — NOT 5 stat boxes) */}
        <section aria-label="Library summary index">
          <div className="border-y border-[#D8CEB8] py-4 sm:py-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-y-5 sm:gap-y-0 lg:divide-x lg:divide-[#D8CEB8]">
              {indexMetrics.map((item, idx) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.target)}
                  className={`group text-left flex flex-col justify-between cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt rounded-lg py-1 ${
                    idx === 0 ? 'lg:pr-6' : 'lg:px-6'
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
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Desk Scene Quick Actions: 3 Distinct Handcrafted Layered Objects */}
        <section aria-labelledby="desk-actions-heading" className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="desk-actions-heading"
              className="font-fraunces text-2xl sm:text-[26px] font-semibold text-navy-ink"
            >
              On Your Desk
            </h2>
            <p className="text-xs sm:text-sm text-[#6B5F4B]">
              Drop files into the folder, peel a notice, or open your syllabus tabs
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-7 items-stretch">
            {/* Object 1 (5 cols): Large Open Manila Folder for Upload (real file drop!) */}
            <div
              data-dragging={folderDragging ? 'true' : 'false'}
              onDragOver={(e) => {
                e.preventDefault();
                setFolderDragging(true);
              }}
              onDragLeave={() => setFolderDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setFolderDragging(false);
                handleIncomingFolderFiles(e.dataTransfer.files);
              }}
              className="md:col-span-5 desk-folder-wrap relative pt-5 flex flex-col justify-end min-h-[244px]"
            >
              {/* Hidden file picker for direct choose-from-desk */}
              <input
                ref={folderInputRef}
                type="file"
                multiple
                accept={UPLOAD_ACCEPT_ATTR}
                onChange={(e) => {
                  handleIncomingFolderFiles(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />

              {/* Back Folder Tab */}
              <div
                aria-hidden="true"
                className="absolute top-0 left-5 h-7 w-36 rounded-t-lg bg-[#DEC07E] border border-b-0 border-[#C6A35B] px-3 flex items-center"
              >
                <span className="text-[11px] font-semibold text-[#5C4415] tracking-wide">
                  Upload Folder
                </span>
              </div>

              {/* Back Folder Body */}
              <div className="relative flex-1 rounded-xl rounded-tl-md bg-[#E5C98B] border border-[#C6A35B] pt-4 px-4 pb-0 flex flex-col justify-end shadow-sm">
                {/* Inner Crisp Cream Paper Sheet peeking out */}
                <div
                  className={`desk-folder-sheet rounded-t-lg border px-4 py-3.5 shadow-xs ${
                    folderDragging
                      ? 'bg-[#EBF0FD] border-cobalt'
                      : 'bg-[#FFFDF8] border-[#DED3BA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-[#DFD5C0]">
                    <span className="text-xs font-semibold text-cobalt inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {folderDragging ? 'Release to queue files' : 'Drop notes, slides, sheets or images'}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-[#6B5F4B] tabular-nums">
                      {files.length} stored
                    </span>
                  </div>
                  <p className="text-xs text-[#6B5F4B] pt-2 leading-relaxed">
                    Drag files straight onto this sheet or pick from your computer.
                  </p>
                </div>

                {/* Front Manila Flap */}
                <div className="desk-folder-flap -mx-4 mt-1 rounded-b-xl rounded-t-md bg-gradient-to-b from-[#F2DBA6] to-[#E9CC89] border-t border-[#C9A75F] p-5 space-y-3">
                  <div>
                    <h3 className="font-fraunces text-[21px] font-semibold text-navy-ink">
                      Upload Study Material
                    </h3>
                    <p className="text-xs sm:text-sm text-[#574523] mt-0.5">
                      Add notes to any subject unit with live progress.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'admin-upload' })}
                      className="min-h-10 px-4 rounded-lg bg-cobalt hover:bg-light-on-primary-container text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FileUp className="w-4 h-4" aria-hidden="true" />
                      <span>Open Uploader</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => folderInputRef.current?.click()}
                      className="min-h-10 px-3.5 rounded-lg bg-[#FFFDF8] hover:bg-white border border-[#C6A35B] text-xs sm:text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FolderOpen className="w-4 h-4 text-[#7D5A18]" aria-hidden="true" />
                      <span>Pick Files</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Object 2 (4 cols): Pinned Sticky Note for Write Notice */}
            <div className="md:col-span-4 pt-2 flex">
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-notices' })}
                className="desk-sticky-note relative w-full text-left rounded-sm bg-[#FEF1B3] border border-[#E6CF73] p-6 pt-8 flex flex-col justify-between min-h-[228px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt group"
              >
                {/* Adhesive top strip */}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-5 bg-[#F8E284]/75 border-b border-[#EAD271]/60"
                />
                {/* Red pushpin at top center */}
                <span
                  aria-hidden="true"
                  className="absolute -top-2 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#C4321C] border-2 border-[#8F2211] shadow-sm flex items-center justify-center"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white/75" />
                </span>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#7A5B14] inline-flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Class Noticeboard</span>
                  </p>
                  <h3 className="font-fraunces text-[22px] font-semibold text-navy-ink leading-snug">
                    Write Notice
                  </h3>
                  <p className="text-sm text-[#57461C] leading-relaxed">
                    Pin exam timetables, lab reminders, or urgent updates for any class.
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 text-sm font-semibold text-navy-ink">
                  <span className="inline-flex items-center gap-1.5 group-hover:text-cobalt transition-colors">
                    <span>Pin a notice</span>
                    <ArrowRight
                      className="w-4 h-4 transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="font-mono text-xs text-[#7A5B14] tabular-nums">
                    {notices.length} active
                  </span>
                </div>

                {/* Peeling Bottom-Right Corner */}
                <span
                  aria-hidden="true"
                  className="desk-sticky-peel absolute bottom-0 right-0 w-7 h-7 bg-gradient-to-tl from-[#E2C863] via-[#F7DF84] to-[#FEF7D4] border-t border-l border-[#DFC460] rounded-tl-md"
                />
              </button>
            </div>

            {/* Object 3 (3 cols): Stack of Index Tabs for Subjects & Units */}
            <div className="md:col-span-3 pt-4 flex">
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-subjects' })}
                className="desk-index-stack relative w-full text-left flex flex-col justify-end min-h-[220px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt group"
              >
                {/* Back Index Card 1 (Coral tab) */}
                <div
                  aria-hidden="true"
                  className="desk-index-back-1 absolute inset-x-2 -top-3 bottom-4 rounded-xl bg-[#FFF6F3] border border-[#E7C2B8]"
                >
                  <span className="absolute -top-3.5 right-4 h-4 px-2.5 rounded-t-md bg-[#FF6B4A] text-[10px] font-semibold text-white flex items-center">
                    Units
                  </span>
                </div>

                {/* Back Index Card 2 (Teal tab) */}
                <div
                  aria-hidden="true"
                  className="desk-index-back-2 absolute inset-x-1 -top-1.5 bottom-2 rounded-xl bg-[#F2FBF8] border border-[#B5DDD2]"
                >
                  <span className="absolute -top-3.5 left-24 h-4 px-2.5 rounded-t-md bg-[#0FA68A] text-[10px] font-semibold text-white flex items-center">
                    Order
                  </span>
                </div>

                {/* Front Main Index Card (Cobalt tab) */}
                <div className="desk-index-front relative w-full h-full rounded-xl bg-[#FFFDF8] border border-[#D4CBB6] p-5 pt-6 flex flex-col justify-between shadow-sm">
                  <span
                    aria-hidden="true"
                    className="absolute -top-4 left-4 h-4 px-3 rounded-t-md bg-cobalt text-[10px] font-semibold text-white flex items-center"
                  >
                    Syllabus
                  </span>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-cobalt inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Curriculum</span>
                    </p>
                    <h3 className="font-fraunces text-[21px] font-semibold text-navy-ink leading-snug">
                      Subjects &amp; Units
                    </h3>
                    <p className="text-xs sm:text-sm text-[#5A5243] leading-relaxed">
                      Add subjects or arrange unit order across classes.
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-dashed border-[#DFD5C0] flex items-center justify-between gap-2 text-xs font-semibold text-navy-ink">
                    <span className="tabular-nums text-[#6B5F4B]">
                      {subjects.length} subj · {units.length} units
                    </span>
                    <ArrowRight
                      className="w-4 h-4 text-cobalt transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* 4. Class Overview: Wooden Bookshelf with 3D Hardcover Books (One Per Class) */}
        {classes.length > 0 && (
          <section aria-labelledby="bookshelf-heading" className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2
                  id="bookshelf-heading"
                  className="font-fraunces text-2xl sm:text-[26px] font-semibold text-navy-ink"
                >
                  Class Bookshelf
                </h2>
                <p className="text-xs sm:text-sm text-[#6B5F4B] mt-0.5">
                  Hover a volume to slide it forward. Click any book to open its subjects, files, students &amp; class code.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-classes' })}
                className="text-sm font-semibold text-cobalt hover:underline whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                Manage codes &amp; students →
              </button>
            </div>

            {/* Books standing on wooden shelf plank */}
            <div>
              <div className="shelf-book-stage grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8 px-3 sm:px-8 pt-3">
                {classes.map((cls, idx) => {
                  const style = bookColors[(cls.position ?? idx) % bookColors.length];
                  const cc = codeMap.get(cls.id);
                  const joiningEnabled = cc?.joining_enabled ?? true;
                  const detail = classDetailsMap.get(cls.id) || {
                    subjects: [],
                    files: [],
                    notices: [],
                    activeStudents: [],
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
                      className={`shelf-book-3d ${style.cover} ${style.border} border rounded-r-xl rounded-l-md p-5 pl-7 pt-6 min-h-[210px] text-left flex flex-col justify-between cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt`}
                    >
                      {/* Top gold/ribbon bookmark tab */}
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
                          {detail.files.length} {detail.files.length === 1 ? 'File' : 'Files'} ·{' '}
                          {detail.activeStudents.length}{' '}
                          {detail.activeStudents.length === 1 ? 'Student' : 'Students'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/20">
                        <span className={`font-mono text-xs font-semibold tracking-wider ${style.titleColor}`}>
                          {cc?.code || '—'}
                        </span>
                        {joiningEnabled ? (
                          <span className="px-2 py-0.5 rounded bg-white/90 text-[#085446] text-[11px] font-semibold whitespace-nowrap">
                            Joining On
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-[#FFEAE5] border border-[#C4321C]/40 text-[#C4321C] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            <span>Joining Off</span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Wooden Shelf Plank */}
              <WoodenShelfPlank />
            </div>

            {/* Opened Book Ledger Panel (shows real subjects, files, students & class code) */}
            {selectedBookClass && (() => {
              const cc = codeMap.get(selectedBookClass.id);
              const joiningEnabled = cc?.joining_enabled ?? true;
              const code = cc?.code || '—';
              const detail = classDetailsMap.get(selectedBookClass.id) || {
                subjects: [],
                files: [],
                notices: [],
                activeStudents: [],
              };

              return (
                <div className="cs-page-turn bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
                  {/* Open Book Top Ledger Header */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E5DEC9]">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="font-fraunces text-2xl font-semibold text-navy-ink">
                          {selectedBookClass.name}
                        </h3>
                        {joiningEnabled ? (
                          <span className="px-2.5 py-0.5 rounded-md bg-light-secondary-container text-light-on-secondary-container text-xs font-semibold">
                            Joining On
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-md bg-light-error-container border border-light-error/35 text-light-on-error-container text-xs font-semibold inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            <span>Joining Off</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-[#6B5F4B] tabular-nums">
                        {detail.subjects.length} subjects · {detail.files.length} study files ·{' '}
                        {detail.activeStudents.length} active students · {detail.notices.length} notices
                      </p>
                      {detail.files.length > 0 && (() => {
                        const clsMix = summarizeFileFormats(detail.files);
                        return clsMix.length > 0 ? (
                          <p className="text-[11px] font-medium text-[#7A6B52] tabular-nums">
                            Shelf mix:{' '}
                            {clsMix.map((m) => `${m.count} ${m.label}`).join(' · ')}
                          </p>
                        ) : null;
                      })()}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#F6F1E4] border border-[#DFD5C0]">
                        <span className="text-xs font-medium text-[#6B5F4B]">Class Code</span>
                        <span className="font-mono text-base font-semibold text-navy-ink tracking-wider">
                          {code}
                        </span>
                        {cc && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyCode(
                                selectedBookClass.id,
                                selectedBookClass.name,
                                code
                              )
                            }
                            className="min-h-8 px-2.5 rounded-lg bg-cobalt hover:bg-light-on-primary-container text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedClassId === selectedBookClass.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate({ page: 'admin-notices' })}
                        className="min-h-9 px-3 rounded-lg border border-[#DFD5C0] bg-white hover:bg-[#F6F1E4] text-xs font-semibold text-navy-ink inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Bell className="w-3.5 h-3.5 text-[#925400]" aria-hidden="true" />
                        <span>Post Notice</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          navigate({ page: 'admin-class', classId: selectedBookClass.id })
                        }
                        className="min-h-9 px-3 rounded-lg bg-navy-ink hover:bg-[#1E293B] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <span>Open Class Page</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedBookId(null)}
                        aria-label="Close book details"
                        className="min-h-9 px-3 rounded-lg border border-[#DFD5C0] bg-white hover:bg-[#F6F1E4] text-xs font-semibold text-[#5A5243] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Close</span>
                      </button>
                    </div>
                  </div>

                  {/* Three-Column Spread: Subjects | Files | Students */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-0 md:divide-x md:divide-[#E5DEC9]">
                    {/* Column 1: Subjects */}
                    <div className="md:pr-6 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-fraunces text-base font-semibold text-navy-ink">
                          Subjects
                        </h4>
                        <button
                          type="button"
                          onClick={() =>
                            navigate({ page: 'subjects', classId: selectedBookClass.id })
                          }
                          className="text-xs font-semibold text-cobalt hover:underline cursor-pointer"
                        >
                          View shelf →
                        </button>
                      </div>
                      {detail.subjects.length === 0 ? (
                        <p className="text-sm text-[#6B5F4B]">No subjects added yet.</p>
                      ) : (
                        <ul className="space-y-2">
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
                                  {unitCountBySubject.get(subj.id) || 0}u ·{' '}
                                  {fileCountBySubject.get(subj.id) || 0}f
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Column 2: Files */}
                    <div className="md:px-6 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-fraunces text-base font-semibold text-navy-ink">
                          Latest Files
                        </h4>
                        <button
                          type="button"
                          onClick={() => navigate({ page: 'admin-upload' })}
                          className="text-xs font-semibold text-cobalt hover:underline cursor-pointer"
                        >
                          Upload note →
                        </button>
                      </div>
                      {detail.files.length === 0 ? (
                        <p className="text-sm text-[#6B5F4B]">No study files uploaded yet.</p>
                      ) : (
                        <ul className="space-y-2">
                          {detail.files.slice(0, 5).map((file) => {
                            const unit = unitMap.get(file.unit_id);
                            return (
                              <li key={file.id}>
                                <button
                                  type="button"
                                  onClick={() => navigate({ page: 'file', fileId: file.id })}
                                  className="w-full text-left py-1.5 px-2.5 -mx-2.5 rounded-lg hover:bg-[#F6F1E4] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                                >
                                  <span className="text-sm font-medium text-navy-ink truncate">
                                    {file.title}
                                  </span>
                                  {unit && (
                                    <span className="text-[11px] font-semibold text-[#7A5B14] bg-[#FDE68A]/70 px-1.5 py-0.5 rounded shrink-0">
                                      {unit.title}
                                    </span>
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    {/* Column 3: Students */}
                    <div className="md:pl-6 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-fraunces text-base font-semibold text-navy-ink inline-flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-cobalt" aria-hidden="true" />
                          <span>Enrolled Students</span>
                        </h4>
                        <button
                          type="button"
                          onClick={() => navigate({ page: 'admin-classes' })}
                          className="text-xs font-semibold text-cobalt hover:underline cursor-pointer"
                        >
                          Manage →
                        </button>
                      </div>
                      {detail.activeStudents.length === 0 ? (
                        <p className="text-sm text-[#6B5F4B]">
                          No active students have joined {selectedBookClass.name} yet.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          <p className="text-sm font-medium text-navy-ink tabular-nums">
                            {detail.activeStudents.length} active{' '}
                            {detail.activeStudents.length === 1 ? 'student' : 'students'}
                          </p>
                          <ul className="space-y-1 text-sm text-[#5A5243]">
                            {detail.activeStudents.slice(0, 4).map((st) => (
                              <li key={st.user_id} className="truncate">
                                {st.full_name || 'Student'}
                              </li>
                            ))}
                            {detail.activeStudents.length > 4 && (
                              <li className="text-xs text-[#6B5F4B]">
                                +{detail.activeStudents.length - 4} more on roster
                              </li>
                            )}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>
        )}

        {/* 5. Recent Uploads (Neat Fan of Paper Sheets -> Simple List on Phones) + Notices */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Recent Uploads (8 cols) */}
          <div aria-labelledby="recent-uploads-heading" className="lg:col-span-8 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2
                  id="recent-uploads-heading"
                  className="font-fraunces text-2xl sm:text-[26px] font-semibold text-navy-ink"
                >
                  Recent Uploads
                </h2>
                <p className="text-xs sm:text-sm text-[#6B5F4B] mt-0.5">
                  Latest notes arranged on your desk with semester and unit marked
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-files' })}
                className="text-sm font-semibold text-cobalt hover:underline whitespace-nowrap cursor-pointer"
              >
                Manage all files →
              </button>
            </div>

            {formatMix.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pb-1">
                <span className="text-xs font-medium text-[#6B5F4B] mr-1">Library format mix:</span>
                {formatMix.map((entry) => (
                  <button
                    key={entry.label}
                    type="button"
                    onClick={() => navigate({ page: 'admin-files' })}
                    className="px-2.5 py-1 rounded-md bg-[#FAF6EC] hover:bg-[#F3EBD6] border border-[#DDD2BA] text-xs font-semibold text-navy-ink tabular-nums transition-colors cursor-pointer"
                  >
                    {entry.count} {entry.label}
                  </button>
                ))}
              </div>
            )}

            {recentUploads.length === 0 ? (
              <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-8 text-center space-y-3">
                <p className="text-base text-[#5A5243]">
                  No files uploaded yet. Drop a PDF, DOCX, or image into the folder above.
                </p>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'admin-upload' })}
                  className="min-h-10 px-4 rounded-xl bg-cobalt text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Upload Study File</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {recentUploads.map((file, idx) => {
                  const unit = unitMap.get(file.unit_id);
                  const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
                  const cls = subject ? classMap.get(subject.class_id) : undefined;
                  const kind = getFileKind(file.mime_type, file.path);
                  const boardReady = isPresentationSupported(kind);

                  return (
                    <article
                      key={file.id}
                      data-fan-idx={idx}
                      className="paper-fan-sheet bg-[#FFFDF9] border border-[#DDD2BA] rounded-xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <FileTypeIcon kind={kind} size="md" />
                          <div className="flex items-center gap-2">
                            {boardReady && (
                              <button
                                type="button"
                                onClick={() => navigate({ page: 'file', fileId: file.id })}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F5EFE0] hover:bg-[#ECE2CA] text-[11px] font-semibold text-navy-ink transition-colors cursor-pointer"
                                title="Open in viewer with Smart Board"
                              >
                                <Presentation className="w-3 h-3 text-cobalt" aria-hidden="true" />
                                <span>Board</span>
                              </button>
                            )}
                            <span
                              className={`text-xs font-semibold ${
                                file.hidden
                                  ? 'text-light-error'
                                  : file.status === 'published'
                                  ? 'text-light-secondary'
                                  : 'text-light-tertiary'
                              }`}
                            >
                              {file.hidden
                                ? 'Hidden'
                                : file.status === 'published'
                                ? 'Published'
                                : 'Draft'}
                            </span>
                          </div>
                        </div>

                        <div>
                          <button
                            type="button"
                            onClick={() => navigate({ page: 'file', fileId: file.id })}
                            className="font-fraunces font-semibold text-[18px] leading-snug text-navy-ink hover:text-cobalt text-left line-clamp-2 transition-colors cursor-pointer"
                          >
                            {file.title}
                          </button>

                          {/* Highlighted Sem & Unit */}
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs tabular-nums">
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
                              <span className="font-medium text-[#5A5243]">
                                {subject.name}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-dashed border-[#E3D9C3] flex items-center justify-between gap-2">
                        <span className="text-xs text-[#6B5F4B] tabular-nums truncate">
                          {formatBytes(file.size_bytes)} · {formatShortDate(file.created_at)}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => navigate({ page: 'file', fileId: file.id })}
                            className="min-h-8 px-2.5 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F6F1E4] text-xs font-semibold text-navy-ink inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate({ page: 'admin-files' })}
                            className="min-h-8 px-2.5 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F6F1E4] text-xs font-semibold text-navy-ink cursor-pointer"
                          >
                            Manage
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notices Pad + Recent Student Joins Slip (4 cols) */}
          <div aria-labelledby="desk-notices-heading" className="lg:col-span-4 space-y-8">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="desk-notices-heading"
                  className="font-fraunces text-2xl sm:text-[26px] font-semibold text-navy-ink"
                >
                  Notices Pad
                </h2>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'admin-notices' })}
                  className="text-sm font-semibold text-cobalt hover:underline whitespace-nowrap cursor-pointer"
                >
                  Manage →
                </button>
              </div>

              {recentNotices.length === 0 ? (
                <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 text-center space-y-3">
                  <p className="text-sm text-[#5A5243]">
                    No notices posted yet. Pin an exam or lab update for your classes.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'admin-notices' })}
                    className="min-h-10 px-4 rounded-xl bg-cobalt text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Post Notice</span>
                  </button>
                </div>
              ) : (
                <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl divide-y divide-[#E7DEC9] overflow-hidden shadow-xs">
                  {recentNotices.map((notice) => {
                    const cls = classMap.get(notice.class_id);
                    return (
                      <div
                        key={notice.id}
                        className={`p-4 space-y-1.5 ${
                          notice.urgent ? 'bg-[#FFEAE5]/45' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`font-semibold ${
                              notice.urgent ? 'text-light-error' : 'text-cobalt'
                            }`}
                          >
                            {notice.urgent ? 'Urgent · ' : ''}
                            {cls?.name || 'Class'}
                          </span>
                          <time className="font-mono text-[11px] text-[#6B5F4B] tabular-nums">
                            {formatDateTime(notice.created_at)}
                          </time>
                        </div>
                        <h3 className="font-fraunces font-semibold text-base text-navy-ink truncate">
                          {notice.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#5A5243] line-clamp-2 leading-relaxed">
                          {notice.body}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Classroom Roster Slip */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-fraunces text-xl font-semibold text-navy-ink inline-flex items-center gap-2">
                  <Users className="w-4 h-4 text-cobalt" aria-hidden="true" />
                  <span>Recent Joins ({activeStudentsCount})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'admin-classes' })}
                  className="text-sm font-semibold text-cobalt hover:underline whitespace-nowrap cursor-pointer"
                >
                  Roster →
                </button>
              </div>

              {recentStudentJoins.length === 0 ? (
                <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-5 text-sm text-[#5A5243]">
                  Students who join using a class code will appear here.
                </div>
              ) : (
                <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl divide-y divide-dashed divide-[#E3D9C3] overflow-hidden shadow-xs">
                  {recentStudentJoins.map((m) => {
                    const cls = classMap.get(m.class_id);
                    return (
                      <div
                        key={`${m.class_id}:${m.user_id}`}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-navy-ink truncate">
                            {m.full_name || m.email || 'Student'}
                          </p>
                          <p className="text-xs text-[#6B5F4B] truncate">
                            {cls?.name || 'Joined Class'}
                          </p>
                        </div>
                        <time className="font-mono text-[11px] text-[#6B5F4B] tabular-nums shrink-0">
                          {formatShortDate(m.joined_at)}
                        </time>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </PageTransition>
    </main>
  );
}
