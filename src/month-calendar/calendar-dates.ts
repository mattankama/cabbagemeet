/**
 * Calendar arithmetic on `IsoDate`s. A date is a calendar value, never an instant: each
 * is read as midnight UTC and formatted in UTC, so no time zone can shift it.
 */
import type { IsoDate } from '../event/event';

/** A month of the calendar, as `YYYY-MM`. */
export type IsoMonth = string;

/** Midnight UTC on a date. */
export function utcDate(date: IsoDate): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

function isoDate(year: number, monthIndex: number, day: number): IsoDate {
  const date = new Date(Date.UTC(year, monthIndex, day));
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** The month a date is in. */
export const monthOf = (date: IsoDate): IsoMonth => date.slice(0, 7);

/** The first date of a month. */
export const firstOf = (month: IsoMonth): IsoDate => `${month}-01`;

/** The number of days in a month. */
export function daysIn(month: IsoMonth): number {
  const first = utcDate(firstOf(month));
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
}

/** The weekday of a date: 0 for Sunday to 6 for Saturday. */
export const weekdayOf = (date: IsoDate) => utcDate(date).getUTCDay();

/** The date `days` days after `date` (before it when negative). */
export function addDays(date: IsoDate, days: number): IsoDate {
  const from = utcDate(date);
  return isoDate(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + days);
}

/**
 * The same day `months` months after `date` (before it when negative), or the last day
 * of that month when it's shorter: 31 January plus a month is 28 or 29 February.
 */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const from = utcDate(date);
  const month = monthOf(isoDate(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
  return `${month}-${pad(Math.min(from.getUTCDate(), daysIn(month)))}`;
}
