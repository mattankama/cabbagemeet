import type { SlotIndex } from '../event/event';

/**
 * A slot's place in the grid: its date's index among the event's dates (the column), and
 * its place among the date's slots, from the start of the time window (the row).
 */
export interface Place {
  dateIndex: number;
  slotInDate: number;
}

/** The place of a slot, from its `SlotIndex` (`dateIndex * slotsPerDate + slotInDate`). */
export function placeOf(index: SlotIndex, slotsPerDate: number): Place {
  return { dateIndex: Math.floor(index / slotsPerDate), slotInDate: index % slotsPerDate };
}

/** The `SlotIndex` of the slot at a place. */
export function slotIndexAt(place: Place, slotsPerDate: number): SlotIndex {
  return place.dateIndex * slotsPerDate + place.slotInDate;
}

/**
 * Where a key moves focus from `from` in a grid of `dateCount` columns and `slotsPerDate`
 * rows, following the APG grid pattern, or `undefined` for a key left to the browser
 * (Page Up and Page Down among them). Focus stops at the edges and never wraps.
 */
export function gridKeyTarget(
  from: Place,
  event: KeyboardEvent,
  dateCount: number,
  slotsPerDate: number,
): Place | undefined {
  if (event.altKey || event.metaKey) return undefined;
  const lastDate = dateCount - 1;
  const lastSlot = slotsPerDate - 1;
  switch (event.key) {
    case 'ArrowLeft':
      return { ...from, dateIndex: Math.max(0, from.dateIndex - 1) };
    case 'ArrowRight':
      return { ...from, dateIndex: Math.min(lastDate, from.dateIndex + 1) };
    case 'ArrowUp':
      return { ...from, slotInDate: Math.max(0, from.slotInDate - 1) };
    case 'ArrowDown':
      return { ...from, slotInDate: Math.min(lastSlot, from.slotInDate + 1) };
    case 'Home':
      return event.ctrlKey ? { dateIndex: 0, slotInDate: 0 } : { ...from, dateIndex: 0 };
    case 'End':
      return event.ctrlKey
        ? { dateIndex: lastDate, slotInDate: lastSlot }
        : { ...from, dateIndex: lastDate };
    default:
      return undefined;
  }
}
