import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closedLabel,
  dateTime,
  followUpLabel,
  fullDate,
  longDate,
  money,
  moneyShort,
  monthName,
  percent,
  personName,
  plural,
  shortDate,
  today,
  todayISO,
} from './format';

describe('money', () => {
  it('shows whole dollars with the currency', () => {
    expect(money(12_500)).toBe('$12,500');
    expect(money(0)).toBe('$0');
    expect(money(1_101_500)).toBe('$1,101,500');
  });

  it('shortens for chart axes but keeps the currency', () => {
    expect(moneyShort(950)).toBe('$950');
    expect(moneyShort(120_000)).toBe('$120K');
    expect(moneyShort(1_200_000)).toBe('$1.2M');
    expect(moneyShort(2_000_000)).toBe('$2M');
    expect(moneyShort(0)).toBe('$0');
  });
});

describe('dates and times', () => {
  it('runs in a time zone behind UTC, where a date read as UTC shows the day before', () => {
    expect(new Date('2026-12-01').getDate()).toBe(30);
  });

  it('shows the right day even so', () => {
    expect(longDate('2026-12-01')).toBe('Dec 1, 2026');
    expect(shortDate('2026-12-01')).toBe('Dec 1');
    expect(closedLabel('won', '2026-12-01')).toBe('Won Dec 1');
    expect(closedLabel('lost', '2026-11-28')).toBe('Lost Nov 28');
  });

  it('shows times as local, with no zone', () => {
    expect(dateTime('2026-12-01T15:20:00')).toBe('Dec 1, 2026 at 3:20 PM');
    expect(dateTime('2026-12-01T00:05:00')).toBe('Dec 1, 2026 at 12:05 AM');
  });

  it('names months', () => {
    expect(monthName('2026-01')).toBe('Jan');
    expect(monthName('2026-01', 'letter')).toBe('J');
    expect(monthName('2026-12', 'long')).toBe('December 2026');
  });

  it('writes the dashboard date line', () => {
    expect(fullDate(new Date(2026, 11, 1))).toBe('Tuesday, December 1, 2026');
  });
});

describe('people (PE3, SD8)', () => {
  it('names a person, or the sample data, which no one added', () => {
    expect(personName('Maya Chen')).toBe('Maya Chen');
    expect(personName('sam@example.com')).toBe('sam@example.com');
    expect(personName(null)).toBe('Sample data');
  });
});

describe('the clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 1, 23, 30));
  });
  afterEach(() => vi.useRealTimers());

  it('reads today as a local date, even late in the evening', () => {
    expect(todayISO()).toBe('2026-12-01');
    expect(today().getHours()).toBe(0);
  });
});

describe('follow-ups', () => {
  const from = new Date(2026, 11, 1);
  it.each([
    ['2026-12-01', 'Due today'],
    ['2026-12-02', 'Due tomorrow'],
    ['2026-12-04', 'Due in 3 days'],
    ['2026-12-08', 'Due in 7 days'],
    ['2026-12-12', 'Due Dec 12'],
    ['2027-01-05', 'Due Jan 5, 2027'],
    ['2026-11-30', '1 day overdue'],
    ['2026-11-29', '2 days overdue'],
  ])('%s is "%s"', (iso, label) => {
    expect(followUpLabel(iso, false, from)).toBe(label);
  });

  it('says Done once ticked', () => {
    expect(followUpLabel('2026-11-29', true, from)).toBe('Done');
  });
});

describe('percentages and plurals', () => {
  it('writes percentages like 75%', () => {
    expect(percent(75)).toBe('75%');
    expect(percent(0)).toBe('0%');
  });

  it('picks singular or plural, with thousands separators', () => {
    expect(plural(1, 'deal', 'deals')).toBe('1 deal');
    expect(plural(0, 'deal', 'deals')).toBe('0 deals');
    expect(plural(2340, 'deal', 'deals')).toBe('2,340 deals');
  });
});
