/**
 * The time-zone rule: whether a viewer's device keeps the host's clock over the event.
 * Time zones are compared by their UTC offsets, never by name: one zone can go by several
 * IANA names (Chromium reports Asia/Kolkata as Asia/Calcutta).
 */
import type { EventValue, IsoDate } from './event';

const MINUTE = 60_000;

/** A clock in `timeZone`, to read the date and time it shows at an instant. */
function clockIn(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
}

/** How many minutes ahead of UTC `clock` is at `instant` (milliseconds since the epoch). */
function utcOffset(clock: Intl.DateTimeFormat, instant: number): number {
  const parts = clock.formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((each) => each.type === type)?.value);
  const shown = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return (shown - instant) / MINUTE;
}

/**
 * The instant the host's clock shows `hour`:00 on `date`. Hour 24 is the midnight that ends
 * the date. An hour the clocks skip comes out an hour early.
 */
function instantOn(host: Intl.DateTimeFormat, date: IsoDate, hour: number): number {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const asIfUtc = Date.UTC(year, month - 1, day, hour);
  // The offset an hour or two away can differ across a daylight-saving change, so the
  // first guess is corrected once by the offset at the instant it lands on.
  const guess = asIfUtc - utcOffset(host, asIfUtc) * MINUTE;
  return asIfUtc - utcOffset(host, guess) * MINUTE;
}

/**
 * Whether a device set to `timeZone` (an IANA name) differs from the host's time zone: its
 * UTC offset isn't the host's at the start or the end of the time window on at least one of
 * the event's dates. A daylight-saving change between two of the dates can be enough. A
 * viewer whose device differs is told the times are in the host's time zone.
 *
 * A time zone `Intl` doesn't know, which only a doctored event link can name, differs.
 */
export function differsFromHostTimeZone(event: EventValue, timeZone: string): boolean {
  try {
    const host = clockIn(event.timeZone);
    const device = clockIn(timeZone);
    const { start, end } = event.timeWindow;
    return event.dates.some((date) =>
      [start, end].some((hour) => {
        const instant = instantOn(host, date, hour);
        return utcOffset(host, instant) !== utcOffset(device, instant);
      }),
    );
  } catch {
    return true;
  }
}
