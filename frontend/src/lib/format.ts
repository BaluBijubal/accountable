/**
 * Money, dates, times, follow-up labels, percentages and plurals, so they look the same
 * everywhere. Also `today()` and `now()`: the only places the frontend reads the clock.
 *
 * Dates from the API are read with date-fns `parseISO`, never `new Date(string)`, which
 * treats "2026-12-01" as UTC midnight and shows the day before west of Greenwich.
 * Dates and times from the API are the team's, and show as they are. Today is this computer's
 * (concern 23).
 */
import { differenceInCalendarDays, format, parseISO, startOfToday } from 'date-fns';

// ------------------------------------------------------------------ the clock

/** Today, at local midnight. */
export function today(): Date {
  return startOfToday();
}

/** Today as "2026-12-01", the API's date format. */
export function todayISO(): string {
  return format(today(), 'yyyy-MM-dd');
}

/**
 * Now, for a date-and-time input: "2026-12-01T15:20", on a clock `utcOffset` minutes ahead of
 * UTC: the team's (concern 23), or this browser's by default.
 */
export function nowInput(utcOffset = -new Date().getTimezoneOffset()): string {
  return new Date(Date.now() + utcOffset * 60_000).toISOString().slice(0, 16);
}

// ------------------------------------------------------------------ money and numbers

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** $12,500. Always whole dollars, always with the currency. */
export function money(n: number): string {
  return `${n < 0 ? '-' : ''}$${whole.format(Math.abs(Math.round(n)))}`;
}

/** $950, $120K, $1.2M: for chart axes, where space is short. */
export function moneyShort(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n)}`;
}

export function count(n: number): string {
  return whole.format(n);
}

export function percent(n: number): string {
  return `${Math.round(n)}%`;
}

/** "1 deal", "2,340 deals". */
export function plural(n: number, one: string, many: string): string {
  return `${count(n)} ${n === 1 ? one : many}`;
}

// ------------------------------------------------------------------ people

/** Who added or changed something: their name, or "Sample data" for the sample data, which no one added (PE3, SD8). */
export function personName(name: string | null): string {
  return name ?? 'Sample data';
}

// ------------------------------------------------------------------ dates and times

/** "Dec 1, 2026". */
export function longDate(iso: string): string {
  return format(parseISO(iso), 'MMM d, yyyy');
}

/** "Dec 1". */
export function shortDate(iso: string): string {
  return format(parseISO(iso), 'MMM d');
}

/** "Dec 1, 2026 at 3:20 PM". */
export function dateTime(iso: string): string {
  return format(parseISO(iso), "MMM d, yyyy 'at' h:mm a");
}

/** "Tuesday, December 1, 2026", for the dashboard's date line. */
export function fullDate(date: Date): string {
  return format(date, 'EEEE, MMMM d, yyyy');
}

/** "Won Dec 1" or "Lost Nov 28", on closed cards. */
export function closedLabel(stage: 'won' | 'lost', iso: string): string {
  return `${stage === 'won' ? 'Won' : 'Lost'} ${shortDate(iso)}`;
}

/** "2026-01" to "Jan", "J" or "January 2026". */
export function monthName(month: string, style: 'short' | 'letter' | 'long' = 'short'): string {
  const date = parseISO(`${month}-01`);
  if (style === 'letter') return format(date, 'MMMMM');
  if (style === 'long') return format(date, 'MMMM yyyy');
  return format(date, 'MMM');
}

/** Whole days from `from` to the date `iso`. */
export function daysUntil(iso: string, from: Date = today()): number {
  return differenceInCalendarDays(parseISO(iso), from);
}

/** A follow-up's label: Due today, Due tomorrow, Due in 3 days, Due Dec 12, 1 day overdue, 2 days overdue or Done. */
export function followUpLabel(iso: string, done = false, from: Date = today()): string {
  if (done) return 'Done';
  const days = daysUntil(iso, from);
  if (days < 0) return `${plural(-days, 'day', 'days')} overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days <= 7) return `Due in ${days} days`;
  const date = parseISO(iso);
  return `Due ${format(date, date.getFullYear() === from.getFullYear() ? 'MMM d' : 'MMM d, yyyy')}`;
}

/** The value of a date-and-time input for an API time: "2026-12-01T15:20". */
export function toDateTimeInput(iso: string): string {
  return format(parseISO(iso), "yyyy-MM-dd'T'HH:mm");
}
