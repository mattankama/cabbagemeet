/**
 * The availability grid (ADR-0009, ADR-0010): the event's slots as one grid, a column
 * per date and a row per time, each slot filled with its heat level. Framework-free
 * (ADR-0003): it imports nothing from `screens/` or `app/`.
 */
import { buildGridDom, showSlot, slotsPerDate } from './grid-dom';
import { gridKeyTarget, type Place } from './grid-keys';
import { createRovingFocus } from './roving-focus';
import { createTooltip } from './tooltip';
import './availability-grid.css';

/** A slot's heat level: 0 nobody free, 1–4 the bands, 5 everyone free. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4 | 5;

/** What the grid shows for one slot. The caller writes the text. */
export interface GridSlot {
  heat: HeatLevel;
  /**
   * The slot's accessible name: its date, its time and its count, for example
   * "Tuesday 9 December, 10:00 to 10:30, 4 of 6 free · can't: Ana, Ben".
   */
  label: string;
  /** What the slot's tooltip shows, for example "4 of 6 free · can't: Ana, Ben". */
  tooltip: string;
}

/** The start and end hour every date shares. The end may be 24 (midnight). */
export interface TimeWindow {
  startHour: number;
  endHour: number;
}

export interface AvailabilityGridInput {
  /** The grid's accessible name. */
  label: string;
  /** The event's dates as ISO calendar dates (`2026-12-09`), in date order. */
  dates: readonly string[];
  timeWindow: TimeWindow;
  /** `read-only` for the heatmaps on the event page and Results. */
  mode: 'read-only';
  /**
   * One per slot, indexed `date * slotsPerDate + slot`, where `slot` counts the
   * 30-minute slots from the start of the time window.
   */
  slots: readonly GridSlot[];
}

/** What can change on a mounted grid. Its dates, time window and mode are fixed. */
export type AvailabilityGridUpdate = Partial<Pick<AvailabilityGridInput, 'label' | 'slots'>>;

/** A mounted grid. */
export interface AvailabilityGrid {
  /** Shows new input in place: the slots keep their elements, and focus stays put. */
  update(changes: AvailabilityGridUpdate): void;
  /** Removes the grid's DOM and listeners. */
  dispose(): void;
}

/** How far the keyboard focus ring (--shadow-focus-slot) reaches outside a slot, in px. */
const FOCUS_RING = 4;
/** How far a press may move, in px, and still be a tap rather than a scroll or a swipe. */
const TAP_SLOP = 8;

/** Mounts a grid into `container`. */
export function mountAvailabilityGrid(
  container: HTMLElement,
  initial: AvailabilityGridInput,
): AvailabilityGrid {
  const input = { ...initial };
  const perDate = slotsPerDate(input.timeWindow);
  const placeOf = (index: number): Place => ({
    date: Math.floor(index / perDate),
    slot: index % perDate,
  });
  const indexOf = (place: Place) => place.date * perDate + place.slot;

  const dom = buildGridDom(input);
  const slotIndex = new Map<EventTarget, number>(dom.slots.map((cell, index) => [cell, index]));
  /** The index of the slot an event happened on, if any. */
  const slotOf = (target: EventTarget | null) => (target ? slotIndex.get(target) : undefined);
  container.append(dom.root);

  const listening = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(
    target: HTMLElement | Document,
    type: K,
    listener: (event: HTMLElementEventMap[K]) => void,
    options: AddEventListenerOptions = {},
  ) =>
    target.addEventListener(type, listener as (event: Event) => void, {
      ...options,
      signal: listening.signal,
    });

  // --- Keyboard: one tab stop, the APG grid keys ------------------------------------

  const focus = createRovingFocus<number>({
    container: dom.body,
    initial: 0,
    cellAt: (index) => dom.slots[index] as HTMLElement,
    positionOf: slotOf,
    keyTarget: (from, event) => {
      const target = gridKeyTarget(placeOf(from), event, input.dates.length, perDate);
      return target && indexOf(target);
    },
    // Not the browser's scroll, which would leave the slot under the sticky header.
    focus: (cell) => cell.focus({ preventScroll: true }),
  });

  /** Scrolls the page just enough to show a slot and its focus ring below the sticky header. */
  const reveal = (cell: HTMLElement) => {
    const top = dom.head.getBoundingClientRect().bottom;
    const bottom = document.documentElement.clientHeight;
    const rect = cell.getBoundingClientRect();
    if (rect.top - FOCUS_RING < top) window.scrollBy(0, rect.top - FOCUS_RING - top);
    else if (rect.bottom + FOCUS_RING > bottom) {
      window.scrollBy(0, rect.bottom + FOCUS_RING - bottom);
    }
  };

  // --- Tooltip: the slot under the mouse, else the slot tapped, else keyboard focus ---

  const tooltip = createTooltip(dom.root, 'availability-grid__tooltip');
  let hovered: number | undefined;
  let tapped: number | undefined;
  let keyboardFocused: number | undefined;
  const showTooltip = () => {
    const index = hovered ?? tapped ?? keyboardFocused;
    const cell = index === undefined ? undefined : dom.slots[index];
    const slot = index === undefined ? undefined : input.slots[index];
    if (cell && slot) tooltip.show(cell, slot.tooltip);
    else tooltip.hide();
  };

  on(dom.body, 'focusin', (event) => {
    const index = slotOf(event.target);
    const cell = index === undefined ? undefined : dom.slots[index];
    if (index === undefined || !cell?.matches(':focus-visible')) return;
    reveal(cell);
    keyboardFocused = index;
    showTooltip();
  });
  on(dom.body, 'focusout', () => {
    keyboardFocused = undefined;
    showTooltip();
  });

  on(dom.body, 'pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovered = slotOf(event.target);
    showTooltip();
  });
  on(dom.body, 'pointerleave', () => {
    hovered = undefined;
    showTooltip();
  });

  // A press that doesn't move far enough to scroll or swipe is a tap.
  let press: { pointerId: number; x: number; y: number; slot: number } | undefined;
  on(dom.body, 'pointerdown', (event) => {
    const slot = slotOf(event.target);
    if (event.pointerType === 'mouse' || !event.isPrimary || slot === undefined) return;
    press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, slot };
  });
  on(dom.body, 'pointermove', (event) => {
    if (event.pointerId !== press?.pointerId) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > TAP_SLOP) press = undefined;
  });
  on(dom.body, 'pointerup', (event) => {
    if (event.pointerId !== press?.pointerId) return;
    tapped = press.slot;
    press = undefined;
    showTooltip();
  });
  on(dom.body, 'pointercancel', (event) => {
    if (event.pointerId === press?.pointerId) press = undefined;
  });
  // A press anywhere but on a slot puts the tapped slot's tooltip away.
  on(
    document,
    'pointerdown',
    (event) => {
      if (tapped === undefined || slotOf(event.target) !== undefined) return;
      tapped = undefined;
      showTooltip();
    },
    { capture: true },
  );

  // Escape puts the tooltip away (WCAG 1.4.13) until focus or the pointer moves on.
  on(document, 'keydown', (event) => {
    if (event.key !== 'Escape') return;
    hovered = tapped = keyboardFocused = undefined;
    showTooltip();
  });

  return {
    update(changes) {
      if (changes.label !== undefined) {
        input.label = changes.label;
        dom.grid.setAttribute('aria-label', changes.label);
      }
      if (changes.slots !== undefined) {
        const before = input.slots;
        input.slots = changes.slots;
        changes.slots.forEach((slot, index) => {
          const cell = dom.slots[index];
          if (cell && slot !== before[index]) showSlot(cell, slot);
        });
        showTooltip();
      }
    },
    dispose() {
      listening.abort();
      focus.dispose();
      dom.root.remove();
    },
  };
}
