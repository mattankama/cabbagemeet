/**
 * What a read-only heatmap shows for each slot: its heat level, and the text the grid gives
 * it, worked out from the event module. Shared by the screens that show a heatmap.
 */
import type { GridSlot } from '../availability-grid/availability-grid';
import {
  type EventValue,
  type HeatmapOptions,
  heatmap,
  type SlotHeat,
  slotsPerDate,
} from '../event/event';
import { clockTime, dateName } from './host-clock';

const SLOT_MINUTES = 30;

/**
 * A name inside a sentence, between Unicode isolates (the plain-text `dir="auto"`), so a
 * right-to-left name keeps its own direction without reordering the words around it.
 */
export function isolate(name: string): string {
  return `\u2068${name}\u2069`;
}

/**
 * "4 of 6 free · can't: Ana, Ben", counting the responses so far. On the entry grid it's the
 * count alone, of the other participants' responses.
 */
function countText({ free, cant }: SlotHeat, entry: boolean): string {
  const counted = free.length + cant.length;
  if (counted === 0) return entry ? 'No one else has responded yet' : 'No one has responded yet';
  const count = `${free.length} of ${counted} free`;
  return entry || cant.length === 0 ? count : `${count} · can't: ${cant.map(isolate).join(', ')}`;
}

/**
 * Every slot of the event's heatmap, indexed by `SlotIndex`. Its tooltip is the count and
 * who can't make it; its accessible name adds the date and the time before that.
 *
 * With `except`, the slots are the entry grid's for the participant at that place on the
 * roster: the heat counts only the other participants' responses, and the text gives the
 * count alone.
 */
export function heatmapSlots(event: EventValue, options: HeatmapOptions = {}): GridSlot[] {
  const perDate = slotsPerDate(event.timeWindow);
  const entry = options.except !== undefined;
  return heatmap(event, options).map((heat, index) => {
    const date = event.dates[Math.floor(index / perDate)] ?? '';
    const start = event.timeWindow.start * 60 + (index % perDate) * SLOT_MINUTES;
    const when = `${dateName(date)}, ${clockTime(start)} to ${clockTime(start + SLOT_MINUTES)}`;
    const tooltip = countText(heat, entry);
    return { heat: heat.level, label: `${when}, ${tooltip}`, tooltip };
  });
}
