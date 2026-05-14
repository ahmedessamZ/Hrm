// TODO: pass timeZone from Settings (M027) once available; currently uses browser local time
export function formatTime(dateStr: string, locale?: string): string {
  if (!dateStr) return '—';
  // Accept ISO timestamp or HH:mm:ss
  const date = dateStr.includes('T') || dateStr.includes('Z')
    ? new Date(dateStr)
    : new Date(`1970-01-01T${dateStr}`);
  if (isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale ?? 'en', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDate(dateStr: string, locale: string): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(dateStr: string, locale: string): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Format a `Date` as `YYYY-MM-DD` in the local calendar (no timezone conversion).
 * Use for any date-only API param or URL search param.
 */
export function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Parse a `YYYY-MM-DD` string into a `Date` at local midnight (avoids the UTC
 * shift that `new Date('2026-01-15')` introduces in some timezones).
 */
export function fromYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

/** Whole-day count between two dates (b - a), positive when b is later than a. */
export function diffDays(a: Date, b: Date): number {
  const ms = b.getTime() - a.getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

/**
 * Maximum date-range span enforced by the M21 attendance page (Q5 clarification —
 * spec.md). Beyond this, the date-range picker disables out-of-range end dates
 * and the page-level URL parser clamps the end date.
 */
export const ATTENDANCE_MAX_RANGE_DAYS = 366;

/**
 * Sunday-anchored start of week — matches the Arabic / Egyptian conventional
 * week, which is what HRM uses for its calendar surfaces. Returns a NEW date
 * (does not mutate the input).
 */
export function startOfWeekSunday(d: Date): Date {
  const out = new Date(d);
  out.setDate(out.getDate() - out.getDay());
  return out;
}

/** Returns the first day of the calendar month containing `d`. */
export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Current month as `YYYY-MM` string in local calendar. */
export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
