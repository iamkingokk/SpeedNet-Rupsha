export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_MONTH_RE = /^(\d{4})-(\d{2})$/;
const DMY_RE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/;
const LONG_DMY_RE = /^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function toIsoDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into day-first long form:
 * e.g. "2026-01-01" -> "1 January 2026", "2026-11-26" -> "26 November 2026".
 * Avoids Date timezone shifting by parsing parts directly.
 */
export function formatDisplayDate(
  iso: string | undefined | null,
  fallback = 'Not set',
): string {
  if (!iso) return fallback;
  const trimmed = iso.trim();
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) return trimmed;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return trimmed;
  return `${day} ${MONTH_NAMES[monthIdx]} ${year}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into numeric DD-MM-YYYY:
 * e.g. "2026-01-01" -> "01-01-2026", "2026-11-26" -> "26-11-2026".
 */
export function formatNumericDate(
  iso: string | undefined | null,
  fallback = 'Not set',
): string {
  if (!iso) return fallback;
  const trimmed = iso.trim();
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/**
 * Formats an ISO month string (YYYY-MM) into "November 2026".
 */
export function formatMonthYear(
  yyyyMm: string | undefined | null,
  fallback = '',
): string {
  if (!yyyyMm) return fallback;
  const trimmed = yyyyMm.trim();
  const match = ISO_MONTH_RE.exec(trimmed);
  if (!match) return trimmed;
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return trimmed;
  return `${MONTH_NAMES[monthIdx]} ${match[1]}`;
}

/**
 * Parses user-typed dates in DD-MM-YYYY, DD/MM/YYYY, "1 January 2026",
 * or YYYY-MM-DD format into canonical ISO "YYYY-MM-DD", or null if invalid.
 */
export function parseUserDateInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // DD-MM-YYYY or D/M/YYYY or DD.MM.YYYY
  const dmy = DMY_RE.exec(trimmed);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    return isValidCalendarDate(year, month, day)
      ? toIsoDate(year, month, day)
      : null;
  }

  // "1 January 2026" or "1 Jan 2026"
  const longDmy = LONG_DMY_RE.exec(trimmed);
  if (longDmy) {
    const day = Number(longDmy[1]);
    const monthWord = longDmy[2].toLowerCase();
    const year = Number(longDmy[3]);
    const monthIdx = MONTH_NAMES.findIndex(
      (m) =>
        m.toLowerCase() === monthWord ||
        m.toLowerCase().slice(0, 3) === monthWord,
    );
    if (monthIdx !== -1 && isValidCalendarDate(year, monthIdx + 1, day)) {
      return toIsoDate(year, monthIdx + 1, day);
    }
    return null;
  }

  // ISO YYYY-MM-DD fallback
  const iso = ISO_DATE_RE.exec(trimmed);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return isValidCalendarDate(year, month, day)
      ? toIsoDate(year, month, day)
      : null;
  }

  return null;
}

export interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

/**
 * Generates a 42-cell (6-week) Sunday-first calendar grid for a given year & 0-indexed month.
 */
export function getCalendarGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const startWeekday = firstOfMonth.getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const prevMonthDate = new Date(Date.UTC(year, monthIndex, 0));
  const prevYear = prevMonthDate.getUTCFullYear();
  const prevMonth = prevMonthDate.getUTCMonth() + 1;
  const daysInPrevMonth = prevMonthDate.getUTCDate();

  const nextMonthDate = new Date(Date.UTC(year, monthIndex + 1, 1));
  const nextYear = nextMonthDate.getUTCFullYear();
  const nextMonth = nextMonthDate.getUTCMonth() + 1;

  const cells: CalendarCell[] = [];

  // Leading days from previous month
  for (let i = startWeekday - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    cells.push({
      iso: toIsoDate(prevYear, prevMonth, day),
      day,
      inCurrentMonth: false,
    });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      iso: toIsoDate(year, monthIndex + 1, day),
      day,
      inCurrentMonth: true,
    });
  }

  // Trailing days from next month to fill 42 cells
  let trailingDay = 1;
  while (cells.length < 42) {
    cells.push({
      iso: toIsoDate(nextYear, nextMonth, trailingDay),
      day: trailingDay,
      inCurrentMonth: false,
    });
    trailingDay++;
  }

  return cells;
}
