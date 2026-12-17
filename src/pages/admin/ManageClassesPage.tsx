import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  Copy,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useAdminMemberships, useLibraryData } from '@/src/hooks/useLibraryData';
import { supabase } from '@/src/lib/supabase';
import { formatShortDate, toFriendlyError } from '@/src/lib/theme';
import type { MembershipRow } from '@/src/types/database';
import { PageTransition, SkeletonCards, SkeletonRow } from '@/src/components/MotionPrimitives';
import { BOOK_SHELF_COLORS } from '@/src/components/StudyDeskUI';
import { CustomSelect } from '@/src/components/CustomSelect';
import { useToast } from '@/src/components/ToastProvider';

export function ManageClassesPage() {
  const { classes, classCodes, loading, error, reload } = useLibraryData(true);
  const {
    memberships: students,
    loading: studentsLoading,
    reload: reloadStudents,
  } = useAdminMemberships();
  const { showToast } = useToast();

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [copiedClassId, setCopiedClassId] = useState<string | null>(null);
  const [busyClassId, setBusyClassId] = useState<string | null>(null);
  const [busyStudentKey, setBusyStudentKey] = useState<string | null>(null);
  const [enforcingSingleClass, setEnforcingSingleClass] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const codeMap = useMemo(
    () => new Map(classCodes.map((cc) => [cc.class_id, cc])),
    [classCodes]
  );

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  // Track active classes per student user_id so faculty can spot & clean up multi-class accounts
  const activeMembershipsByUser = useMemo(() => {
    const map = new Map<string, MembershipRow[]>();
    for (const m of students) {
      if (m.removed) continue;
      const list = map.get(m.user_id) || [];
      list.push(m);
      map.set(m.user_id, list);
    }
    return map;
  }, [students]);

  const multiClassUsers = useMemo(
    () => Array.from(activeMembershipsByUser.entries()).filter(([, list]) => list.length > 1),
    [activeMembershipsByUser]
  );

  const handleCopyCode = async (clsId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedClassId(clsId);
      showToast(`Copied class code: ${code}`);
      setTimeout(() => setCopiedClassId(null), 1800);
    } catch {
      setActionError('Could not copy to clipboard.');
    }
  };

  const handleResetCode = async (clsId: string) => {
    setBusyClassId(clsId);
    setActionError(null);
    try {
      const { error: err } = await supabase.rpc('reset_code', { p_class: clsId });
      if (err) throw new Error('Could not reset class code.');
      showToast('Class code reset.');
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not reset class code.'));
    } finally {
      setBusyClassId(null);
    }
  };

  const handleToggleJoining = async (clsId: string, currentEnabled: boolean) => {
    setBusyClassId(clsId);
    setActionError(null);
    try {
      const { error: err } = await supabase
        .from('class_codes')
        .update({ joining_enabled: !currentEnabled })
        .eq('class_id', clsId);
      if (err) throw new Error('Could not update joining setting.');
      showToast(!currentEnabled ? 'Joining turned on.' : 'Joining turned off.');
      await reload();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not update joining setting.'));
    } finally {
      setBusyClassId(null);
    }
  };

  const handleToggleStudentRemoved = async (student: MembershipRow) => {
    const key = `${student.class_id}_${student.user_id}`;
    setBusyStudentKey(key);
    setActionError(null);
    try {
      if (student.removed) {
        // Approving in this class automatically releases any other active class so 1-class limit holds
        const otherActive = (activeMembershipsByUser.get(student.user_id) || []).filter(
          (m) => m.class_id !== student.class_id
        );
        if (otherActive.length > 0) {
          await supabase
            .from('memberships')
            .update({ removed: true })
            .eq('user_id', student.user_id)
            .neq('class_id', student.class_id);
        }
        const { error: err } = await supabase
          .from('memberships')
          .update({ removed: false })
          .eq('class_id', student.class_id)
          .eq('user_id', student.user_id);
        if (err) throw new Error('Could not approve student access.');
        showToast(
          `${student.full_name || 'Student'} approved for ${
            classMap.get(student.class_id)?.name || 'this class'
          }.`
        );
      } else {
        const { error: err } = await supabase
          .from('memberships')
          .update({ removed: true })
          .eq('class_id', student.class_id)
          .eq('user_id', student.user_id);
        if (err) throw new Error('Could not update student access.');
        showToast(`${student.full_name || 'Student'} removed from class.`);
      }
      await reloadStudents();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not update student access.'));
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleKeepOnlyThisClass = async (student: MembershipRow) => {
    const key = `${student.class_id}_${student.user_id}`;
    setBusyStudentKey(key);
    setActionError(null);
    try {
      const { error: err } = await supabase
        .from('memberships')
        .update({ removed: true })
        .eq('user_id', student.user_id)
        .neq('class_id', student.class_id);
      if (err) throw new Error('Could not restrict student to this class.');
      showToast(
        `${student.full_name || 'Student'} now has access to ${
          classMap.get(student.class_id)?.name || 'this class'
        } only.`
      );
      await reloadStudents();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not update student class access.'));
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleEnforceSingleClassAll = async () => {
    if (multiClassUsers.length === 0) return;
    setEnforcingSingleClass(true);
    setActionError(null);
    try {
      for (const [userId, list] of multiClassUsers) {
        // Keep their most recently joined active class
        const sorted = [...list].sort(
          (a, b) => new Date(b.joined_at).getTime() - new Date(a.joined_at).getTime()
        );
        const keepClassId = sorted[0]?.class_id;
        if (!keepClassId) continue;
        const { error: err } = await supabase
          .from('memberships')
          .update({ removed: true })
          .eq('user_id', userId)
          .neq('class_id', keepClassId);
        if (err) throw new Error('Could not update some multi-class memberships.');
      }
      showToast('Enforced 1-class limit for all multi-class students.');
      await reloadStudents();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not enforce 1-class limit.'));
    } finally {
      setEnforcingSingleClass(false);
    }
  };

  const handleMoveStudent = async (student: MembershipRow, targetClassId: string) => {
    if (!targetClassId || targetClassId === student.class_id) return;
    const key = `${student.class_id}_${student.user_id}`;
    const targetClsName = classMap.get(targetClassId)?.name || 'selected class';
    setBusyStudentKey(key);
    setActionError(null);

    try {
      const existingTarget = students.find(
        (m) => m.user_id === student.user_id && m.class_id === targetClassId
      );

      if (existingTarget) {
        const { error: rmErr } = await supabase
          .from('memberships')
          .update({ removed: true })
          .eq('user_id', student.user_id)
          .neq('class_id', targetClassId);
        if (rmErr) throw new Error('Could not update previous class access.');

        const { error: addErr } = await supabase
          .from('memberships')
          .update({ removed: false })
          .eq('user_id', student.user_id)
          .eq('class_id', targetClassId);
        if (addErr) throw new Error('Could not activate student in target class.');

        showToast(`Moved ${student.full_name || 'student'} to ${targetClsName}.`);
      } else {
        // Try creating the target membership directly; if RLS restricts insert to self, release from old class so they can join with target code
        const { error: insertErr } = await supabase.from('memberships').insert({
          class_id: targetClassId,
          user_id: student.user_id,
          email: student.email,
          full_name: student.full_name,
          removed: false,
        });

        const { error: rmErr } = await supabase
          .from('memberships')
          .update({ removed: true })
          .eq('user_id', student.user_id)
          .neq('class_id', targetClassId);
        if (rmErr) throw new Error('Could not release previous class.');

        if (!insertErr) {
          showToast(`Moved ${student.full_name || 'student'} to ${targetClsName}.`);
        } else {
          showToast(
            `Released ${student.full_name || 'student'} from ${
              classMap.get(student.class_id)?.name || 'current class'
            }. Share ${targetClsName}'s code so they can join.`
          );
        }
      }
      await reloadStudents();
    } catch (err) {
      setActionError(toFriendlyError(err, 'Could not switch student class.'));
    } finally {
      setBusyStudentKey(null);
    }
  };

  const filteredStudents = useMemo(() => {
    if (!selectedClassId) return students;
    return students.filter((s) => s.class_id === selectedClassId);
  }, [students, selectedClassId]);

  const studentCountsByClass = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      if (!s.removed) {
        map.set(s.class_id, (map.get(s.class_id) || 0) + 1);
      }
    }
    return map;
  }, [students]);

  const selectedClass = classes.find((c) => c.id === selectedClassId);

  return (
    <main className="font-inter max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-11 space-y-10">
      <PageTransition className="space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#6B5F4B] tracking-wide mb-1">
              Faculty Desk · Library Catalog Cards
            </p>
            <h1 className="font-fraunces text-[30px] sm:text-[36px] leading-tight font-semibold text-navy-ink">
              Class Codes &amp; Students
            </h1>
            <p className="text-base text-[#5A5243] mt-1">
              Copy or reset a class code, turn joining on or off, and approve or switch student class access.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#EBF0FD] border border-[#C5D2F5] text-xs font-semibold text-cobalt self-start md:self-auto shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>1-Class-Per-Student Policy Active</span>
          </div>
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

        {/* Class Codes as Library Catalog Cards */}
        {loading ? (
          <SkeletonCards count={3} />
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
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {classes.map((cls, idx) => {
              const bookColor =
                BOOK_SHELF_COLORS[(cls.position ?? idx) % BOOK_SHELF_COLORS.length];
              const cc = codeMap.get(cls.id);
              const code = cc?.code || '—';
              const joiningEnabled = cc?.joining_enabled ?? true;
              const isBusy = busyClassId === cls.id;
              const activeCount = studentCountsByClass.get(cls.id) || 0;

              return (
                <article
                  key={cls.id}
                  className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl overflow-hidden flex flex-col justify-between h-full shadow-xs"
                >
                  {/* Colored book tape strip */}
                  <div className={`h-2.5 ${bookColor.cover}`} />

                  <div className="p-6 space-y-5 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-[#6B5F4B] tabular-nums">
                          Shelf 0{idx + 1} · {activeCount} active
                        </p>
                        <h2 className="font-fraunces text-[22px] font-semibold text-navy-ink mt-0.5">
                          {cls.name}
                        </h2>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold shrink-0 border inline-flex items-center gap-1 ${
                          joiningEnabled
                            ? 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/20'
                            : 'bg-light-error-container text-[#C4321C] border-light-error/35'
                        }`}
                      >
                        {!joiningEnabled && <Lock className="w-3 h-3" aria-hidden="true" />}
                        <span>{joiningEnabled ? 'Joining On' : 'Joining Off'}</span>
                      </span>
                    </div>

                    {/* Stamped Class Code Slot */}
                    <div className="bg-[#FAF5E7] border border-dashed border-[#C9B997] rounded-xl p-4 flex items-center justify-between gap-3">
                      <span className="font-mono font-semibold text-[22px] text-navy-ink tracking-wider">
                        {code}
                      </span>
                      <button
                        type="button"
                        disabled={!cc}
                        onClick={() => void handleCopyCode(cls.id, code)}
                        className="min-h-9 px-3 rounded-lg bg-cobalt hover:bg-light-on-primary-container text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        {copiedClassId === cls.id ? (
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
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1 border-t border-dashed border-[#DFD5C0]">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleResetCode(cls.id)}
                        className="min-h-10 px-3.5 rounded-xl border border-[#D8CEB8] bg-white hover:bg-[#F5EFE0] text-xs font-semibold text-navy-ink inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset Code</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || !cc}
                        onClick={() => void handleToggleJoining(cls.id, joiningEnabled)}
                        className={`min-h-10 px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          joiningEnabled
                            ? 'border-light-error/35 bg-[#FFFDF8] text-[#C4321C] hover:bg-light-error-container'
                            : 'border-light-secondary/35 bg-light-secondary-container text-light-on-secondary-container hover:bg-light-secondary/15'
                        }`}
                      >
                        {joiningEnabled ? 'Turn Off Joining' : 'Turn On Joining'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Multi-class Student Cleanup Banner (when any legacy account has > 1 active class) */}
        {multiClassUsers.length > 0 && (
          <div className="rounded-2xl bg-light-tertiary-container border border-amber/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-fraunces text-lg font-semibold text-light-on-tertiary-container">
                {multiClassUsers.length}{' '}
                {multiClassUsers.length === 1 ? 'student is' : 'students are'} enrolled in multiple classes
              </p>
              <p className="text-sm text-light-on-tertiary-container/90">
                Keep only each student&apos;s latest joined class, or use &ldquo;Keep Only Here&rdquo; on any row below.
              </p>
            </div>
            <button
              type="button"
              disabled={enforcingSingleClass}
              onClick={() => void handleEnforceSingleClassAll()}
              className="min-h-10 px-4 rounded-xl bg-navy-ink hover:bg-[#1E293B] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {enforcingSingleClass ? 'Updating...' : 'Enforce 1-Class Limit (Keep Latest)'}
            </button>
          </div>
        )}

        {/* Joined Students Roster Ledger */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-20">
            <h2 className="font-fraunces text-[24px] font-semibold text-navy-ink">
              Student Roster — {selectedClass?.name || 'All Classes'}
            </h2>
            <CustomSelect
              ariaLabel="Filter students by class"
              menuAlign="right"
              className="w-full sm:w-64"
              value={selectedClassId}
              onChange={setSelectedClassId}
              options={classes.map((cls) => ({
                value: cls.id,
                label: cls.name,
                hint: `${studentCountsByClass.get(cls.id) || 0} active students`,
              }))}
            />
          </div>

          {studentsLoading ? (
            <SkeletonRow count={3} />
          ) : filteredStudents.length === 0 ? (
            <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-10 text-center text-[#5A5243] shadow-xs">
              No students have joined {selectedClass?.name || 'this class'} yet.
            </div>
          ) : (
            <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl overflow-x-auto shadow-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D8CEB8] bg-[#F5EFE0] text-xs font-semibold text-[#5A5243]">
                    <th className="py-3.5 px-5">Student Name</th>
                    <th className="py-3.5 px-5">Email</th>
                    <th className="py-3.5 px-5">Joined</th>
                    <th className="py-3.5 px-5">Status</th>
                    <th className="py-3.5 px-5 text-right">Faculty Access Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dashed divide-[#DFD5C0] text-sm">
                  {filteredStudents.map((student) => {
                    const key = `${student.class_id}_${student.user_id}`;
                    const isBusy = busyStudentKey === key;
                    const activeForUser = activeMembershipsByUser.get(student.user_id) || [];
                    const hasMultiple = !student.removed && activeForUser.length > 1;
                    const otherClasses = classes.filter((c) => c.id !== student.class_id);

                    return (
                      <tr key={key} className="hover:bg-[#FAF5E7] transition-colors">
                        <td className="py-4 px-5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-fraunces font-semibold text-base text-navy-ink">
                              {student.full_name || 'Student'}
                            </span>
                            {hasMultiple && (
                              <span className="px-2 py-0.5 rounded bg-light-tertiary-container text-light-on-tertiary-container text-[11px] font-semibold">
                                Multi-class ({activeForUser.length})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-5 text-[#5A5243] whitespace-nowrap">
                          {student.email || '—'}
                        </td>
                        <td className="py-4 px-5 text-[#6B5F4B] tabular-nums whitespace-nowrap">
                          {formatShortDate(student.joined_at)}
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                              student.removed
                                ? 'bg-light-error-container text-light-on-error-container'
                                : 'bg-light-secondary-container text-light-on-secondary-container'
                            }`}
                          >
                            {student.removed ? 'Removed' : 'Active'}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            {hasMultiple && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleKeepOnlyThisClass(student)}
                                className="min-h-9 px-3 rounded-lg border border-amber/50 bg-light-tertiary-container text-xs font-semibold text-light-on-tertiary-container cursor-pointer"
                              >
                                Keep Only Here
                              </button>
                            )}

                            {!student.removed && otherClasses.length > 0 && (
                              <div className="inline-flex items-center gap-1">
                                <ArrowRightLeft
                                  className="w-3.5 h-3.5 text-[#6B5F4B]"
                                  aria-hidden="true"
                                />
                                <select
                                  aria-label={`Move ${student.full_name || 'student'} to another class`}
                                  disabled={isBusy}
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      void handleMoveStudent(student, e.target.value);
                                    }
                                  }}
                                  className="min-h-9 px-2.5 rounded-lg border border-[#D8CEB8] bg-white text-xs font-semibold text-navy-ink cursor-pointer focus:outline-none focus:ring-2 focus:ring-cobalt"
                                >
                                  <option value="">Switch class...</option>
                                  {otherClasses.map((oc) => (
                                    <option key={oc.id} value={oc.id}>
                                      Move to {oc.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {student.removed ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleStudentRemoved(student)}
                                className="min-h-9 px-3 rounded-lg border border-cobalt bg-[#EBF0FD] hover:bg-[#DCE6FC] text-xs font-semibold text-light-on-primary-container cursor-pointer"
                              >
                                {isBusy ? 'Updating...' : 'Approve Here'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleStudentRemoved(student)}
                                className="min-h-9 px-3 rounded-lg border border-light-error/30 bg-light-error-container hover:bg-[#FAD4CC] text-xs font-semibold text-light-on-error-container cursor-pointer"
                              >
                                {isBusy ? 'Updating...' : 'Remove'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </PageTransition>
    </main>
  );
}
