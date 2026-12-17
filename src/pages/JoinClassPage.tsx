import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import type { AppRoute } from '@/src/components/Navbar';
import type { JoinClassStatus } from '@/src/types/database';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import { formatShortDate, toFriendlyError } from '@/src/lib/theme';
import { PageTransition } from '@/src/components/MotionPrimitives';
import { BOOK_SHELF_COLORS } from '@/src/components/StudyDeskUI';

export function JoinClassPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { joinClass, user, isAdmin, memberships } = useAuth();
  const { classes } = useLibraryData(false);

  const [code, setCode] = useState('');
  const [status, setStatus] = useState<JoinClassStatus | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const activeMemberships = memberships.filter((m) => !m.removed);
  const lockedToSingleClass = !isAdmin && activeMemberships.length >= 1 && status !== 'joined';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setErrorDetail(null);

    if (!user) {
      setStatus('login_required');
      return;
    }

    if (!code.trim()) {
      setStatus('invalid_code');
      return;
    }

    setSubmitting(true);
    try {
      const outcome = await joinClass(code);
      setStatus(outcome);
    } catch (err) {
      setStatus('error');
      setErrorDetail(toFriendlyError(err, 'Unable to join class right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="font-inter max-w-xl w-full mx-auto px-4 sm:px-6 py-10 pb-24 md:pb-14 space-y-7">
      <PageTransition className="space-y-7">
        {/* Manila Index Folder Card */}
        <div className="relative pt-4">
          <span
            aria-hidden="true"
            className="absolute top-0 left-6 h-5 px-4 rounded-t-lg bg-[#E5C787] border border-b-0 border-[#C9A860] text-[11px] font-semibold text-[#5E4716] flex items-center"
          >
            {lockedToSingleClass ? 'Active Classroom Pass' : 'Class Enrolment Pass'}
          </span>

          <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl overflow-hidden shadow-xs">
            <div className="bg-[#F6F0E0] px-6 sm:px-8 py-6 border-b border-dashed border-[#D8CEB8] space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-cobalt">
                  {lockedToSingleClass ? (
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {lockedToSingleClass ? 'One-Class Enrollment Lock' : 'Add Book to Your Shelf'}
                  </span>
                </div>
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded border border-[#C9A860] bg-[#FAF4E4] text-[#6B4E14]">
                  {lockedToSingleClass ? '1 Class Active' : 'Student Pass'}
                </span>
              </div>
              <h1 className="font-fraunces text-[30px] leading-[36px] font-semibold text-navy-ink">
                {lockedToSingleClass ? 'Your Classroom Pass' : 'Join your class'}
              </h1>
              <p className="text-base text-[#5A5243]">
                {lockedToSingleClass
                  ? 'Each student account is limited to one active class at a time. Only your teacher can release or switch you to another class.'
                  : 'Enter the single class code shared by your teacher to unlock its subjects, unit notes, and notices.'}
              </p>
            </div>

            {lockedToSingleClass ? (
              <div className="p-6 sm:p-8 space-y-5">
                <div className="rounded-xl bg-[#FAF5E7] border border-[#DFD5C0] p-4 space-y-3">
                  {activeMemberships.map((m, idx) => {
                    const cls = classMap.get(m.class_id);
                    const bookColor =
                      BOOK_SHELF_COLORS[(cls?.position ?? idx) % BOOK_SHELF_COLORS.length];
                    return (
                      <div key={m.class_id} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`w-3.5 h-8 rounded-sm ${bookColor.cover} shrink-0`}
                          />
                          <div className="min-w-0">
                            <p className="font-fraunces font-semibold text-lg text-navy-ink truncate">
                              {cls?.name || 'Enrolled Class'}
                            </p>
                            <p className="text-xs text-[#6B5F4B] tabular-nums">
                              Joined {formatShortDate(m.joined_at)}
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-md bg-[#E2F7F2] text-[#085446] text-xs font-semibold shrink-0">
                          Active
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-[#EBF0FD]/65 border border-[#C5D2F5] p-4 flex items-start gap-3 text-sm text-navy-ink">
                  <ShieldCheck className="w-5 h-5 text-cobalt shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed text-[#424C61]">
                    Need to switch to a different class or semester? Ask your teacher to approve the transfer from the Faculty Roster.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'home' })}
                    className="flex-1 min-h-11 px-5 rounded-xl bg-cobalt hover:bg-light-on-primary-container text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.985] cursor-pointer"
                  >
                    <span>Open My Study Desk</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate({ page: 'subjects', classId: activeMemberships[0]?.class_id })
                    }
                    className="min-h-11 px-5 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#F6F1E4] text-sm font-semibold text-navy-ink inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-cobalt" aria-hidden="true" />
                    <span>Browse Subjects</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4">
                <div>
                  <label
                    htmlFor="class-code-input"
                    className="block text-[15px] font-semibold text-navy-ink mb-2"
                  >
                    Class code
                  </label>
                  <input
                    id="class-code-input"
                    type="text"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.toUpperCase());
                      if (status) setStatus(null);
                    }}
                    placeholder="e.g. TY-IT-S5"
                    autoComplete="off"
                    className="cs-input w-full h-14 px-4 rounded-xl font-mono text-[22px] tracking-wider uppercase font-semibold"
                  />
                  <p className="text-xs text-[#6B5F4B] mt-2">
                    You can join one class only. Make sure this code is for your assigned class.
                  </p>
                </div>

                {status === 'already_enrolled' && (
                  <div
                    role="alert"
                    className="rounded-xl bg-light-tertiary-container border border-amber/40 p-4 flex items-start gap-3 text-sm text-light-on-tertiary-container"
                  >
                    <Lock className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Already enrolled in a class</p>
                      <p className="mt-0.5">
                        Students can join one class at a time. Only your teacher can switch you to a different class.
                      </p>
                    </div>
                  </div>
                )}

                {status === 'invalid_code' && (
                  <div
                    role="alert"
                    className="rounded-xl bg-light-error-container border border-light-error/30 p-4 flex items-start gap-3 text-sm text-light-on-error-container"
                  >
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Invalid or inactive class code</p>
                      <p className="mt-0.5">
                        That class code wasn&apos;t recognized or joining is currently turned off. Check with your teacher and try again.
                      </p>
                    </div>
                  </div>
                )}

                {status === 'too_many_attempts' && (
                  <div
                    role="alert"
                    className="rounded-xl bg-light-tertiary-container border border-amber/40 p-4 flex items-start gap-3 text-sm text-light-on-tertiary-container"
                  >
                    <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Too many attempts</p>
                      <p className="mt-0.5">
                        Please wait a few minutes before trying another class code.
                      </p>
                    </div>
                  </div>
                )}

                {status === 'removed' && (
                  <div
                    role="alert"
                    className="rounded-xl bg-light-error-container border border-light-error/30 p-4 flex items-start gap-3 text-sm text-light-on-error-container"
                  >
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Access pending teacher approval</p>
                      <p className="mt-0.5">
                        Your access to this class was removed or needs teacher approval. Ask your teacher to allow you from the Faculty Roster.
                      </p>
                    </div>
                  </div>
                )}

                {status === 'login_required' && (
                  <div
                    role="alert"
                    className="rounded-xl bg-light-error-container border border-light-error/30 p-4 space-y-2 text-sm text-light-on-error-container"
                  >
                    <p className="font-semibold">Sign in required</p>
                    <p>You need to sign in before joining a class.</p>
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'login' })}
                      className="text-sm font-semibold underline cursor-pointer"
                    >
                      Go to Sign In →
                    </button>
                  </div>
                )}

                {status === 'error' && (
                  <div
                    role="alert"
                    className="rounded-xl bg-light-error-container border border-light-error/30 p-4 text-sm text-light-on-error-container"
                  >
                    {errorDetail || 'Could not join class. Please try again.'}
                  </div>
                )}

                {status === 'joined' && (
                  <div
                    role="status"
                    className="rounded-xl bg-light-secondary-container border border-light-secondary/30 p-4 space-y-2"
                  >
                    <div className="flex items-center gap-2 text-light-on-secondary-container">
                      <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <p className="font-fraunces font-semibold text-base">
                        Successfully joined your class!
                      </p>
                    </div>
                    <p className="text-sm text-light-on-secondary-container">
                      Your desk is now set up with your class subjects, study files, and notices.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'home' })}
                      className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-light-secondary hover:underline pt-1 cursor-pointer"
                    >
                      <span>Go to My Study Desk</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-12 px-6 rounded-xl bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-[15px] font-semibold transition-transform duration-150 active:scale-[0.985] cursor-pointer"
                >
                  {submitting ? 'Checking Code...' : 'Join Class'}
                </button>
              </form>
            )}
          </div>
        </div>

        {isAdmin && activeMemberships.length > 0 && (
          <section className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 space-y-3 shadow-xs">
            <h2 className="font-fraunces text-lg font-semibold text-navy-ink">
              Books on Your Shelf ({activeMemberships.length})
            </h2>
            <div className="divide-y divide-dashed divide-[#DFD5C0] border-t border-dashed border-[#DFD5C0]">
              {activeMemberships.map((m, idx) => {
                const cls = classMap.get(m.class_id);
                const bookColor =
                  BOOK_SHELF_COLORS[(cls?.position ?? idx) % BOOK_SHELF_COLORS.length];
                return (
                  <div
                    key={m.class_id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`w-3 h-7 rounded-sm ${bookColor.cover} shrink-0`}
                      />
                      <div className="min-w-0">
                        <p className="font-fraunces font-semibold text-base text-navy-ink truncate">
                          {cls?.name || 'Joined Class'}
                        </p>
                        <p className="text-xs text-[#6B5F4B] tabular-nums">
                          Joined {formatShortDate(m.joined_at)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'subjects', classId: m.class_id })}
                      className="text-xs font-semibold text-cobalt hover:underline shrink-0 cursor-pointer"
                    >
                      Open subjects →
                    </button>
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
