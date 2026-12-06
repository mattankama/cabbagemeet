import { describe, expect, test } from 'vitest';
import { createEvent, type EventValue, type SlotIndex, submitResponse } from '../event/event';
import { bestTimeRanges, type TimeRange } from './results';

/**
 * A complete event on `dates` with a time window of `start` to `end`, made the way the app
 * makes one: created from a draft, then each participant, in roster order, submitting the
 * slots they're free at.
 */
function completeEvent(
  responses: Record<string, readonly SlotIndex[]>,
  { dates = ['2026-12-08'], start = 9, end = 17 } = {},
): EventValue {
  const created = createEvent(
    {
      title: 'Dinner',
      timeZone: 'Europe/London',
      dates,
      timeWindow: { start, end },
      names: Object.keys(responses),
    },
    '2026-12-01',
  );
  if (!created.ok) throw new Error(`Not a valid event: ${JSON.stringify(created.problems)}`);
  return Object.values(responses).reduce((event, slots, index) => {
    const submitted = submitResponse(event, index, new Set(slots));
    if (!submitted.ok) throw new Error(`Not submitted: ${submitted.reason}`);
    return submitted.event;
  }, created.event);
}

describe('the best time ranges', () => {
  test('merge back-to-back slots with the same participants free into one time range', () => {
    // 8 Dec, 9:00–10:00: slot 0 is 9:00, slot 1 is 9:30.
    const event = completeEvent({ Ana: [0, 1], Ben: [0, 1] }, { start: 9, end: 10 });

    expect(bestTimeRanges(event)).toEqual([
      {
        date: '2026-12-08',
        dateIndex: 0,
        firstSlot: 0,
        lastSlot: 1,
        startMinutes: 9 * 60,
        endMinutes: 10 * 60,
        free: ['Ana', 'Ben'],
        cant: [],
      },
    ]);
  });

  test('split where who is free changes, even when the count stays the same', () => {
    // 8 Dec, 9:00–11:00: slots 0–3. Two are free throughout, but Chen takes over from Ben.
    const event = completeEvent(
      { Ana: [0, 1, 2, 3], Ben: [0, 1], Chen: [2, 3] },
      { start: 9, end: 11 },
    );

    expect(spans(bestTimeRanges(event))).toEqual([
      { date: '2026-12-08', firstSlot: 0, lastSlot: 1, free: ['Ana', 'Ben'] },
      { date: '2026-12-08', firstSlot: 2, lastSlot: 3, free: ['Ana', 'Chen'] },
    ]);
  });

  test('never run from one date into the next', () => {
    // 8 and 9 Dec, 9:00–10:00: slots 0–1 on 8 Dec, 2–3 on 9 Dec. Both are free at all four.
    const event = completeEvent(
      { Ana: [0, 1, 2, 3], Ben: [0, 1, 2, 3] },
      { dates: ['2026-12-08', '2026-12-09'], start: 9, end: 10 },
    );

    const ranges = bestTimeRanges(event);
    expect(spans(ranges)).toEqual([
      { date: '2026-12-08', firstSlot: 0, lastSlot: 1, free: ['Ana', 'Ben'] },
      { date: '2026-12-09', firstSlot: 2, lastSlot: 3, free: ['Ana', 'Ben'] },
    ]);
    expect(ranges[1]).toMatchObject({ dateIndex: 1, startMinutes: 9 * 60, endMinutes: 10 * 60 });
  });

  test('leave out the runs with nobody free', () => {
    // 8 Dec, 9:00–11:00: slots 0–3. Only 9:30–10:00 has anyone free.
    const event = completeEvent({ Ana: [1], Ben: [1] }, { start: 9, end: 11 });

    expect(spans(bestTimeRanges(event))).toEqual([
      { date: '2026-12-08', firstSlot: 1, lastSlot: 1, free: ['Ana', 'Ben'] },
    ]);
  });

  test('are none when nobody is free anywhere', () => {
    const event = completeEvent(
      { Ana: [], Ben: [], Chen: [] },
      { dates: ['2026-12-08', '2026-12-09'], start: 9, end: 17 },
    );

    expect(bestTimeRanges(event)).toEqual([]);
  });

  describe('are ranked', () => {
    test('by the most participants free first, even over a longer, earlier range', () => {
      // 8 Dec, 9:00–11:00: slots 0–3. Chen joins Ana and Ben for the last half-hour only.
      const event = completeEvent(
        { Ana: [0, 1, 2, 3], Ben: [0, 1, 2, 3], Chen: [3] },
        { start: 9, end: 11 },
      );

      expect(spans(bestTimeRanges(event))).toEqual([
        { date: '2026-12-08', firstSlot: 3, lastSlot: 3, free: ['Ana', 'Ben', 'Chen'] },
        { date: '2026-12-08', firstSlot: 0, lastSlot: 2, free: ['Ana', 'Ben'] },
      ]);
    });

    test('then, among as many free, by the longest first, even over an earlier range', () => {
      // 8 Dec, 9:00–12:00: slots 0–5. Two are free throughout, Ben for 30 minutes, then
      // Chen for two and a half hours.
      const event = completeEvent(
        { Ana: [0, 1, 2, 3, 4, 5], Ben: [0], Chen: [1, 2, 3, 4, 5] },
        { start: 9, end: 12 },
      );

      expect(spans(bestTimeRanges(event))).toEqual([
        { date: '2026-12-08', firstSlot: 1, lastSlot: 5, free: ['Ana', 'Chen'] },
        { date: '2026-12-08', firstSlot: 0, lastSlot: 0, free: ['Ana', 'Ben'] },
      ]);
    });

    test('then, among as many free and as long, by the earliest date, whatever the start', () => {
      // 8 and 9 Dec, 9:00–11:00: slots 0–3 on 8 Dec, 4–7 on 9 Dec. Ana is free at 10:30 on
      // 8 Dec and at 9:00 on 9 Dec, so the later date has the earlier start.
      const event = completeEvent(
        { Ana: [3, 4], Ben: [] },
        { dates: ['2026-12-08', '2026-12-09'], start: 9, end: 11 },
      );

      expect(spans(bestTimeRanges(event))).toEqual([
        { date: '2026-12-08', firstSlot: 3, lastSlot: 3, free: ['Ana'] },
        { date: '2026-12-09', firstSlot: 4, lastSlot: 4, free: ['Ana'] },
      ]);
    });

    test('then, on the same date, by the earliest start', () => {
      // 8 Dec, 9:00–11:00: slots 0–3. Ben is free at 9:30 and Ana at 10:30: as many free,
      // for as long, on the same date.
      const event = completeEvent({ Ana: [3], Ben: [1], Chen: [] }, { start: 9, end: 11 });

      expect(spans(bestTimeRanges(event))).toEqual([
        { date: '2026-12-08', firstSlot: 1, lastSlot: 1, free: ['Ben'] },
        { date: '2026-12-08', firstSlot: 3, lastSlot: 3, free: ['Ana'] },
      ]);
    });
  });

  test('stop at the best 5', () => {
    // 8 Dec, 9:00–15:00: slots 0–11. Six separate half-hours: Ana alone at 9:00, then Ana
    // and Ben at 10:00, 11:00, 12:00, 13:00 and 14:00. The earliest is the one left out.
    const event = completeEvent(
      { Ana: [0, 2, 4, 6, 8, 10], Ben: [2, 4, 6, 8, 10] },
      { start: 9, end: 15 },
    );

    expect(bestTimeRanges(event).map(({ firstSlot }) => firstSlot)).toEqual([2, 4, 6, 8, 10]);
  });

  test('name who is free and who can’t make each one, in roster order, with its times', () => {
    // 9 Dec (the second date), 20:00–24:00: slots 8–15. Ben and Dara are free from 21:30 to
    // midnight, Ana at 20:00 only, Chen never.
    const event = completeEvent(
      { Ana: [8], Ben: [11, 12, 13, 14, 15], Chen: [], Dara: [11, 12, 13, 14, 15] },
      { dates: ['2026-12-08', '2026-12-09'], start: 20, end: 24 },
    );

    expect(bestTimeRanges(event)).toEqual([
      {
        date: '2026-12-09',
        dateIndex: 1,
        firstSlot: 11,
        lastSlot: 15,
        startMinutes: 21 * 60 + 30,
        endMinutes: 24 * 60,
        free: ['Ben', 'Dara'],
        cant: ['Ana', 'Chen'],
      },
      {
        date: '2026-12-09',
        dateIndex: 1,
        firstSlot: 8,
        lastSlot: 8,
        startMinutes: 20 * 60,
        endMinutes: 20 * 60 + 30,
        free: ['Ana'],
        cant: ['Ben', 'Chen', 'Dara'],
      },
    ]);
  });
});

/** Where each time range sits and who is free in it, in the order given. */
function spans(ranges: readonly TimeRange[]) {
  return ranges.map(({ date, firstSlot, lastSlot, free }) => ({ date, firstSlot, lastSlot, free }));
}
