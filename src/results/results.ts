/**
 * Results: the best time ranges of a complete event, for the host to choose a time from.
 * Pure, with no DOM (ADR-0003). See GLOSSARY.md for the words.
 */

import {
  type EventValue,
  heatmap,
  type IsoDate,
  type SlotIndex,
  slotsPerDate,
} from '../event/event';

/** How many time ranges Results lists, at most. */
const LISTED = 5;

/** How long a slot lasts, in minutes. */
const SLOT_MINUTES = 30;

/**
 * A run of back-to-back slots on one date during which exactly the same participants are
 * free. `free.length` of `free.length + cant.length` is its count, as in "4 of 6 free".
 */
export interface TimeRange {
  readonly date: IsoDate;
  /** The date's place among the event's dates, for paging the heatmap to it. */
  readonly dateIndex: number;
  /**
   * The range's first and last slots: the range is every slot from `firstSlot` to `lastSlot`,
   * both included, which is what the heatmap outlines.
   */
  readonly firstSlot: SlotIndex;
  readonly lastSlot: SlotIndex;
  /**
   * When the first slot starts and the last slot ends, in minutes after midnight in the
   * host's time zone (times are never converted). `endMinutes` is 1440 for a range that ends
   * at midnight.
   */
  readonly startMinutes: number;
  readonly endMinutes: number;
  /** The participants free throughout the range, in roster order. */
  readonly free: readonly string[];
  /** The participants who can't make the range, in roster order. */
  readonly cant: readonly string[];
}

/**
 * The best time ranges of an event, at most 5, best first: the most participants free, then
 * the longest, then the earliest (by date, then start). Runs with nobody free are left out,
 * so an event where nobody is free anywhere has none. Responses are counted as in the
 * heatmap: a pending participant is neither free nor among those who can't.
 */
export function bestTimeRanges(event: EventValue): readonly TimeRange[] {
  return timeRanges(event)
    .filter(({ free }) => free.length > 0)
    .sort(byRank)
    .slice(0, LISTED);
}

/** Every time range of the event, nobody-free runs included, in slot order. */
function timeRanges(event: EventValue): TimeRange[] {
  const heat = heatmap(event);
  const perDate = slotsPerDate(event.timeWindow);
  const windowStartMinutes = event.timeWindow.start * 60;

  return event.dates.flatMap((date, dateIndex) => {
    const firstSlotOfDate = dateIndex * perDate;
    const ranges: TimeRange[] = [];
    heat.slice(firstSlotOfDate, firstSlotOfDate + perDate).forEach(({ free, cant }, slotInDate) => {
      const slot = firstSlotOfDate + slotInDate;
      const endMinutes = windowStartMinutes + (slotInDate + 1) * SLOT_MINUTES;
      const current = ranges.at(-1);
      if (current !== undefined && sameNames(current.free, free)) {
        ranges[ranges.length - 1] = { ...current, lastSlot: slot, endMinutes };
      } else {
        ranges.push({
          date,
          dateIndex,
          firstSlot: slot,
          lastSlot: slot,
          startMinutes: endMinutes - SLOT_MINUTES,
          endMinutes,
          free,
          cant,
        });
      }
    });
    return ranges;
  });
}

/** Most participants free first, then the longest, then the earliest (by date, then start). */
function byRank(a: TimeRange, b: TimeRange): number {
  return (
    b.free.length - a.free.length ||
    slotCount(b) - slotCount(a) ||
    // Slots are numbered by date, then by start, so the lower slot is the earlier.
    a.firstSlot - b.firstSlot
  );
}

function slotCount({ firstSlot, lastSlot }: TimeRange): number {
  return lastSlot - firstSlot + 1;
}

/** Whether two lists of names, each in roster order, name the same participants. */
function sameNames(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((name, i) => name === b[i]);
}
