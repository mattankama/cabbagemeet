import { describe, expect, test } from 'vitest';
import { v1Fixtures } from '../event-link/fixtures-v1';
import { differsFromHostTimeZone, type EventValue } from './event';

// The time-zone note's rule: a device's time zone differs from the host's when its UTC
// offset does, at the start or the end of the time window, on any of the event's dates.

const { acrossDaylightSaving } = v1Fixtures;

/** A one-date event hosted in `timeZone`, with a time window of `start` to `end`. */
function eventOn(date: string, { timeZone = 'Europe/London', start = 9, end = 17 } = {}) {
  return {
    title: 'Dinner',
    timeZone,
    dates: [date],
    timeWindow: { start, end },
    participants: [
      { name: 'Ana', response: null },
      { name: 'Ben', response: null },
    ],
  } satisfies EventValue;
}

describe("a device's time zone", () => {
  test("doesn't differ when it's the host's", () => {
    expect(differsFromHostTimeZone(acrossDaylightSaving.event, 'America/New_York')).toBe(false);
  });

  test('differs when its offset is another on every date', () => {
    // Three hours behind New York on both dates.
    expect(differsFromHostTimeZone(acrossDaylightSaving.event, 'America/Los_Angeles')).toBe(true);
  });

  test("doesn't differ when it has another name but the host's offsets on every date", () => {
    // Toronto keeps New York's clocks, daylight saving included.
    expect(differsFromHostTimeZone(acrossDaylightSaving.event, 'America/Toronto')).toBe(false);
    // Chromium reports a device set to Asia/Kolkata by the zone's older name.
    const inKolkata = { ...acrossDaylightSaving.event, timeZone: 'Asia/Kolkata' };
    expect(differsFromHostTimeZone(inKolkata, 'Asia/Calcutta')).toBe(false);
  });

  describe("across a daylight-saving change between the event's dates", () => {
    // New York is UTC−5 on Friday 12 March 2027 and UTC−4 on Monday 15 March.

    test("differs when it keeps the host's offset only before the change", () => {
      // Bogotá is UTC−5 all year.
      expect(differsFromHostTimeZone(acrossDaylightSaving.event, 'America/Bogota')).toBe(true);
    });

    test("differs when it keeps the host's offset only after the change", () => {
      // Puerto Rico is UTC−4 all year.
      expect(differsFromHostTimeZone(acrossDaylightSaving.event, 'America/Puerto_Rico')).toBe(true);
    });
  });

  // Iceland keeps UTC+0 all year. London's clocks go forward from 1:00 to 2:00 on Sunday
  // 28 March 2027, and back from 2:00 to 1:00 on Sunday 31 October 2027.

  test("differs when its offset is the host's at the start of the time window but not the end", () => {
    // London is UTC+0 at midnight and UTC+1 at 3:00.
    const event = eventOn('2027-03-28', { start: 0, end: 3 });
    expect(differsFromHostTimeZone(event, 'Atlantic/Reykjavik')).toBe(true);
  });

  test("differs when its offset is the host's at the end of the time window but not the start", () => {
    // London is UTC+1 at midnight and UTC+0 at 3:00.
    const event = eventOn('2027-10-31', { start: 0, end: 3 });
    expect(differsFromHostTimeZone(event, 'Atlantic/Reykjavik')).toBe(true);
  });

  describe('with the time window ending at midnight', () => {
    const { endsAtMidnight } = v1Fixtures; // New York, 20:00 to midnight

    test("doesn't differ in the host's time zone, and differs in another offset", () => {
      expect(differsFromHostTimeZone(endsAtMidnight.event, 'America/New_York')).toBe(false);
      expect(differsFromHostTimeZone(endsAtMidnight.event, 'America/Chicago')).toBe(true);
    });

    test('compares offsets at the midnight that ends each date, not the one that starts it', () => {
      // Hosted in Iceland on Sunday 31 October 2027: London is still UTC+1 at the midnight
      // that starts the date, and UTC+0 again from 20:00 to the midnight that ends it.
      const event = eventOn('2027-10-31', { timeZone: 'Atlantic/Reykjavik', start: 20, end: 24 });
      expect(differsFromHostTimeZone(event, 'Europe/London')).toBe(false);
    });
  });

  test("differs, without throwing, from a host's time zone that Intl doesn't know", () => {
    // Only a doctored event link names one: decoding doesn't check the name.
    const event = { ...acrossDaylightSaving.event, timeZone: 'Mars/Olympus_Mons' };
    expect(differsFromHostTimeZone(event, 'America/New_York')).toBe(true);
  });
});
