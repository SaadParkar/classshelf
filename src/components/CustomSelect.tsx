import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface CustomSelectProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  leadingIcon?: React.ReactNode;
  className?: string;
  menuAlign?: 'left' | 'right';
}

export const CustomSelect = React.memo(function CustomSelect({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  disabled = false,
  size = 'md',
  leadingIcon,
  className = '',
  menuAlign = 'left',
}: CustomSelectProps) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value)
    )
  );

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  useEffect(() => {
    const idx = options.findIndex((o) => o.value === value);
    if (idx >= 0) setActiveIndex(idx);
  }, [value, options]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const commitSelection = (opt: SelectOption) => {
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || options.length === 0) return;

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = options[activeIndex];
      if (target) commitSelection(target);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const heightClass =
    size === 'sm' ? 'h-10 text-sm' : size === 'lg' ? 'h-12 text-[15px]' : 'h-11 text-sm';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        disabled={disabled || options.length === 0}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`w-full ${heightClass} px-3.5 rounded-xl border text-left flex items-center justify-between gap-2.5 font-medium transition-colors duration-150 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
          open
            ? 'bg-white border-cobalt text-navy-ink ring-[3px] ring-cobalt/15'
            : 'bg-[#FFFDF9] hover:bg-white border-[#D4CBB6] hover:border-[#BBAE93] text-navy-ink'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {leadingIcon && (
            <span className="text-[#7D725D] shrink-0 flex items-center" aria-hidden="true">
              {leadingIcon}
            </span>
          )}
          <span className={`truncate ${selectedOption ? 'text-navy-ink' : 'text-[#8A7F6B]'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#6B5F4B] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-cobalt' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && options.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          className={`cs-dropdown-panel cs-page-turn absolute z-50 mt-1.5 min-w-full w-max max-w-[min(22rem,90vw)] max-h-64 overflow-y-auto rounded-xl p-1.5 space-y-0.5 ${
            menuAlign === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt, idx) => {
            const selected = opt.value === value;
            const highlighted = idx === activeIndex;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => commitSelection(opt)}
                className={`px-3 py-2.5 rounded-lg flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  selected
                    ? 'bg-[#EBF0FD] text-light-on-primary-container'
                    : highlighted
                    ? 'bg-[#F5EFE0] text-navy-ink'
                    : 'text-navy-ink hover:bg-[#F5EFE0]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className={`text-sm truncate ${selected ? 'font-semibold' : 'font-medium'}`}>
                    {opt.label}
                  </p>
                  {opt.hint && (
                    <p className="text-[11px] text-[#6B5F4B] truncate mt-0.5">
                      {opt.hint}
                    </p>
                  )}
                </div>
                {selected && <Check className="w-4 h-4 text-cobalt shrink-0" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
});
