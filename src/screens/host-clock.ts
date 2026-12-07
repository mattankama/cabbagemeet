/**
 * The event's dates and times as the host's calendar and clock show them, in the device
 * locale's format. They're never converted between time zones: each is a UTC instant
 * formatted in UTC, so the viewer's own time zone can't shift it, and the host's time zone
 * isn't needed (a doctored event link could name one `Intl` doesn't know).
 */
import type { IsoDate } from '../event/event';

const utcDate = (isoDate: IsoDate) => {
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};

/** The device locale's clock: "9:30 AM" where it uses 12-hour time, "09:30" where it doesn't. */
function clockOptions(): Intl.DateTimeFormatOptions {
  const { hourCycle } = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
  return hourCycle === 'h11' || hourCycle === 'h12'
    ? { hour: 'numeric', minute: '2-digit' }
    : { hour: '2-digit', minute: '2-digit' };
}

/** A date by name: "Monday, February 1" in en-US, "Monday 1 February" in en-GB. */
export function dateName(date: IsoDate): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate(date));
}

/** A clock time, `minutes` after midnight (1440 is the midnight that ends the day). */
export function clockTime(minutes: number): string {
  return new Intl.DateTimeFormat(undefined, { ...clockOptions(), timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, 0, 1, 0, minutes)),
  );
}
