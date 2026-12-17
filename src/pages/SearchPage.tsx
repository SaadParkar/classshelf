import React, { useMemo, useState } from 'react';
import { Download, Eye, RefreshCw, Search } from 'lucide-react';
import type { AppRoute } from '@/src/components/Navbar';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import { triggerSignedDownload } from '@/src/lib/supabase';
import {
  formatBytes,
  formatShortDate,
  getFileKind,
  matchesFilterKind,
  toFriendlyError,
} from '@/src/lib/theme';
import {
  AnimatedSegmentedTabs,
  PageTransition,
  SkeletonRow,
} from '@/src/components/MotionPrimitives';
import { CustomSelect } from '@/src/components/CustomSelect';
import { FileTypeIcon } from '@/src/components/FileTypeIcon';
import { useToast } from '@/src/components/ToastProvider';
import { PinnedNoticeCard } from '@/src/components/StudyDeskUI';

export function SearchPage({
  initialQuery = '',
  navigate,
}: {
  initialQuery?: string;
  navigate: (next: AppRoute) => void;
}) {
  const { classes, subjects, units, files, notices, loading, error, reload } = useLibraryData(false);
  const { showToast } = useToast();

  const [query, setQuery] = useState(initialQuery);
  const [scope, setScope] = useState<'files' | 'notices'>('files');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const availableSubjects = useMemo(() => {
    if (classFilter === 'all') return subjects;
    return subjects.filter((s) => s.class_id === classFilter);
  }, [subjects, classFilter]);

  const fileResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((file) => {
      const unit = unitMap.get(file.unit_id);
      const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
      const cls = subject ? classMap.get(subject.class_id) : undefined;

      if (classFilter !== 'all' && cls?.id !== classFilter) return false;
      if (subjectFilter !== 'all' && subject?.id !== subjectFilter) return false;
      if (!matchesFilterKind(getFileKind(file.mime_type, file.path), typeFilter)) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        file.title,
        file.note || '',
        unit?.title || '',
        subject?.name || '',
        cls?.name || '',
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [files, query, classFilter, subjectFilter, typeFilter, unitMap, subjectMap, classMap]);

  const noticeResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notices.filter((notice) => {
      if (classFilter !== 'all' && notice.class_id !== classFilter) return false;
      if (!q) return true;
      const clsName = classMap.get(notice.class_id)?.name || '';
      return `${notice.title} ${notice.body} ${clsName}`.toLowerCase().includes(q);
    });
  }, [notices, query, classFilter, classMap]);

  const resetFilters = () => {
    setQuery('');
    setClassFilter('all');
    setSubjectFilter('all');
    setTypeFilter('all');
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

  return (
    <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-11 pb-24 md:pb-14 space-y-8">
      <PageTransition className="space-y-8">
        <section className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 space-y-5 shadow-xs relative z-20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h1 className="font-fraunces text-[28px] sm:text-[32px] leading-tight font-semibold text-navy-ink">
              Search Study Desk
            </h1>
            <div className="flex flex-wrap items-center gap-4">
              <AnimatedSegmentedTabs
                ariaLabel="Search scope"
                value={scope}
                onChange={setScope}
                options={[
                  { key: 'files', label: `Files (${fileResults.length})` },
                  { key: 'notices', label: `Notices (${noticeResults.length})` },
                ]}
              />
              {(query || classFilter !== 'all' || subjectFilter !== 'all' || typeFilter !== 'all') && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-sm font-semibold text-cobalt hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            <label htmlFor="search-query-input" className="sr-only">
              Search files and notices
            </label>
            <Search
              className="w-5 h-5 text-[#7D725D] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="search-query-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by topic, unit, subject, notice, or teacher's note..."
              className="cs-input w-full h-14 pl-12 pr-4 rounded-xl text-base sm:text-lg font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label
                htmlFor="filter-class-select"
                className="block text-xs font-semibold text-[#6B5F4B] mb-1.5"
              >
                Class
              </label>
              <CustomSelect
                id="filter-class-select"
                ariaLabel="Filter by class"
                value={classFilter}
                onChange={(val) => {
                  setClassFilter(val);
                  setSubjectFilter('all');
                }}
                options={[
                  { value: 'all', label: 'All Classes' },
                  ...classes.map((cls) => ({ value: cls.id, label: cls.name })),
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="filter-subject-select"
                className="block text-xs font-semibold text-[#6B5F4B] mb-1.5"
              >
                Subject
              </label>
              <CustomSelect
                id="filter-subject-select"
                ariaLabel="Filter by subject"
                value={subjectFilter}
                disabled={scope === 'notices'}
                onChange={setSubjectFilter}
                options={[
                  { value: 'all', label: 'All Subjects' },
                  ...availableSubjects.map((sub) => ({ value: sub.id, label: sub.name })),
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="filter-type-select"
                className="block text-xs font-semibold text-[#6B5F4B] mb-1.5"
              >
                File Type
              </label>
              <CustomSelect
                id="filter-type-select"
                ariaLabel="Filter by file type"
                value={typeFilter}
                disabled={scope === 'notices'}
                onChange={setTypeFilter}
                options={[
                  { value: 'all', label: 'All Types' },
                  { value: 'PDF', label: 'PDF Documents' },
                  { value: 'DOCX', label: 'Word (DOC / DOCX)' },
                  { value: 'PPT', label: 'Slides (PPT / PPTX)' },
                  { value: 'SHEET', label: 'Sheets & CSV (XLS / XLSX / CSV)' },
                  { value: 'IMG', label: 'Images (JPG / PNG)' },
                ]}
              />
            </div>
          </div>
        </section>

        {loading ? (
          <SkeletonRow count={4} />
        ) : error ? (
          <section className="bg-light-error-container border border-light-error/30 rounded-2xl p-8 text-center space-y-3">
            <h2 className="font-fraunces text-xl font-bold text-light-on-error-container">
              Could not load search results
            </h2>
            <p className="text-base text-light-on-error-container">{error}</p>
            <button
              type="button"
              onClick={() => void reload()}
              className="min-h-10 px-5 rounded-lg bg-light-error text-white text-sm font-semibold inline-flex items-center gap-2 mt-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry search</span>
            </button>
          </section>
        ) : scope === 'notices' ? (
          noticeResults.length === 0 ? (
            <section className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-12 text-center space-y-3">
              <h2 className="font-fraunces text-xl font-semibold text-navy-ink">
                No matching notices found
              </h2>
              <p className="text-base text-[#5A5243] max-w-md mx-auto">
                Try clearing your class filter or searching with another keyword.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 px-5 rounded-lg bg-cobalt text-white text-sm font-semibold mt-2 cursor-pointer"
              >
                Reset filters
              </button>
            </section>
          ) : (
            <section className="space-y-4">
              <p className="text-base text-[#5A5243] tabular-nums">
                Showing <strong className="text-navy-ink">{noticeResults.length} matching {noticeResults.length === 1 ? 'notice' : 'notices'}</strong>
                {query.trim() ? ` for "${query.trim()}"` : ''}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 items-stretch">
                {noticeResults.map((notice) => {
                  const cls = classMap.get(notice.class_id);
                  return (
                    <PinnedNoticeCard
                      key={notice.id}
                      title={notice.title}
                      body={notice.body}
                      classNameLabel={cls?.name}
                      timestamp={notice.created_at}
                      urgent={notice.urgent}
                    />
                  );
                })}
              </div>
            </section>
          )
        ) : fileResults.length === 0 ? (
          <section className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-12 text-center space-y-3">
            <h2 className="font-fraunces text-xl font-semibold text-navy-ink">
              No matching notes found
            </h2>
            <p className="text-base text-[#5A5243] max-w-md mx-auto">
              Try clearing one of your class or file type filters, or search with a broader keyword.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-10 px-5 rounded-lg bg-cobalt text-white text-sm font-semibold mt-2 cursor-pointer"
            >
              Reset filters
            </button>
          </section>
        ) : (
          <section className="space-y-4">
            <p className="text-base text-[#5A5243] tabular-nums">
              Showing <strong className="text-navy-ink">{fileResults.length} matching {fileResults.length === 1 ? 'file' : 'files'}</strong>
              {query.trim() ? ` for "${query.trim()}"` : ''}
            </p>
            <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl divide-y divide-dashed divide-[#DFD5C0] shadow-xs">
              {fileResults.map((file) => {
                const unit = unitMap.get(file.unit_id);
                const subject = unit ? subjectMap.get(unit.subject_id) : undefined;
                const cls = subject ? classMap.get(subject.class_id) : undefined;
                const kind = getFileKind(file.mime_type, file.path);

                return (
                  <div
                    key={file.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAF5E7] transition-colors duration-150"
                  >
                    <div className="flex items-start sm:items-center gap-4 min-w-0">
                      <FileTypeIcon kind={kind} size="md" className="w-12 h-12" />
                      <div className="min-w-0 space-y-1.5">
                        <button
                          type="button"
                          onClick={() => navigate({ page: 'file', fileId: file.id })}
                          className="font-fraunces font-semibold text-lg text-navy-ink hover:text-cobalt text-left transition-colors cursor-pointer block truncate max-w-full"
                        >
                          {file.title}
                        </button>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums">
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
                            <span className="font-medium text-[#5A5243]">{subject.name}</span>
                          )}
                          <span className="text-[#6B5F4B]">
                            · {formatBytes(file.size_bytes)} · {formatShortDate(file.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'file', fileId: file.id })}
                        className="min-h-10 px-4 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F6F1E4] text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Eye className="w-4 h-4" aria-hidden="true" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        disabled={downloadingId === file.id}
                        onClick={() =>
                          void handleDownload(file.id, file.path, file.title, file.mime_type)
                        }
                        className="min-h-10 px-4 rounded-lg bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-transform duration-150 active:scale-[0.98] cursor-pointer"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>{downloadingId === file.id ? 'Preparing...' : 'Download'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </PageTransition>
    </main>
  );
}
