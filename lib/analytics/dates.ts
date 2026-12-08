import { addDays, differenceInCalendarDays, format, startOfMonth, subMonths, subYears } from 'date-fns';
import type { Period } from './model';

export const presets = {
  today: 'Today', yesterday: 'Yesterday', '7': 'Last 7 Days', '28': 'Last 28 Days',
  '30': 'Last 30 Days', '90': 'Last 90 Days', thisMonth: 'This Month', lastMonth: 'Last Month', custom: 'Custom',
};
export type Preset = keyof typeof presets;
export type ComparisonMode = 'previous' | 'year';
export const defaultAnalyticsDateRange = '28';
export const defaultComparison: ComparisonMode = 'previous';

const day = (date: Date) => format(date, 'yyyy-MM-dd');
// Noon keeps local calendar operations stable across daylight-saving transitions.
const parseDay = (date: string) => new Date(date + 'T12:00:00');

export function validDate(value: string) {
  if (!/^20\d\d-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseDay(value);
  return Number.isFinite(+date) && day(date) === value;
}

export function datesForPreset(preset: Exclude<Preset, 'custom'>, today: string): Period {
  const date = parseDay(today);
  if (preset === 'today') return { start: today, end: today };
  if (preset === 'yesterday') {
    const yesterday = day(addDays(date, -1));
    return { start: yesterday, end: yesterday };
  }
  if (preset === 'thisMonth') return { start: day(startOfMonth(date)), end: today };
  if (preset === 'lastMonth') return { start: day(startOfMonth(subMonths(date, 1))), end: day(addDays(startOfMonth(date), -1)) };
  return { start: day(addDays(date, 1 - Number(preset))), end: today };
}

export function periodLength(period: Period) {
  return differenceInCalendarDays(parseDay(period.end), parseDay(period.start)) + 1;
}

export function comparisonFor(period: Period, mode: ComparisonMode): Period {
  const start = parseDay(period.start);
  if (mode === 'year') return { start: day(subYears(start, 1)), end: day(subYears(parseDay(period.end), 1)) };
  return { start: day(addDays(start, -periodLength(period))), end: day(addDays(start, -1)) };
}

export function daysIn(period: Period) {
  const start = parseDay(period.start);
  return Array.from({ length: periodLength(period) }, (_, index) => day(addDays(start, index)));
}

export function alignedComparisonDays(period: Period, comparison: Period, mode: ComparisonMode): (string | undefined)[] {
  if (mode === 'previous') return daysIn(comparison);
  return daysIn(period).map(date => {
    const previous = day(subYears(parseDay(date), 1));
    return previous.slice(5) === date.slice(5) ? previous : undefined;
  });
}
