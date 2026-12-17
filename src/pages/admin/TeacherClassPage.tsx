import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Check,
  Copy,
  Download,
  Eye,
  FileUp,
  FolderOpen,
  Lock,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import type { AppRoute } from '@/src/components/Navbar';
import { useAdminMemberships, useLibraryData } from '@/src/hooks/useLibraryData';
import { triggerSignedDownload } from '@/src/lib/supabase';
import {
  formatBytes,
  formatShortDate,
  getFileKind,
  toFriendlyError,
} from '@/src/lib/theme';
import { FileTypeIcon } from '@/src/components/FileTypeIcon';
import { PageTransition, SkeletonCards, SkeletonRow } from '@/src/components/MotionPrimitives';
import { BOOK_SHELF_COLORS, PinnedNoticeCard } from '@/src/components/StudyDeskUI';
import { useToast } from '@/src/components/ToastProvider';

export function TeacherClassPage({
  classId,
  navigate,
}: {
  classId: string;
  navigate: (next: AppRoute) => void;
}) {
  const { classes, classCodes, subjects, units, files, notices, loading, error, reload } =
    useLibraryData(true);
  const { memberships } = useAdminMemberships();
  const { showToast } = useToast();

  const [fileQuery, setFileQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const cls = useMemo(
    () => classes.find((c) => c.id === classId) || null,
    [classes, classId]
  );
  const classCodeRow = useMemo(
    () => classCodes.find((cc) => cc.class_id === classId) || null,
    [classCodes, classId]
  );

  const classSubjects = useMemo(
    () => subjects.filter((s) => s.class_id === classId),
    [subjects, classId]
  );

  const subjectMap = useMemo(
    () => new Map(classSubjects.map((s) => [s.id, s])),
    [classSubjects]
  );

  const classUnits = useMemo(
    () => units.filter((u) => subjectMap.has(u.subject_id)),
    [units, subjectMap]
  );

  const unitMap = useMemo(
    () => new Map(classUnits.map((u) => [u.id, u])),
    [classUnits]
  );

  const classFiles = useMemo(
    () => files.filter((f) => unitMap.has(f.unit_id)),
    [files, unitMap]
  );

  const filteredFiles = useMemo(() => {
    const q = fileQuery.trim().toLowerCase();
    if (!q) return classFiles;
    return classFiles.filter((f) => {
      const unit = unitMap.get(f.unit_id);
      const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
      return `${f.title} ${f.note || ''} ${unit?.title || ''} ${subject?.name || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [classFiles, fileQuery, unitMap, subjectMap]);

  const classNotices = useMemo(
    () => notices.filter((n) => n.class_id === classId),
    [notices, classId]
  );

  const activeStudents = useMemo(
    () => memberships.filter((m) => m.class_id === classId && !m.removed),
    [memberships, classId]
  );

  const handleCopyCode = async () => {
    if (!classCodeRow?.code) return;
    try {
      await navigator.clipboard.writeText(classCodeRow.code);
      setCopied(true);
      showToast(`Copied ${cls?.name || 'class'} code: ${classCodeRow.code}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Could not copy to clipboard.', 'error');
    }
  };

  const handleDownload = async (fileId: string, path: string, title: string, mimeType: string) => {
    setDownloadingId(fileId);
    try {
      await triggerSignedDownload(path, title, mimeType);
    } catch (err) {
      showToast(toFriendlyError(err, 'Download failed. Please try again.'), 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <SkeletonCards count={3} />
        <SkeletonRow count={4} />
      </main>
    );
  }

  if (error || !cls) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-fraunces text-2xl font-semibold text-navy-ink">
            {error ? 'Could not load class' : 'Class not found'}
          </h1>
          <p className="text-base text-[#5A5243]">
            {error || 'Select another class from your Teacher Dashboard.'}
          </p>
          <div className="flex items-center justify-center gap-3">
            {error && (
              <button
                type="button"
                onClick={() => void reload()}
                className="min-h-10 px-4 rounded-xl bg-light-error text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate({ page: 'admin' })}
              className="min-h-10 px-5 rounded-xl bg-cobalt text-white text-sm font-semibold cursor-pointer"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </main>
    );
  }

  const clsIdx = Math.max(0, classes.findIndex((c) => c.id === cls.id));
  const palette = BOOK_SHELF_COLORS[(cls.position ?? clsIdx) % BOOK_SHELF_COLORS.length];
  const joiningEnabled = classCodeRow?.joining_enabled ?? true;

  return (
    <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      <PageTransition className="space-y-10">
        {/* Top Breadcrumb + Quick Class Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate({ page: 'admin' })}
            className="text-sm font-semibold text-cobalt hover:underline inline-flex items-center gap-1.5 self-start cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Teacher Desk</span>
          </button>

          {classes.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5" role="navigation" aria-label="Switch class">
              {classes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate({ page: 'admin-class', classId: item.id })}
                  className={`min-h-9 px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    item.id === cls.id
                      ? 'bg-cobalt text-white border-cobalt'
                      : 'bg-[#FFFDF8] border-[#D8CEB8] text-navy-ink hover:bg-[#F5EFE0]'
                  }`}
                >
                  {item.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Class Book Header Ledger */}
        <section className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl overflow-hidden shadow-xs">
          <div className={`h-2.5 ${palette.band}`} />
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-fraunces text-[30px] sm:text-[36px] leading-tight font-semibold text-navy-ink">
                    {cls.name}
                  </h1>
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
                <p className="text-sm sm:text-base text-[#5A5243]">
                  Class overview for subjects, uploaded materials, notices, and joined students.
                </p>
              </div>

              {/* Class Code Box */}
              <div className="flex flex-wrap items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#FAF5E7] border border-[#DFD5C0] self-start lg:self-auto">
                <span className="text-xs font-medium text-[#6B5F4B]">Class Code</span>
                <span className="font-mono text-lg font-semibold text-navy-ink tracking-wider">
                  {classCodeRow?.code || '—'}
                </span>
                {classCodeRow?.code && (
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="min-h-8 px-2.5 rounded-lg bg-cobalt hover:bg-light-on-primary-container text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? (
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
            </div>

            {/* Catalog Summary Strip */}
            <div className="border-y border-[#E5DEC9] py-4 grid grid-cols-2 sm:grid-cols-5 gap-4 sm:divide-x sm:divide-[#E5DEC9]">
              {[
                { label: 'Subjects', value: classSubjects.length },
                { label: 'Units', value: classUnits.length },
                { label: 'Study Files', value: classFiles.length },
                { label: 'Notices', value: classNotices.length },
                { label: 'Students', value: activeStudents.length },
              ].map((stat, idx) => (
                <div key={stat.label} className={idx === 0 ? 'sm:pr-4' : 'sm:px-4'}>
                  <p className="text-xs font-medium text-[#6B5F4B]">{stat.label}</p>
                  <p className="font-fraunces text-2xl sm:text-3xl font-semibold text-navy-ink tabular-nums mt-0.5">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Quick Class Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-upload' })}
                className="min-h-10 px-4 rounded-xl bg-cobalt hover:bg-light-on-primary-container text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileUp className="w-4 h-4" aria-hidden="true" />
                <span>Upload File</span>
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-subjects' })}
                className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FAF5E7] hover:bg-[#EFE7D5] text-navy-ink text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-cobalt" aria-hidden="true" />
                <span>Subjects &amp; Units</span>
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-notices' })}
                className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FAF5E7] hover:bg-[#EFE7D5] text-navy-ink text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#925400]" aria-hidden="true" />
                <span>Post Notice</span>
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-classes' })}
                className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#FAF5E7] text-navy-ink text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#5A5243]" aria-hidden="true" />
                <span>Codes &amp; Roster</span>
              </button>
            </div>
          </div>
        </section>

        {/* Subjects & Units Breakdown */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-fraunces text-2xl font-semibold text-navy-ink">
              Subjects &amp; Units
            </h2>
            <button
              type="button"
              onClick={() => navigate({ page: 'admin-subjects' })}
              className="text-sm font-semibold text-cobalt hover:underline cursor-pointer"
            >
              Manage subjects →
            </button>
          </div>

          {classSubjects.length === 0 ? (
            <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-8 text-center text-sm text-[#5A5243]">
              No subjects added to {cls.name} yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {classSubjects.map((subject) => {
                const subUnits = classUnits.filter((u) => u.subject_id === subject.id);
                const subFilesCount = classFiles.filter((f) => {
                  const u = unitMap.get(f.unit_id);
                  return u?.subject_id === subject.id;
                }).length;

                return (
                  <article
                    key={subject.id}
                    className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-fraunces text-lg font-semibold text-navy-ink leading-snug">
                          {subject.name}
                        </h3>
                        <span className="font-mono text-xs text-[#6B5F4B] tabular-nums shrink-0">
                          {subFilesCount} {subFilesCount === 1 ? 'file' : 'files'}
                        </span>
                      </div>

                      {subUnits.length === 0 ? (
                        <p className="text-xs text-[#6B5F4B]">No units yet.</p>
                      ) : (
                        <ul className="space-y-1.5 border-t border-dashed border-[#DFD5C0] pt-2.5">
                          {subUnits.map((u) => {
                            const count = classFiles.filter((f) => f.unit_id === u.id).length;
                            return (
                              <li
                                key={u.id}
                                className="flex items-center justify-between gap-2 text-xs text-[#4B4438]"
                              >
                                <span className="inline-flex items-center gap-1.5 truncate">
                                  <FolderOpen className="w-3.5 h-3.5 text-cobalt shrink-0" aria-hidden="true" />
                                  <span className="truncate">{u.title}</span>
                                </span>
                                <span className="font-mono text-[11px] text-[#6B5F4B] tabular-nums shrink-0">
                                  {count}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate({ page: 'subject', subjectId: subject.id })}
                      className="min-h-9 px-3 rounded-lg border border-[#D8CEB8] bg-[#FAF5E7] hover:bg-[#EFE7D5] text-xs font-semibold text-navy-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Preview Subject Folder</span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Class Study Materials Ledger */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-fraunces text-2xl font-semibold text-navy-ink">
              Materials in {cls.name}
            </h2>
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-[#7D725D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={fileQuery}
                onChange={(e) => setFileQuery(e.target.value)}
                placeholder="Filter class files..."
                aria-label="Filter class files"
                className="cs-input w-full h-10 pl-9 pr-3 rounded-xl text-sm font-medium"
              />
            </div>
          </div>

          {filteredFiles.length === 0 ? (
            <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-8 text-center text-sm text-[#5A5243]">
              {fileQuery ? `No files match "${fileQuery}".` : `No files uploaded to ${cls.name} yet.`}
            </div>
          ) : (
            <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl divide-y divide-dashed divide-[#E2D8C2] shadow-xs overflow-hidden">
              {filteredFiles.map((file) => {
                const unit = unitMap.get(file.unit_id);
                const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
                const kind = getFileKind(file.mime_type, file.path);

                return (
                  <div
                    key={file.id}
                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF5E7]/60 transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      <FileTypeIcon kind={kind} size="md" />
                      <div className="min-w-0 space-y-1">
                        <button
                          type="button"
                          onClick={() => navigate({ page: 'file', fileId: file.id })}
                          className="font-fraunces text-base sm:text-lg font-semibold text-navy-ink hover:text-cobalt text-left truncate block max-w-full cursor-pointer"
                        >
                          {file.title}
                        </button>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5243] tabular-nums">
                          {subject?.name && <span className="font-medium text-navy-ink">{subject.name}</span>}
                          {unit?.title && (
                            <span className="font-semibold text-navy-ink bg-[#FDE68A]/75 px-1.5 py-0.5 rounded">
                              {unit.title}
                            </span>
                          )}
                          <span>{formatBytes(file.size_bytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatShortDate(file.created_at)}</span>
                          {(file.status !== 'published' || file.hidden) && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FFEAE5] text-[#8F2211] font-semibold">
                              {file.hidden ? 'Hidden' : 'Draft'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'file', fileId: file.id })}
                        className="min-h-9 px-3 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white text-xs font-semibold text-navy-ink inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open</span>
                      </button>
                      <button
                        type="button"
                        disabled={downloadingId === file.id}
                        onClick={() =>
                          void handleDownload(file.id, file.path, file.title, file.mime_type)
                        }
                        className="min-h-9 px-3 rounded-lg bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{downloadingId === file.id ? '...' : 'Save'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Notices & Enrolled Students Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-fraunces text-xl font-semibold text-navy-ink">
                Class Notices
              </h2>
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-notices' })}
                className="text-sm font-semibold text-cobalt hover:underline cursor-pointer"
              >
                Manage notices →
              </button>
            </div>

            {classNotices.length === 0 ? (
              <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 text-sm text-[#5A5243]">
                No notices posted for {cls.name} yet.
              </div>
            ) : (
              <div className="space-y-4">
                {classNotices.slice(0, 4).map((notice) => (
                  <PinnedNoticeCard
                    key={notice.id}
                    title={notice.title}
                    body={notice.body}
                    classNameLabel={cls.name}
                    timestamp={notice.created_at}
                    urgent={notice.urgent}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-fraunces text-xl font-semibold text-navy-ink">
                Enrolled Students ({activeStudents.length})
              </h2>
              <button
                type="button"
                onClick={() => navigate({ page: 'admin-classes' })}
                className="text-sm font-semibold text-cobalt hover:underline cursor-pointer"
              >
                Manage roster →
              </button>
            </div>

            {activeStudents.length === 0 ? (
              <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 text-sm text-[#5A5243]">
                No students have joined {cls.name} yet. Share code{' '}
                <span className="font-mono font-semibold text-navy-ink">
                  {classCodeRow?.code || '—'}
                </span>{' '}
                to let students join.
              </div>
            ) : (
              <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl divide-y divide-dashed divide-[#DFD5C0] shadow-xs">
                {activeStudents.slice(0, 12).map((student) => (
                  <div
                    key={`${student.class_id}_${student.user_id}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-navy-ink truncate">
                        {student.full_name || 'Student'}
                      </p>
                      <p className="text-xs text-[#6B5F4B] truncate">{student.email}</p>
                    </div>
                    <span className="font-mono text-xs text-[#6B5F4B] tabular-nums shrink-0">
                      {formatShortDate(student.joined_at)}
                    </span>
                  </div>
                ))}
                {activeStudents.length > 12 && (
                  <div className="px-5 py-3 text-xs text-[#6B5F4B] text-center">
                    +{activeStudents.length - 12} more students in Codes &amp; Roster
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </PageTransition>
    </main>
  );
}
