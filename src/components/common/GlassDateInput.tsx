import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { TODAY_ISO } from '../../data/seedData';
import {
  formatDisplayDate,
  formatNumericDate,
  getCalendarGrid,
  MONTH_NAMES,
  parseUserDateInput,
} from '../../utils/dateFormat';

interface GlassDateInputProps {
  id?: string;
  value: string;
  onChange: (isoDate: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  size?: 'sm' | 'md';
  hasError?: boolean;
  allowClear?: boolean;
  disabled?: boolean;
  className?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const YEARS = Array.from({ length: 16 }, (_, i) => 2020 + i);

function parseIsoParts(iso: string): { year: number; monthIndex: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (match) {
    return { year: Number(match[1]), monthIndex: Number(match[2]) - 1 };
  }
  const fallback = /^(\d{4})-(\d{2})-(\d{2})$/.exec(TODAY_ISO);
  return {
    year: fallback ? Number(fallback[1]) : 2026,
    monthIndex: fallback ? Number(fallback[2]) - 1 : 10,
  };
}

/**
 * Fully interactive frosted-glass date picker with a portaled calendar popover
 * and direct dd-mm-yyyy text input. Works reliably inside cross-origin iframes
 * and overflow containers where native showPicker() is blocked, while always
 * displaying dates in "1 January 2026" format.
 */
export const GlassDateInput: React.FC<GlassDateInputProps> = ({
  id,
  value,
  onChange,
  ariaLabel,
  placeholder = 'dd-mm-yyyy',
  size = 'md',
  hasError = false,
  allowClear = false,
  disabled = false,
  className = '',
}) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(() => parseIsoParts(value).year);
  const [viewMonth, setViewMonth] = useState(
    () => parseIsoParts(value).monthIndex,
  );
  const [typedText, setTypedText] = useState(() =>
    value ? formatNumericDate(value) : '',
  );
  const [typedError, setTypedError] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
  }>({ top: 0, left: 0 });

  const [popWidth, setPopWidth] = useState(296);

  const updatePopoverPosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = Math.min(312, Math.max(264, window.innerWidth - 20));
    const popHeight = 412;
    setPopWidth(width);

    let left = rect.left;
    if (window.innerWidth < 400) {
      left = Math.max(10, Math.round((window.innerWidth - width) / 2));
    } else if (left + width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - width - 12);
    }

    const spaceBelow = window.innerHeight - rect.bottom;
    let top = rect.bottom + 6;
    if (spaceBelow < popHeight && rect.top > popHeight) {
      top = rect.top - popHeight - 6;
    } else if (top + popHeight > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - popHeight - 8);
    }

    setCoords({ top, left });
  };

  const handleOpenToggle = () => {
    if (disabled) return;
    if (!open) {
      const parts = parseIsoParts(value);
      setViewYear(parts.year);
      setViewMonth(parts.monthIndex);
      setTypedText(value ? formatNumericDate(value) : '');
      setTypedError(false);
      updatePopoverPosition();
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  // Reposition on scroll/resize and close on Escape or outside click
  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleReposition = () => updatePopoverPosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open]);

  const cells = useMemo(
    () => getCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const handleSelectIso = (iso: string) => {
    onChange(iso);
    setTypedText(formatNumericDate(iso));
    setTypedError(false);
    setOpen(false);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => Math.max(2020, y - 1));
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => Math.min(2035, y + 1));
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const applyTypedDate = () => {
    const trimmed = typedText.trim();
    if (!trimmed) {
      if (allowClear) {
        onChange('');
        setTypedError(false);
        setOpen(false);
      }
      return;
    }
    const parsed = parseUserDateInput(trimmed);
    if (parsed) {
      handleSelectIso(parsed);
    } else {
      setTypedError(true);
    }
  };

  const sizeClasses =
    size === 'sm'
      ? 'px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[42px] sm:min-h-0 text-[13px] sm:text-xs rounded-lg gap-1.5 min-w-0 sm:min-w-[148px]'
      : 'px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl gap-2 min-w-0 sm:min-w-[168px]';

  const clearPadClass = allowClear && value && !disabled ? 'pr-9' : '';

  const borderClasses = hasError
    ? 'border-red-400 focus:ring-red-200'
    : open
      ? 'border-blue-500/80 ring-2 ring-blue-500/20 bg-white/95'
      : 'border-white/75 focus:border-blue-500/70 focus:ring-blue-500/15';

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleOpenToggle}
        className={`w-full flex items-center justify-between text-left bg-white/75 backdrop-blur-md border shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] focus:outline-none focus:ring-2 transition-all ${sizeClasses} ${clearPadClass} ${borderClasses} ${
          disabled
            ? 'opacity-60 cursor-not-allowed'
            : 'cursor-pointer hover:bg-white/90'
        }`}
      >
        <span
          className={`flex items-center gap-1.5 truncate ${
            value ? 'text-slate-900 font-medium' : 'text-slate-400'
          }`}
        >
          <Calendar
            className={`shrink-0 text-blue-600/80 ${
              size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'
            }`}
            aria-hidden="true"
          />
          <span className="truncate whitespace-nowrap tabular-nums">
            {value ? formatDisplayDate(value) : placeholder}
          </span>
        </span>
      </button>

      {allowClear && value && !disabled && (
        <button
          type="button"
          aria-label={ariaLabel ? `Clear ${ariaLabel}` : 'Clear date'}
          onClick={(e) => {
            e.stopPropagation();
            onChange('');
            setOpen(false);
          }}
          className="absolute right-1 p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={ariaLabel ? `${ariaLabel} calendar` : 'Choose date'}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${popWidth}px`,
            }}
            className="z-[9999] glass-modal rounded-2xl p-3.5 shadow-2xl border border-white/85 select-none max-h-[90dvh] overflow-y-auto"
          >
            {/* Quick Direct Typing Row (dd-mm-yyyy) */}
            <div className="mb-3">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  aria-label="Type date as dd-mm-yyyy"
                  value={typedText}
                  onChange={(e) => {
                    setTypedText(e.target.value);
                    setTypedError(false);
                    const liveParsed = parseUserDateInput(e.target.value);
                    if (liveParsed) {
                      const parts = parseIsoParts(liveParsed);
                      setViewYear(parts.year);
                      setViewMonth(parts.monthIndex);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      applyTypedDate();
                    }
                  }}
                  placeholder="dd-mm-yyyy (e.g. 01-01-2026)"
                  className={`flex-1 min-w-0 px-2.5 py-2 sm:py-1.5 text-xs font-mono rounded-lg border bg-white/90 focus:outline-none focus:ring-2 tabular-nums ${
                    typedError
                      ? 'border-rose-400 focus:ring-rose-200'
                      : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20'
                  }`}
                />
                <button
                  type="button"
                  onClick={applyTypedDate}
                  className="px-3.5 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-lg cursor-pointer shrink-0"
                >
                  Set
                </button>
              </div>
              {typedError && (
                <p className="text-xs text-rose-600 mt-1">
                  Use dd-mm-yyyy (e.g. 01-01-2026) or 1 January 2026
                </p>
              )}
            </div>

            {/* Month & Year Navigation */}
            <div className="flex items-center justify-between gap-1.5 mb-2.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={handlePrevMonth}
                className="p-2 min-w-[42px] min-h-[42px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 flex-1 justify-center">
                <select
                  aria-label="Select month"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="px-2 py-2 sm:py-1 text-xs font-semibold text-slate-800 rounded-lg border border-slate-200/80 bg-white/85 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Select year"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="px-2 py-2 sm:py-1 text-xs font-mono font-semibold text-slate-800 rounded-lg border border-slate-200/80 bg-white/85 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer tabular-nums"
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                aria-label="Next month"
                onClick={handleNextMonth}
                className="p-2 min-w-[42px] min-h-[42px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 mb-1 text-center">
              {WEEKDAYS.map((wd) => (
                <span
                  key={wd}
                  className="text-xs sm:text-[11px] font-semibold text-slate-400 py-1"
                >
                  {wd}
                </span>
              ))}
            </div>

            {/* Calendar Day Grid */}
            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell) => {
                const isSelected = value === cell.iso;
                const isToday = cell.iso === TODAY_ISO;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    aria-label={formatDisplayDate(cell.iso)}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectIso(cell.iso)}
                    className={`h-10 sm:h-8 w-full rounded-lg text-sm sm:text-xs font-medium tabular-nums transition-all cursor-pointer flex items-center justify-center ${
                      isSelected
                        ? 'glass-btn-primary text-white font-bold shadow-sm'
                        : cell.inCurrentMonth
                          ? isToday
                            ? 'bg-blue-50 text-blue-700 font-bold ring-1 ring-blue-400/70 hover:bg-blue-100'
                            : 'text-slate-800 hover:bg-blue-50/90 hover:text-blue-700'
                          : 'text-slate-400 hover:bg-slate-100/70'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            {/* Footer Shortcuts */}
            <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => handleSelectIso(TODAY_ISO)}
                className="py-1.5 px-1 font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
              >
                Today ({formatDisplayDate(TODAY_ISO)})
              </button>
              <div className="flex items-center gap-3">
                {allowClear && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('');
                      setOpen(false);
                    }}
                    className="py-1.5 px-1 font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="py-1.5 px-1 font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
