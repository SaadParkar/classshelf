import React from 'react';
import { LogOut, Plus, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import type { AppRoute } from '@/src/components/Navbar';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import { formatShortDate, getInitials } from '@/src/lib/theme';
import { PageTransition } from '@/src/components/MotionPrimitives';
import { BOOK_SHELF_COLORS } from '@/src/components/StudyDeskUI';

export function ProfilePage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { user, fullName, isAdmin, memberships, signOut } = useAuth();
  const { classes } = useLibraryData(false);

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const activeMemberships = memberships.filter((m) => !m.removed);

  return (
    <main className="font-inter max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-11 pb-24 md:pb-14 space-y-6">
      <PageTransition className="space-y-6">
        {/* Desk ID Card */}
        <section className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl overflow-hidden shadow-xs">
          <div className="bg-[#F6F0E0] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-b border-dashed border-[#DFD5C0]">
            <div className="flex items-center gap-4 min-w-0">
              <span className="w-16 h-16 rounded-2xl bg-cobalt text-white font-fraunces font-semibold text-2xl flex items-center justify-center shrink-0 shadow-xs">
                {getInitials(fullName)}
              </span>
              <div className="min-w-0 space-y-0.5">
                <h1 className="font-fraunces text-2xl sm:text-[26px] font-semibold text-navy-ink truncate">
                  {fullName}
                </h1>
                <p className="text-sm text-[#5A5243] truncate">{user?.email}</p>
                <p className="text-xs font-semibold text-cobalt pt-0.5">
                  {isAdmin ? 'Faculty Account' : 'Student Account'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'admin' })}
                  className="min-h-10 px-4 rounded-xl bg-cobalt hover:bg-light-on-primary-container text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-transform duration-150 active:scale-[0.98] cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Teacher Dashboard</span>
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  navigate({ page: 'login' });
                }}
                className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#F6F1E4] text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 transition-transform duration-150 active:scale-[0.98] cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-fraunces text-xl font-semibold text-navy-ink">
                  {!isAdmin && activeMemberships.length >= 1
                    ? 'Enrolled Classroom'
                    : 'Books on Your Shelf'}
                </h2>
                {!isAdmin && activeMemberships.length >= 1 && (
                  <p className="text-xs text-[#6B5F4B] mt-0.5">
                    Students join 1 class at a time. Only your teacher can change your class.
                  </p>
                )}
              </div>
              {(isAdmin || activeMemberships.length === 0) && (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'join' })}
                  className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FAF5E7] hover:bg-[#F2E9D2] text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-cobalt" aria-hidden="true" />
                  <span>Join Class</span>
                </button>
              )}
            </div>

            {activeMemberships.length === 0 ? (
              <p className="text-sm text-[#5A5243]">
                {isAdmin
                  ? 'As faculty, you manage all classes and codes inside the Teacher Dashboard.'
                  : 'You have not joined any classes yet.'}
              </p>
            ) : (
              <div className="divide-y divide-dashed divide-[#DFD5C0] border-t border-dashed border-[#DFD5C0]">
                {activeMemberships.map((m, idx) => {
                  const cls = classMap.get(m.class_id);
                  const bookColor =
                    BOOK_SHELF_COLORS[(cls?.position ?? idx) % BOOK_SHELF_COLORS.length];
                  return (
                    <div
                      key={m.class_id}
                      className="py-4 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-3 h-7 rounded-sm ${bookColor.cover} shrink-0`}
                        />
                        <div className="min-w-0">
                          <p className="font-fraunces font-semibold text-base text-navy-ink truncate">
                            {cls?.name || 'Class'}
                          </p>
                          <p className="text-xs text-[#6B5F4B] tabular-nums">
                            Joined {formatShortDate(m.joined_at)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'subjects', classId: m.class_id })}
                        className="text-sm font-semibold text-cobalt hover:underline shrink-0 cursor-pointer"
                      >
                        Open subjects →
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </PageTransition>
    </main>
  );
}
