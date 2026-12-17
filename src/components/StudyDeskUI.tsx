import React from 'react';
import { ArrowRight, Bell, BookOpen, Download, Eye, Lock } from 'lucide-react';
import {
  formatBytes,
  formatDateTime,
  formatShortDate,
  getFileKind,
} from '@/src/lib/theme';
import { FileTypeIcon } from '@/src/components/FileTypeIcon';
import type { AppRoute } from '@/src/components/Navbar';
import type { ClassRow } from '@/src/types/database';

export const BOOK_SHELF_COLORS = [
  {
    cover: 'bg-[#0B7A65]',
    border: 'border-[#075849]',
    band: 'bg-[#0FA68A]',
    titleColor: 'text-white',
    metaColor: 'text-white/85',
    tabHex: 'bg-[#0FA68A]',
    backTint: 'bg-[#F2FBF8] border-[#B5DDD2]',
  },
  {
    cover: 'bg-[#E55637]',
    border: 'border-[#B83E23]',
    band: 'bg-[#FF785A]',
    titleColor: 'text-white',
    metaColor: 'text-white/90',
    tabHex: 'bg-[#FF6B4A]',
    backTint: 'bg-[#FFF6F3] border-[#E7C2B8]',
  },
  {
    cover: 'bg-[#264ECC]',
    border: 'border-[#183799]',
    band: 'bg-[#4169F0]',
    titleColor: 'text-white',
    metaColor: 'text-white/85',
    tabHex: 'bg-cobalt',
    backTint: 'bg-[#F4F7FE] border-[#C5D2F5]',
  },
  {
    cover: 'bg-[#C97B0C]',
    border: 'border-[#965B06]',
    band: 'bg-[#F5A524]',
    titleColor: 'text-navy-ink',
    metaColor: 'text-navy-ink/80',
    tabHex: 'bg-[#F5A524]',
    backTint: 'bg-[#FFFBEF] border-[#EAD59D]',
  },
] as const;

function matchIllustrationBookClass(
  classes: ClassRow[],
  regex: RegExp,
  fallbackPosition: number
): ClassRow | undefined {
  return (
    classes.find((c) => regex.test(c.name)) ||
    classes.find((c) => c.position === fallbackPosition)
  );
}

/**
 * Handcrafted pure CSS + crisp small SVG still life:
 * stacked books, ceramic mug, and tucked sticky notes — interactive shortcuts.
 */
export const DeskStillLifeIllustration = React.memo(function DeskStillLifeIllustration({
  bookLabels = ['MSc IT Reference', 'Sem 6 Lab Manual', 'Sem 5 Syllabus'],
  role = 'teacher',
  classes = [],
  onNavigate,
}: {
  bookLabels?: [string, string, string];
  role?: 'teacher' | 'student';
  classes?: ClassRow[];
  onNavigate?: (next: AppRoute) => void;
}) {
  const mscClass = matchIllustrationBookClass(classes, /msc/i, 2);
  const sem6Class = matchIllustrationBookClass(classes, /sem\s*6/i, 1);
  const sem5Class = matchIllustrationBookClass(classes, /sem\s*5/i, 0);

  const studentBookThemes = [
    {
      bg: 'bg-[#0FA68A] border-[#0B7A65]',
      text: 'text-white',
      widthClass: 'w-[160px] ml-2',
    },
    {
      bg: 'bg-[#FF6B4A] border-[#D84B2C]',
      text: 'text-navy-ink',
      widthClass: 'w-[168px] ml-1',
    },
    {
      bg: 'bg-[#2F5BEA] border-[#1E44B8]',
      text: 'text-white/95',
      widthClass: 'w-full',
    },
  ];

  const books: Array<{
    key: string;
    label: string;
    matchedClass: ClassRow | undefined;
    isJoinPrompt?: boolean;
    rowClass: string;
    spineLine: string;
    textClass: string;
    pageBoxClass: string;
    tilt?: string;
  }> =
    role === 'teacher'
      ? [
          {
            key: 'msc',
            label: bookLabels[0],
            matchedClass: mscClass,
            rowClass:
              'relative h-9 w-full rounded-l-md rounded-r-sm bg-[#2F5BEA] border border-[#1E44B8] shadow-sm flex items-center pl-4 pr-2 text-left',
            spineLine: 'w-1 h-6 bg-white/25 rounded-full mr-2 shrink-0',
            textClass: 'text-[10px] font-fraunces font-semibold text-white/95 tracking-wide truncate',
            pageBoxClass:
              'ml-auto w-8 h-6 rounded-r-sm bg-[#FFFDF7] border-l border-[#CBD5E1] shrink-0 flex items-center justify-center',
          },
          {
            key: 'sem6',
            label: bookLabels[1],
            matchedClass: sem6Class,
            rowClass:
              'relative h-8 w-[164px] ml-2 -mt-0.5 rounded-l-md rounded-r-sm bg-[#FF6B4A] border border-[#D84B2C] shadow-sm flex items-center pl-3.5 pr-2 text-left',
            spineLine: 'w-1 h-5 bg-white/30 rounded-full mr-2 shrink-0',
            textClass: 'text-[10px] font-fraunces font-semibold text-navy-ink truncate',
            pageBoxClass:
              'ml-auto w-7 h-5 rounded-r-sm bg-[#FFFDF7] border-l border-[#CBD5E1] shrink-0 flex items-center justify-center',
          },
          {
            key: 'sem5',
            label: bookLabels[2],
            matchedClass: sem5Class,
            rowClass:
              'relative h-8 w-[148px] ml-4 -mt-0.5 rounded-l-md rounded-r-sm bg-[#0FA68A] border border-[#0B7A65] shadow-sm flex items-center pl-3.5 pr-2 text-left',
            spineLine: 'w-1 h-5 bg-white/30 rounded-full mr-2 shrink-0',
            textClass: 'text-[10px] font-fraunces font-semibold text-white truncate',
            pageBoxClass:
              'ml-auto w-6 h-5 rounded-r-sm bg-[#FFFDF7] border-l border-[#CBD5E1] shrink-0 flex items-center justify-center',
            tilt: 'rotate(-1.2deg)',
          },
        ]
      : classes.length > 0
      ? classes.slice(0, 3).map((cls, idx) => {
          const theme =
            studentBookThemes[(cls.position ?? idx) % studentBookThemes.length];
          return {
            key: cls.id,
            label: cls.name,
            matchedClass: cls,
            rowClass: `relative h-9 ${theme.widthClass} ${
              idx > 0 ? '-mt-0.5' : ''
            } rounded-l-md rounded-r-sm ${theme.bg} border shadow-sm flex items-center pl-4 pr-2 text-left`,
            spineLine: 'w-1 h-6 bg-white/30 rounded-full mr-2 shrink-0',
            textClass: `text-[10px] font-fraunces font-semibold ${theme.text} truncate`,
            pageBoxClass:
              'ml-auto w-7 h-5 rounded-r-sm bg-[#FFFDF7] border-l border-[#CBD5E1] shrink-0 flex items-center justify-center',
            tilt: idx === 0 && classes.length > 1 ? 'rotate(-1deg)' : undefined,
          };
        })
      : [
          {
            key: 'join-room',
            label: 'Join Your Class',
            matchedClass: undefined,
            isJoinPrompt: true,
            rowClass:
              'relative h-9 w-[166px] ml-2 rounded-l-md rounded-r-sm bg-[#2F5BEA] border border-[#1E44B8] shadow-sm flex items-center pl-4 pr-2 text-left',
            spineLine: 'w-1 h-6 bg-white/25 rounded-full mr-2 shrink-0',
            textClass: 'text-[10px] font-fraunces font-semibold text-white truncate',
            pageBoxClass:
              'ml-auto w-7 h-5 rounded-r-sm bg-[#FFFDF7] border-l border-[#CBD5E1] shrink-0 flex items-center justify-center',
          },
        ];

  const handleBookClick = (matchedClass: ClassRow | undefined, isJoinPrompt?: boolean) => {
    if (!onNavigate) return;
    if (role === 'teacher') {
      if (matchedClass) {
        onNavigate({ page: 'admin-class', classId: matchedClass.id });
      } else {
        onNavigate({ page: 'admin-classes' });
      }
      return;
    }
    if (isJoinPrompt || !matchedClass) {
      onNavigate({ page: 'join' });
    } else {
      onNavigate({ page: 'subjects', classId: matchedClass.id });
    }
  };

  return (
    <div
      role="region"
      aria-label="Interactive desk shortcuts"
      className="relative w-full max-w-[330px] h-[168px] mx-auto lg:ml-auto lg:mr-0 select-none"
    >
      {/* Subtle desk shadow */}
      <div className="pointer-events-none absolute inset-x-4 bottom-2 h-3 rounded-full bg-[#B99E72]/25" />

      {/* Sticky notes fanned on the left -> Notices */}
      <button
        type="button"
        onClick={() =>
          onNavigate?.(role === 'teacher' ? { page: 'admin-notices' } : { page: 'notices' })
        }
        title="Open Notices"
        aria-label="Sticky notes: open Notices"
        className="desk-ill-item desk-ill-notes group absolute left-1 bottom-4 w-24 h-24 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF6EC] z-10 hover:z-30 focus-visible:z-30"
      >
        <span
          aria-hidden="true"
          className="absolute left-1 bottom-1 w-20 h-20 rounded-sm bg-[#FDE68A] border border-[#E6C762] shadow-sm p-2 block"
          style={{ transform: 'rotate(-7deg)' }}
        >
          <span className="block w-8 h-1 rounded-full bg-[#B45309]/35 mb-1.5" />
          <span className="block w-12 h-1 rounded-full bg-[#78350F]/25 mb-1" />
          <span className="block w-10 h-1 rounded-full bg-[#78350F]/20" />
        </span>
        <span
          aria-hidden="true"
          className="absolute left-6 bottom-3 w-20 h-20 rounded-sm bg-[#FFEDD5] border border-[#FDBA74] shadow-sm p-2 block"
          style={{ transform: 'rotate(4deg)' }}
        >
          <span className="block w-2 h-2 rounded-full bg-[#C4321C] mx-auto mb-1.5 shadow-2xs" />
          <span className="block w-12 h-1 rounded-full bg-[#9A3412]/30 mb-1" />
          <span className="block w-9 h-1 rounded-full bg-[#9A3412]/20" />
        </span>
        <span className="desk-ill-label pointer-events-none absolute -top-5 left-2 px-1.5 py-0.5 rounded bg-navy-ink text-white font-inter text-[10px] font-semibold whitespace-nowrap shadow-xs">
          Notices
        </span>
      </button>

      {/* Stacked hardcover books in center -> Joined class pages (or Teacher all classes) */}
      <div className="absolute left-20 bottom-4 w-44 z-20">
        {books.map((book) => {
          const tip = book.isJoinPrompt ? 'Join class' : 'Open class';
          return (
            <button
              key={book.key}
              type="button"
              onClick={() => handleBookClick(book.matchedClass, book.isJoinPrompt)}
              title={book.isJoinPrompt ? 'Join a Class' : `Open ${book.label}`}
              aria-label={
                book.isJoinPrompt ? 'Join Your Class' : `${book.label} — open class`
              }
              style={book.tilt ? { transform: book.tilt } : undefined}
              className={`desk-ill-item desk-ill-book group ${book.rowClass} hover:z-30 focus-visible:z-30 focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-1 focus-visible:ring-offset-[#FAF6EC]`}
            >
              <span aria-hidden="true" className={book.spineLine} />
              <span className={book.textClass}>{book.label}</span>
              <span aria-hidden="true" className={book.pageBoxClass}>
                {book.isJoinPrompt && <Lock className="w-2.5 h-2.5 text-[#5A5243]" />}
              </span>
              <span className="desk-ill-label pointer-events-none absolute -top-5 right-1 px-1.5 py-0.5 rounded bg-navy-ink text-white font-inter text-[10px] font-semibold whitespace-nowrap shadow-xs">
                {tip}
              </span>
            </button>
          );
        })}
      </div>

      {/* Ceramic mug on the right -> Upload (teacher) / Search (student) */}
      <button
        type="button"
        onClick={() =>
          onNavigate?.(role === 'teacher' ? { page: 'admin-upload' } : { page: 'search' })
        }
        title={role === 'teacher' ? 'Upload Material' : 'Search Notes'}
        aria-label={
          role === 'teacher'
            ? 'IT ceramic mug: open Upload Material'
            : 'IT ceramic mug: open Search'
        }
        className="desk-ill-item desk-ill-mug group absolute right-2 bottom-4 w-16 h-20 flex flex-col items-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF6EC] z-10 hover:z-30 focus-visible:z-30"
      >
        <svg
          width="36"
          height="24"
          viewBox="0 0 36 24"
          fill="none"
          aria-hidden="true"
          className="text-[#8E7A56]/55 mb-0.5"
        >
          <path
            d="M11 21C9 16 14 13 11 7M20 21C18 15 23 12 20 5M28 20C26 16 30 13 28 9"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <span className="relative w-12 h-12 rounded-b-xl rounded-t-sm bg-[#FFFDF8] border border-[#D4C7AD] shadow-sm flex items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute top-0.5 inset-x-1 h-1.5 rounded-full bg-[#925400]/25"
          />
          <span
            aria-hidden="true"
            className="absolute -right-2.5 top-2.5 w-3 h-6 rounded-r-full border-2 border-[#D4C7AD] bg-transparent"
          />
          <span className="font-fraunces text-[11px] font-semibold text-[#6E6049]">IT</span>
        </span>
        <span className="desk-ill-label pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-navy-ink text-white font-inter text-[10px] font-semibold whitespace-nowrap shadow-xs">
          {role === 'teacher' ? 'Upload' : 'Search'}
        </span>
      </button>
    </div>
  );
});

export const WoodenShelfPlank = React.memo(function WoodenShelfPlank() {
  return (
    <div
      aria-hidden="true"
      className="wooden-shelf-plank h-5 rounded-md border-t border-[#D8A76E] -mt-1 relative z-10"
    />
  );
});

export const PinnedNoticeCard = React.memo(function PinnedNoticeCard({
  title,
  body,
  classNameLabel,
  timestamp,
  urgent,
  onClick,
}: {
  title: string;
  body: string;
  classNameLabel?: string;
  timestamp?: string;
  urgent?: boolean;
  onClick?: () => void;
}) {
  const Wrapper = onClick ? 'button' : 'article';
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`desk-sticky-note relative w-full text-left rounded-sm p-6 pt-8 flex flex-col justify-between border ${
        urgent
          ? 'bg-[#FFEBE6] border-[#E7A295]'
          : 'bg-[#FEF1B3] border-[#E6CF73]'
      } ${onClick ? 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt' : ''}`}
    >
      {/* Adhesive top strip */}
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-5 border-b ${
          urgent
            ? 'bg-[#F9D0C7]/75 border-[#E7A295]/70'
            : 'bg-[#F8E284]/75 border-[#EAD271]/60'
        }`}
      />
      {/* Pushpin at top center */}
      <span
        aria-hidden="true"
        className={`absolute -top-2 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full border-2 shadow-sm flex items-center justify-center ${
          urgent
            ? 'bg-[#C4321C] border-[#8F2211]'
            : 'bg-cobalt border-[#1E44B8]'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-white/80" />
      </span>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span
            className={`font-semibold inline-flex items-center gap-1.5 ${
              urgent ? 'text-[#A22411]' : 'text-[#7A5B14]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {urgent ? 'Urgent · ' : ''}
              {classNameLabel || 'Notice'}
            </span>
          </span>
          {timestamp && (
            <time className="font-mono text-[11px] text-[#6B5F4B] tabular-nums">
              {formatDateTime(timestamp)}
            </time>
          )}
        </div>

        <h3 className="font-fraunces text-[20px] font-semibold text-navy-ink leading-snug">
          {title}
        </h3>
        <p className="text-sm text-[#4B4438] whitespace-pre-line leading-relaxed">
          {body}
        </p>
      </div>

      {/* Peeling Bottom-Right Corner */}
      <span
        aria-hidden="true"
        className={`desk-sticky-peel absolute bottom-0 right-0 w-7 h-7 border-t border-l rounded-tl-md ${
          urgent
            ? 'bg-gradient-to-tl from-[#E29A8C] via-[#F7CFC6] to-[#FFF2EE] border-[#E09B8D]'
            : 'bg-gradient-to-tl from-[#E2C863] via-[#F7DF84] to-[#FEF7D4] border-[#DFC460]'
        }`}
      />
    </Wrapper>
  );
});

export const SubjectIndexTabCard = React.memo(function SubjectIndexTabCard({
  subjectName,
  classNameLabel,
  unitCount,
  fileCount,
  reviewedCount,
  colorIndex = 0,
  onClick,
}: {
  subjectName: string;
  classNameLabel?: string;
  unitCount: number;
  fileCount: number;
  reviewedCount?: number;
  colorIndex?: number;
  onClick: () => void;
}) {
  const palette = BOOK_SHELF_COLORS[Math.abs(colorIndex) % BOOK_SHELF_COLORS.length];
  const hasProgress = typeof reviewedCount === 'number' && fileCount > 0;
  const pct = hasProgress ? Math.min(100, Math.round((reviewedCount / fileCount) * 100)) : 0;

  return (
    <button
      type="button"
      onClick={onClick}
      className="desk-index-stack relative w-full text-left flex flex-col justify-end pt-4 min-h-[188px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt rounded-xl group"
    >
      {/* Back divider card */}
      <div
        aria-hidden="true"
        className={`desk-index-back-1 absolute inset-x-2 top-1 bottom-2 rounded-xl border ${palette.backTint}`}
      />

      {/* Front archival index card with top tab */}
      <div className="desk-index-front relative w-full flex-1 rounded-xl bg-[#FFFDF8] border border-[#D4CBB6] p-5 pt-6 flex flex-col justify-between shadow-xs">
        <span
          className={`absolute -top-3.5 left-4 h-4 px-3 rounded-t-md ${palette.tabHex} text-[10px] font-semibold ${palette.titleColor} flex items-center max-w-[75%] truncate`}
        >
          {classNameLabel || 'Subject'}
        </span>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-cobalt inline-flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="tabular-nums">
              {unitCount} {unitCount === 1 ? 'Unit' : 'Units'}
            </span>
          </p>
          <h3 className="font-fraunces text-[19px] font-semibold text-navy-ink leading-snug group-hover:text-cobalt transition-colors line-clamp-2">
            {subjectName}
          </h3>
        </div>

        <div className="mt-4 space-y-2.5">
          {hasProgress && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#6B5F4B] tabular-nums">
                <span>
                  {reviewedCount}/{fileCount} reviewed
                </span>
                <span>{pct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#EFE7D5] overflow-hidden">
                <div
                  className="h-full w-full rounded-full bg-[#0FA68A] origin-left transition-transform duration-150"
                  style={{ transform: `scaleX(${pct / 100})` }}
                />
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-dashed border-[#DFD5C0] flex items-center justify-between gap-2 text-xs font-semibold text-navy-ink">
            <span className="tabular-nums text-[#6B5F4B]">
              {fileCount} {fileCount === 1 ? 'Note' : 'Notes'}
            </span>
            <span className="inline-flex items-center gap-1 text-cobalt">
              <span>Open folder</span>
              <ArrowRight
                className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
          </div>
        </div>
      </div>
    </button>
  );
});

export const PaperNoteSheetCard = React.memo(function PaperNoteSheetCard({
  index,
  title,
  mimeType,
  path,
  sizeBytes,
  createdAt,
  classNameLabel,
  unitTitle,
  subjectName,
  pinned,
  reviewed,
  downloading,
  onView,
  onDownload,
}: {
  index: number;
  title: string;
  mimeType: string;
  path: string;
  sizeBytes: number | null;
  createdAt: string;
  classNameLabel?: string;
  unitTitle?: string;
  subjectName?: string;
  pinned?: boolean;
  reviewed?: boolean;
  downloading?: boolean;
  onView: () => void;
  onDownload: () => void;
}) {
  const kind = getFileKind(mimeType, path);

  return (
    <article
      data-fan-idx={index % 6}
      className="paper-fan-sheet bg-[#FFFDF9] border border-[#DDD2BA] rounded-xl p-5 flex flex-col justify-between gap-4"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <FileTypeIcon kind={kind} size="md" />
          <div className="flex items-center gap-2 text-xs font-semibold">
            {reviewed && (
              <span className="text-[#0B7A65] bg-[#E8F7F2] px-2 py-0.5 rounded">
                Reviewed ✓
              </span>
            )}
            {pinned && (
              <span className="text-[#925400]">Pinned</span>
            )}
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={onView}
            className="font-fraunces font-semibold text-[18px] leading-snug text-navy-ink hover:text-cobalt text-left line-clamp-2 transition-colors cursor-pointer"
          >
            {title}
          </button>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs tabular-nums">
            {classNameLabel && (
              <span className="font-semibold text-cobalt bg-[#EBF0FD] px-2 py-0.5 rounded">
                {classNameLabel}
              </span>
            )}
            {unitTitle && (
              <span className="font-semibold text-navy-ink bg-[#FDE68A]/75 px-2 py-0.5 rounded">
                {unitTitle}
              </span>
            )}
            {subjectName && (
              <span className="font-medium text-[#5A5243]">{subjectName}</span>
            )}
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-dashed border-[#E3D9C3] flex items-center justify-between gap-2">
        <span className="text-xs text-[#6B5F4B] tabular-nums truncate">
          {formatBytes(sizeBytes)} · {formatShortDate(createdAt)}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onView}
            className="min-h-8 px-2.5 rounded-lg border border-[#D8CEB8] bg-white hover:bg-[#F6F1E4] text-xs font-semibold text-navy-ink inline-flex items-center gap-1 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>View</span>
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={onDownload}
            className="min-h-8 px-2.5 rounded-lg bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{downloading ? '...' : 'Save'}</span>
          </button>
        </div>
      </div>
    </article>
  );
});
