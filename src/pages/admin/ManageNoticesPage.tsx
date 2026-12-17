import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Bell, CheckCircle2, RefreshCw } from 'lucide-react';
import { useLibraryData } from '@/src/hooks/useLibraryData';
import { supabase } from '@/src/lib/supabase';
import { formatDateTime, toFriendlyError } from '@/src/lib/theme';
import type { NoticeRow } from '@/src/types/database';
import {
  AnimatedSegmentedTabs,
  PageTransition,
  SkeletonRow,
} from '@/src/components/MotionPrimitives';
import { CustomSelect } from '@/src/components/CustomSelect';
import { useToast } from '@/src/components/ToastProvider';

export function ManageNoticesPage() {
  const { classes, notices, loading, error, reload } = useLibraryData(true);
  const { showToast } = useToast();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [urgent, setUrgent] = useState(false);

  const [filterClassId, setFilterClassId] = useState('all');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const visibleNotices = useMemo(() => {
    if (filterClassId === 'all') return notices;
    return notices.filter((n) => n.class_id === filterClassId);
  }, [notices, filterClassId]);

  useEffect(() => {
    if (!classId && classes.length > 0) {
      setClassId(classes[0].id);
    }
  }, [classes, classId]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setBody('');
    setUrgent(false);
    if (classes.length > 0) setClassId(classes[0].id);
  };

  const startEdit = (notice: NoticeRow) => {
    setEditingId(notice.id);
    setClassId(notice.class_id);
    setTitle(notice.title);
    setBody(notice.body);
    setUrgent(notice.urgent);
    setFormError(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    if (!classId) {
      setFormError('Please select a class.');
      return;
    }
    if (!title.trim() || !body.trim()) {
      setFormError('Please enter both a notice title and message.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        const { error: err } = await supabase
          .from('notices')
          .update({
            class_id: classId,
            title: title.trim(),
            body: body.trim(),
            urgent,
          })
          .eq('id', editingId);
        if (err) throw new Error('Could not update notice.');
        setSuccessMsg('Notice updated.');
        showToast('Notice updated.');
      } else {
        const { error: err } = await supabase.from('notices').insert({
          class_id: classId,
          title: title.trim(),
          body: body.trim(),
          urgent,
        });
        if (err) throw new Error('Could not post notice.');
        setSuccessMsg('Notice posted to students.');
        showToast('Notice posted to students.');
      }
      resetForm();
      await reload();
    } catch (err) {
      setFormError(toFriendlyError(err, 'Could not save notice.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setFormError(null);
    try {
      const { error: err } = await supabase.from('notices').delete().eq('id', id);
      if (err) throw new Error('Could not delete notice.');
      setDeleteConfirmId(null);
      if (editingId === id) resetForm();
      showToast('Notice deleted.');
      await reload();
    } catch (err) {
      setFormError(toFriendlyError(err, 'Could not delete notice.'));
    }
  };

  return (
    <main className="font-inter max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-11">
      <PageTransition>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Write / Edit Notice Pad (5 cols) */}
          <section className="lg:col-span-5 relative pt-2 z-20">
            <div className="relative bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 pt-8 space-y-5 shadow-xs">
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-5 rounded-t-2xl bg-[#FEF1B3] border-b border-[#E6CF73]"
              />
              <span
                aria-hidden="true"
                className="absolute -top-2 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#C4321C] border-2 border-[#8F2211] flex items-center justify-center shadow-xs"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white/80" />
              </span>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#7A5B14]">Notice Pad</p>
                  <h1 className="font-fraunces text-[26px] font-semibold text-navy-ink">
                    {editingId ? 'Edit Notice' : 'Write a Notice'}
                  </h1>
                </div>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-sm font-semibold text-[#6B5F4B] hover:text-navy-ink cursor-pointer"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="relative z-20">
                  <label htmlFor="notice-class" className="block text-sm font-semibold text-navy-ink mb-1.5">
                    Select class
                  </label>
                  <CustomSelect
                    id="notice-class"
                    ariaLabel="Select class"
                    size="lg"
                    value={classId}
                    onChange={setClassId}
                    placeholder="No classes available"
                    options={classes.map((cls) => ({ value: cls.id, label: cls.name }))}
                  />
                </div>

                <div>
                  <label htmlFor="notice-title" className="block text-sm font-semibold text-navy-ink mb-1.5">
                    Notice title
                  </label>
                  <input
                    id="notice-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Lab journal submission date"
                    required
                    className="cs-input w-full h-12 px-4 rounded-xl text-[15px] font-medium"
                  />
                </div>

                <div>
                  <label htmlFor="notice-body" className="block text-sm font-semibold text-navy-ink mb-1.5">
                    Message
                  </label>
                  <textarea
                    id="notice-body"
                    rows={4}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Write a clear message for students..."
                    required
                    className="cs-textarea w-full p-4 rounded-xl text-[15px] leading-relaxed"
                  />
                </div>

                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[#DFD5C0] bg-[#FAF5E7] cursor-pointer hover:bg-[#F5EFE0] transition-colors">
                  <input
                    type="checkbox"
                    checked={urgent}
                    onChange={(e) => setUrgent(e.target.checked)}
                    className="w-5 h-5 mt-0.5 accent-light-error cursor-pointer"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-navy-ink">Mark as Urgent</span>
                    <span className="block text-xs text-[#5A5243] mt-0.5">
                      Pins this notice at the top of Student Home and the Pinboard.
                    </span>
                  </div>
                </label>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-light-error-container border border-light-error/30 p-3.5 flex items-center gap-2 text-sm text-light-on-error-container"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                {successMsg && (
                  <div
                    role="status"
                    className="rounded-xl bg-light-secondary-container border border-light-secondary/30 p-3.5 flex items-center gap-2 text-sm text-light-on-secondary-container"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-12 px-6 rounded-xl bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-[15px] font-semibold transition-transform duration-150 active:scale-[0.98] cursor-pointer shadow-xs"
                >
                  {submitting
                    ? 'Saving...'
                    : editingId
                    ? 'Update Notice'
                    : 'Pin Notice'}
                </button>
              </form>
            </div>
          </section>

          {/* Pinboard of Posted Notices (7 cols) */}
          <section className="lg:col-span-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#6B5F4B]">Class Pinboard</p>
                <h2 className="font-fraunces text-[26px] font-semibold text-navy-ink">
                  Pinned Notices ({visibleNotices.length})
                </h2>
              </div>
              {classes.length > 1 && (
                <AnimatedSegmentedTabs
                  ariaLabel="Filter posted notices by class"
                  value={filterClassId}
                  onChange={setFilterClassId}
                  options={[
                    { key: 'all', label: 'All' },
                    ...classes.map((cls) => ({ key: cls.id, label: cls.name })),
                  ]}
                />
              )}
            </div>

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
            ) : visibleNotices.length === 0 ? (
              <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-10 text-center space-y-2 shadow-xs">
                <Bell className="w-8 h-8 text-[#8B7D63] mx-auto" aria-hidden="true" />
                <p className="font-fraunces text-lg font-semibold text-navy-ink">
                  {notices.length === 0 ? 'No notices pinned yet' : 'No notices for this class'}
                </p>
                <p className="text-sm text-[#5A5243]">
                  {notices.length === 0
                    ? 'Use the Notice Pad on the left to pin your first class announcement.'
                    : 'Try selecting All or pinning a notice for this class.'}
                </p>
              </div>
            ) : (
              <div className="space-y-5 pt-2">
                {visibleNotices.map((notice) => {
                  const cls = classMap.get(notice.class_id);

                  return (
                    <article
                      key={notice.id}
                      className={`desk-sticky-note relative rounded-sm p-6 pt-8 space-y-3 border ${
                        notice.urgent
                          ? 'bg-[#FFEBE6] border-[#E7A295]'
                          : 'bg-[#FEF1B3] border-[#E6CF73]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 top-0 h-5 border-b ${
                          notice.urgent
                            ? 'bg-[#F9D0C7]/75 border-[#E7A295]/70'
                            : 'bg-[#F8E284]/75 border-[#EAD271]/60'
                        }`}
                      />
                      <span
                        aria-hidden="true"
                        className={`absolute -top-2 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full border-2 shadow-sm flex items-center justify-center ${
                          notice.urgent
                            ? 'bg-[#C4321C] border-[#8F2211]'
                            : 'bg-cobalt border-[#1E44B8]'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-white/80" />
                      </span>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                          {notice.urgent && (
                            <span className="px-2.5 py-0.5 rounded bg-[#C4321C] text-white">
                              Urgent
                            </span>
                          )}
                          {cls && (
                            <span
                              className={
                                notice.urgent ? 'text-[#A22411]' : 'text-[#7A5B14]'
                              }
                            >
                              {cls.name}
                            </span>
                          )}
                          <time className="font-mono text-[#6B5F4B] font-normal tabular-nums">
                            {cls ? '· ' : ''}
                            {formatDateTime(notice.created_at)}
                          </time>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(notice)}
                            className="min-h-8 px-3 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white text-xs font-semibold text-navy-ink cursor-pointer"
                          >
                            Edit
                          </button>
                          {deleteConfirmId === notice.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(null)}
                                className="min-h-8 px-3 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] text-xs font-semibold text-navy-ink cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDelete(notice.id)}
                                className="min-h-8 px-3 rounded-lg bg-light-error text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(notice.id)}
                              className="min-h-8 px-3 rounded-lg border border-[#E7A295] bg-[#FFFDF8] hover:bg-[#FFEAE5] text-xs font-semibold text-[#8F2211] cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>

                      <h3 className="font-fraunces text-xl font-semibold text-navy-ink">
                        {notice.title}
                      </h3>
                      <p className="text-sm sm:text-base text-[#3D362A] whitespace-pre-line leading-relaxed">
                        {notice.body}
                      </p>

                      <span
                        aria-hidden="true"
                        className={`desk-sticky-peel absolute bottom-0 right-0 w-6 h-6 border-t border-l rounded-tl-md ${
                          notice.urgent
                            ? 'bg-gradient-to-tl from-[#E29A8C] via-[#F7CFC6] to-[#FFF2EE] border-[#E09B8D]'
                            : 'bg-gradient-to-tl from-[#E2C863] via-[#F7DF84] to-[#FEF7D4] border-[#DFC460]'
                        }`}
                      />
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </PageTransition>
    </main>
  );
}
