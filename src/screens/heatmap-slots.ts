/**
 * What a read-only heatmap shows for each slot: its heat level, and the text the grid gives
 * it, worked out from the event module. Shared by the screens that show a heatmap.
 */
import type { GridSlot } from '../availability-grid/availability-grid';
import {
  clockTime,
  dateName,
  type EventValue,
  type HeatmapOptions,
  heatmap,
  SLOT_MINUTES,
  type SlotHeat,
  slotsPerDate,
} from '../event/event';

/**
 * A name inside a sentence, between Unicode isolates (the plain-text `dir="auto"`), so a
 * right-to-left name keeps its own direction without reordering the words around it.
 */
export function isolate(name: string): string {
  return `\u2068${name}\u2069`;
}

/** Who is free at a slot or through a time range, and who can't make it. */
export interface FreeCount {
  /** "4 of 6 free", out of the participants counted. */
  readonly count: string;
  /** "can't: Ana, Ben", or `undefined` when everyone counted is free. */
  readonly cant: string | undefined;
}

/** The count of a slot's heat or a time range: who is free, and who can't make it. */
export function freeCount({ free, cant }: Pick<SlotHeat, 'free' | 'cant'>): FreeCount {
  return {
    count: `${free.length} of ${free.length + cant.length} free`,
    cant: cant.length > 0 ? `can't: ${cant.map(isolate).join(', ')}` : undefined,
  };
}

/** A count on one line: "4 of 6 free · can't: Ana, Ben". */
export function freeCountText({ count, cant }: FreeCount): string {
  return cant === undefined ? count : `${count} · ${cant}`;
}

/**
 * "4 of 6 free · can't: Ana, Ben", counting the responses so far. On the entry grid it's the
 * count alone, of the other participants' responses.
 */
function countText(heat: SlotHeat, entry: boolean): string {
  if (heat.free.length + heat.cant.length === 0) {
    return entry ? 'No one else has responded yet' : 'No one has responded yet';
  }
  const counted = freeCount(heat);
  return entry ? counted.count : freeCountText(counted);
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
