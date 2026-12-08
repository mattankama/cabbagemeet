/**
 * The availability grid (ADR-0009, ADR-0010): the event's slots as one grid, a column
 * per date and a row per time, each slot filled with its heat level. In entry mode you
 * paint your selection on it, shown as a ring over the heat. When the dates don't fit,
 * they page five at a time (see `paging.ts`). Framework-free (ADR-0003): it imports
 * nothing from `screens/` or `app/`.
 */
import {
  type HeatLevel,
  type IsoDate,
  type SlotIndex,
  slotsPerDate,
  type TimeWindow,
} from '../event/event';
import { buildGridDom, showHighlighted, showSlot } from './grid-dom';
import { gridKeyTarget, placeOf, slotIndexAt } from './grid-keys';
import { attachPaging, TAP_SLOP } from './paging';
import { attachPainting } from './painting';
import { createRovingFocus } from './roving-focus';
import { createTooltip } from './tooltip';
import './availability-grid.css';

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

interface GridInputBase {
  /** The grid's accessible name. */
  label: string;
  /** The event's dates, in date order. */
  dates: readonly IsoDate[];
  timeWindow: TimeWindow;
  /**
   * One per slot, indexed by the event's `SlotIndex`: `dateIndex * slotsPerDate +
   * slotInDate`. On the entry grid, the heat counts the other participants' responses.
   */
  slots: readonly GridSlot[];
}

/** A heatmap on the event page or Results: nothing to paint. */
export interface ReadOnlyGridInput extends GridInputBase {
  mode: 'read-only';
}

/**
 * The entry grid: you paint the slots when you're free over the others' heatmap. The page
 * around it must have no text that can be selected: on iOS Safari, a tap on a slot and
 * then a drag selects the nearest text that can be, despite the slots' touch-action, and
 * opens the edit menu.
 */
export interface EntryGridInput extends GridInputBase {
  mode: 'entry';
  /** Your selection when the grid mounts: the slots you're free. */
  selection: ReadonlySet<SlotIndex>;
  /** Called with your whole selection after each change. */
  onSelectionChange(selection: ReadonlySet<SlotIndex>): void;
}

export type AvailabilityGridInput = ReadOnlyGridInput | EntryGridInput;

/**
 * What can change on a mounted grid. Its dates, time window and mode are fixed, and on
 * the entry grid your selection changes only by painting.
 */
export interface AvailabilityGridUpdate extends Partial<Pick<GridInputBase, 'label' | 'slots'>> {
  /**
   * The slots to bring out, such as a time range on Results: each run of back-to-back
   * slots in it is outlined as one, and every other slot dims. Empty, nothing is outlined
   * or dimmed, as when the grid mounts.
   */
  highlight?: ReadonlySet<SlotIndex>;
}

/** A mounted grid. */
export interface AvailabilityGrid {
  /** Shows new input in place: the slots keep their elements, and focus stays put. */
  update(changes: AvailabilityGridUpdate): void;
  /**
   * Brings a date's page into view when the dates page, with the same slide as the
   * arrows (instant under reduced motion). Does nothing for a date already on screen,
   * or one the event doesn't have.
   */
  showDate(date: IsoDate): void;
  /** Removes the grid's DOM and listeners. */
  dispose(): void;
}

/** How far the keyboard focus ring (--shadow-focus-slot) reaches outside a slot, in px. */
const FOCUS_RING = 4;

/** Mounts a grid into `container`. */
export function mountAvailabilityGrid(
  container: HTMLElement,
  initial: AvailabilityGridInput,
): AvailabilityGrid {
  const input = { ...initial };
  const perDate = slotsPerDate(input.timeWindow);

  const dom = buildGridDom(input);
  const slotIndex = new Map<EventTarget, number>(dom.slots.map((cell, index) => [cell, index]));
  /** The index of the slot an event happened on, if any. */
  const slotOf = (target: EventTarget | null) => (target ? slotIndex.get(target) : undefined);
  /** The index of a slot's date. */
  const dateIndexOf = (index: SlotIndex) => placeOf(index, perDate).dateIndex;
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
      const target = gridKeyTarget(placeOf(from, perDate), event, input.dates.length, perDate);
      return target && slotIndexAt(target, perDate);
    },
    focus: (cell, index) => {
      // Focus pages with it: past a page's last date, the next page slides in as focus
      // lands on its first date.
      paging.showDateAt(dateIndexOf(index));
      // Not the browser's scroll, which would leave the slot under the sticky header.
      cell.focus({ preventScroll: true });
    },
  });

  // --- Paging: every date, or five at a time ----------------------------------------

  const paging = attachPaging({
    dom,
    dates: input.dates,
    swipeOnSlots: input.mode === 'read-only',
    keepInView: () => dateIndexOf(focus.position),
    onPageChange: () => {
      // The slots shown before have slid away, and their tooltips with them.
      hovered = tapped = undefined;
      // The tab stop stays on the dates on screen: on the new page's first date going
      // forwards, its last going back. Focus moves with it if it was on a slot.
      const { first, count } = paging.shownDates();
      const { dateIndex, slotInDate } = placeOf(focus.position, perDate);
      if (dateIndex >= first && dateIndex < first + count) return;
      const to = dateIndex < first ? first : first + count - 1;
      const focused = dom.body.contains(document.activeElement);
      focus.moveTo(slotIndexAt({ dateIndex: to, slotInDate }, perDate), { focus: focused });
    },
    onMove: () => showTooltip(),
    onSettle: () => showTooltip(),
  });
  /** The dates on screen: a drag stays on them, and so does a keyboard rectangle. */
  const { shownDates } = paging;

  // --- Painting your selection (entry grid) ------------------------------------------

  const painting =
    input.mode === 'entry'
      ? attachPainting({
          dom,
          dateCount: input.dates.length,
          slotsPerDate: perDate,
          selection: input.selection,
          onSelectionChange: input.onSelectionChange,
          shownDates,
          focus,
        })
      : undefined;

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
  /** Shows the tooltip of the slot it's for, once the dates are at rest. */
  const showTooltip = () => {
    const index = hovered ?? tapped ?? keyboardFocused;
    const cell = index === undefined ? undefined : dom.slots[index];
    const slot = index === undefined ? undefined : input.slots[index];
    if (cell && slot && !paging.moving) tooltip.show(cell, slot.tooltip);
    else tooltip.hide();
  };

  on(dom.body, 'focusin', (event) => {
    const index = slotOf(event.target);
    const cell = index === undefined ? undefined : dom.slots[index];
    if (index === undefined || !cell?.matches(':focus-visible')) return;
    reveal(cell);
    // Read-only grids show the focused slot's tooltip (ADR-0010). On the entry grid, the
    // keys paint, and the count is in the slot's accessible name.
    if (input.mode !== 'read-only') return;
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

  // Read-only grids: a press that doesn't move far enough to scroll or swipe is a tap,
  // and shows the slot's tooltip. On the entry grid, a tap paints.
  if (input.mode === 'read-only') {
    let press: { pointerId: number; x: number; y: number; slot: number } | undefined;
    on(dom.body, 'pointerdown', (event) => {
      const slot = slotOf(event.target);
      if (event.pointerType === 'mouse' || !event.isPrimary || slot === undefined) return;
      press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, slot };
    });
    on(dom.body, 'pointermove', (event) => {
      if (event.pointerId !== press?.pointerId) return;
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > TAP_SLOP) {
        press = undefined;
      }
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
  }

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
      if (changes.highlight !== undefined) {
        const highlight = changes.highlight;
        dom.root.toggleAttribute('data-highlight', highlight.size > 0);
        /** The rows that hold a highlighted slot, by `slotInDate`. */
        const rows = new Set<number>();
        dom.slots.forEach((cell, index) => {
          if (!highlight.has(index)) {
            showHighlighted(cell, undefined);
            return;
          }
          // A run of slots stays within its date.
          const { slotInDate } = placeOf(index, perDate);
          const above = slotInDate > 0 && highlight.has(index - 1);
          const below = slotInDate < perDate - 1 && highlight.has(index + 1);
          showHighlighted(cell, { first: !above, last: !below });
          rows.add(slotInDate);
        });
        // Marked here rather than found with :has(), which Firefox has only from 121,
        // above the browser floor of 114 (ADR-0002).
        dom.rows.forEach((row, slotInDate) => {
          row.toggleAttribute('data-highlight', rows.has(slotInDate));
        });
      }
    },
    showDate(date) {
      const dateIndex = input.dates.indexOf(date);
      if (dateIndex !== -1) paging.showDateAt(dateIndex);
    },
    dispose() {
      listening.abort();
      painting?.dispose();
      paging.dispose();
      focus.dispose();
      dom.root.remove();
    },
  };
}
