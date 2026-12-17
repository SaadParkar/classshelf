import React from 'react';

export const EASE_SETTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function PageTransition({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`cs-page-turn ${className}`}>{children}</div>;
}

export function StaggerList({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
  stagger?: number;
}) {
  return <div className={className}>{children}</div>;
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

export interface SegmentedTabOption<T extends string> {
  key: T;
  label: string;
}

export const AnimatedSegmentedTabs = React.memo(function AnimatedSegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  options: readonly SegmentedTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFE7D5] border border-[#D8CEB8] ${className}`}
    >
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <button
            key={opt.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.key)}
            className={`min-h-9 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              active
                ? 'bg-cobalt text-white shadow-2xs'
                : 'text-[#5A5243] hover:text-navy-ink'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}) as <T extends string>(props: {
  options: readonly SegmentedTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) => React.ReactElement;

export function AnimatedModal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[#1A150D]/45"
        aria-hidden="true"
      />
      <div
        className={`cs-page-turn relative z-10 w-full ${maxWidth} bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-6 shadow-xl`}
      >
        {children}
      </div>
    </div>
  );
}

export function SkeletonRow({ count = 3 }: { count?: number }) {
  return (
    <div className="bg-[#FFFDF8] border border-[#DFD5C0] rounded-2xl p-5 space-y-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 flex-1">
            <div className="w-12 h-12 rounded-lg bg-[#EFE7D6] shrink-0" />
            <div className="space-y-2 flex-1 max-w-md">
              <div className="h-4 rounded bg-[#EFE7D6] w-3/4" />
              <div className="h-3 rounded bg-[#F5EFE2] w-1/2" />
            </div>
          </div>
          <div className="h-9 w-24 rounded-lg bg-[#EFE7D6] shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-48 rounded-2xl bg-[#FFFDF8] border border-[#DFD5C0] p-6 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="h-4 w-20 rounded bg-[#EFE7D6]" />
            <div className="h-6 w-2/3 rounded bg-[#EFE7D6]" />
          </div>
          <div className="h-9 w-24 rounded-lg bg-[#F5EFE2] self-end" />
        </div>
      ))}
    </div>
  );
}
