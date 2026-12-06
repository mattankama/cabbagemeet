import type { SlotIndex } from '../event/event';

/** A slot's place in the grid: its date (the column) and its slot within the time window (the row). */
export interface Place {
  date: number;
  slot: number;
}

/** The place of a slot, from its `SlotIndex` (`date * slotsPerDate + slot`). */
export function placeOf(index: SlotIndex, slotsPerDate: number): Place {
  return { date: Math.floor(index / slotsPerDate), slot: index % slotsPerDate };
}

/** The `SlotIndex` of the slot at a place. */
export function slotIndexAt(place: Place, slotsPerDate: number): SlotIndex {
  return place.date * slotsPerDate + place.slot;
}

/**
 * Where a key moves focus from `from` in a grid of `dates` columns and `slotsPerDate`
 * rows, following the APG grid pattern, or `undefined` for a key left to the browser
 * (Page Up and Page Down among them). Focus stops at the edges and never wraps.
 */
export function gridKeyTarget(
  from: Place,
  event: KeyboardEvent,
  dates: number,
  slotsPerDate: number,
): Place | undefined {
  if (event.altKey || event.metaKey) return undefined;
  const lastDate = dates - 1;
  const lastSlot = slotsPerDate - 1;
  switch (event.key) {
    case 'ArrowLeft':
      return { ...from, date: Math.max(0, from.date - 1) };
    case 'ArrowRight':
      return { ...from, date: Math.min(lastDate, from.date + 1) };
    case 'ArrowUp':
      return { ...from, slot: Math.max(0, from.slot - 1) };
    case 'ArrowDown':
      return { ...from, slot: Math.min(lastSlot, from.slot + 1) };
    case 'Home':
      return event.ctrlKey ? { date: 0, slot: 0 } : { ...from, date: 0 };
    case 'End':
      return event.ctrlKey ? { date: lastDate, slot: lastSlot } : { ...from, date: lastDate };
    default:
      return undefined;
  }
}
