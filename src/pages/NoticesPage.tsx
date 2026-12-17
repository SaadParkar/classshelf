import React, { useMemo, useState } from 'react';
import { Bell, RefreshCw } from 'lucide-react';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import { AnimatedSegmentedTabs, PageTransition, SkeletonRow } from '@/src/components/MotionPrimitives';
import { PinnedNoticeCard } from '@/src/components/StudyDeskUI';

export function NoticesPage({ initialClassId }: { initialClassId?: string }) {
  const { classes, notices, loading, error, reload } = useLibraryData(false);
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId || 'all');
  const [urgentOnly, setUrgentOnly] = useState(false);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const urgentCount = useMemo(
    () =>
      notices.filter(
        (n) => n.urgent && (selectedClassId === 'all' || n.class_id === selectedClassId)
      ).length,
    [notices, selectedClassId]
  );

  const filteredNotices = useMemo(() => {
    const list = notices.filter((n) => {
      if (selectedClassId !== 'all' && n.class_id !== selectedClassId) return false;
      if (urgentOnly && !n.urgent) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [notices, selectedClassId, urgentOnly]);

  if (loading) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-10 pb-24 md:pb-12 space-y-6">
        <SkeletonRow count={3} />
      </main>
    );
  }

  if (error) {
    return (
      <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-10 pb-24 md:pb-12">
        <div className="bg-light-error-container border border-light-error/30 rounded-2xl p-8 text-center space-y-3">
          <p className="font-fraunces text-xl font-bold text-light-on-error-container">{error}</p>
          <button
            type="button"
            onClick={() => void reload()}
            className="min-h-10 px-5 rounded-lg bg-light-error text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </main>
    );
  }

  const classOptions = [
    { key: 'all', label: 'All Classes' },
    ...classes.map((cls) => ({ key: cls.id, label: cls.name })),
  ];

  return (
    <main className="font-inter max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-11 pb-24 md:pb-14 space-y-8">
      <PageTransition className="space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div>
            <h1 className="font-fraunces text-[32px] sm:text-[38px] leading-tight font-semibold text-navy-ink">
              Notices Board
            </h1>
            <p className="text-base text-[#5A5243] mt-1">
              Pinned announcements, exam updates, and reminders from your teacher.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {classes.length > 0 && (
              <AnimatedSegmentedTabs
                ariaLabel="Filter notices by class"
                value={selectedClassId}
                onChange={setSelectedClassId}
                options={classOptions}
              />
            )}

            <button
              type="button"
              onClick={() => setUrgentOnly((prev) => !prev)}
              className={`min-h-10 px-4 rounded-xl border text-sm font-semibold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                urgentOnly
                  ? 'bg-light-error text-white border-light-error'
                  : 'bg-[#FFFDF8] border-[#D8CEB8] text-navy-ink hover:bg-white'
              }`}
            >
              Urgent only ({urgentCount})
            </button>
          </div>
        </div>

        {filteredNotices.length === 0 ? (
          <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-10 text-center space-y-2">
            <Bell className="w-8 h-8 text-[#8B7D63] mx-auto" aria-hidden="true" />
            <h2 className="font-fraunces text-xl font-semibold text-navy-ink">No notices found</h2>
            <p className="text-base text-[#5A5243]">
              {urgentOnly
                ? 'There are no urgent notices for this filter.'
                : 'Announcements posted by your teacher will be pinned here.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 items-stretch">
            {filteredNotices.map((notice) => {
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
        )}
      </PageTransition>
    </main>
  );
}
