/**
 * The event's dates and times as the host's calendar and clock show them, in the device
 * locale's format. They're never converted between time zones: each is a UTC instant
 * formatted in UTC, so the viewer's own time zone can't shift it, and the host's time zone
 * isn't needed (a doctored event link could name one `Intl` doesn't know).
 */
import type { IsoDate } from './event';

/** Midnight UTC on a date: the instant to format a calendar date by, in UTC. */
export function utcDate(date: IsoDate): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** A clock time, `minutes` after midnight on a day in UTC. */
const utcTime = (minutes: number) => new Date(Date.UTC(2000, 0, 1, 0, minutes));

/** Formats in UTC, in the device locale. */
const format = (options: Intl.DateTimeFormatOptions, instant: Date) =>
  new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(instant);

/** Whether the device locale's clock is 12-hour ("9:30 AM") rather than 24-hour ("09:30"). */
function twelveHourClock(): boolean {
  const { hourCycle } = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
  return hourCycle === 'h11' || hourCycle === 'h12';
}

/** The device locale's clock: "9:30 AM" where it uses 12-hour time, "09:30" where it doesn't. */
function clockOptions(): Intl.DateTimeFormatOptions {
  return twelveHourClock()
    ? { hour: 'numeric', minute: '2-digit' }
    : { hour: '2-digit', minute: '2-digit' };
}

/** A date by name: "Monday, February 1" in en-US, "Monday 1 February" in en-GB. */
export function dateName(date: IsoDate): string {
  return format({ weekday: 'long', month: 'long', day: 'numeric' }, utcDate(date));
}

/** A clock time, `minutes` after midnight (1440 is the midnight that ends the day). */
export function clockTime(minutes: number): string {
  return format(clockOptions(), utcTime(minutes));
}

/**
 * An hour as a time gutter labels it, `minutes` after midnight: "9 AM" where the device
 * locale uses 12-hour time, "09:00" where it doesn't.
 */
export function hourLabel(minutes: number): string {
  return twelveHourClock() ? format({ hour: 'numeric' }, utcTime(minutes)) : clockTime(minutes);
}
