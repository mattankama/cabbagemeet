import '../styles/index.css';
import { afterEach, describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { SlotIndex } from '../event/event';
import {
  type AvailabilityGrid,
  type EntryGridInput,
  type GridSlot,
  mountAvailabilityGrid,
} from './availability-grid';

// The entry grid (ADR-0009, ADR-0010): one combined grid where a participant paints the
// slots when they're free, over the other participants' heatmap.

const DATES = ['2026-12-08', '2026-12-09', '2026-12-11'];
/** Three dates, 9:00 to 11:00: four slots a date, indexed date * 4 + slot. */
const SLOTS_PER_DATE = 4;
const index = (date: number, slot: number): SlotIndex => date * SLOTS_PER_DATE + slot;

/** Each slot is named by its index, so a test can read the selection off the page. */
const slotName = (slot: SlotIndex) => `Slot ${slot}`;

/** The selections the change callback reported, in order, each sorted. */
let reported: SlotIndex[][] = [];

function entry(overrides: Partial<EntryGridInput> = {}): EntryGridInput {
  return {
    label: 'Your availability',
    dates: DATES,
    timeWindow: { start: 9, end: 11 },
    mode: 'entry',
    slots: Array.from({ length: DATES.length * SLOTS_PER_DATE }, (_, slot) => ({
      heat: 0,
      label: slotName(slot),
      tooltip: '0 of 5 free',
    })),
    selection: new Set(),
    onSelectionChange: (selection) => reported.push([...selection].sort((a, b) => a - b)),
    ...overrides,
  };
}

let container: HTMLElement | undefined;
let grid: AvailabilityGrid | undefined;

afterEach(() => {
  grid?.dispose();
  grid = undefined;
  container?.remove();
  container = undefined;
  reported = [];
});

function mount(input = entry()): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  grid = mountAvailabilityGrid(container, input);
  return container;
}

/** Mounts the grid after a text field, and focuses the grid's first slot from it with Tab. */
async function mountAndTabIn(input = entry()) {
  const box = mount(input);
  const before = document.createElement('input');
  before.setAttribute('aria-label', 'Before');
  box.prepend(before);
  before.focus();
  await userEvent.tab();
  return before;
}

const slotCell = (slot: SlotIndex) =>
  page.getByRole('gridcell', { name: slotName(slot), exact: true });

/** The slot that has focus. */
const focusedSlot = () =>
  Number(document.activeElement?.getAttribute('aria-label')?.replace('Slot ', ''));

interface Point {
  x: number;
  y: number;
}

/** The centre of a slot, in client coordinates. */
function centreOf(slot: SlotIndex): Point {
  const rect = slotCell(slot).element().getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Waits for the grid to have painted: two animation frames. */
const frames = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/**
 * A finger, as scripted pointer events: no test runner drives real touch in every engine.
 * Its events go to the slot it pressed, as touch's implicit capture does. Ids from 101
 * up, which no real pointer has here.
 */
function finger(pointerId = 101, isPrimary = true) {
  let target: Element = document.body;
  let at = { x: 0, y: 0 };
  const fire = (type: string, buttons: number) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        pointerId,
        isPrimary,
        pointerType: 'touch',
        bubbles: true,
        cancelable: true,
        clientX: at.x,
        clientY: at.y,
        button: 0,
        buttons,
      }),
    );
  return {
    /** Presses the centre of a slot, or a point. */
    down(on: SlotIndex | Point) {
      at = typeof on === 'number' ? centreOf(on) : on;
      target = document.elementFromPoint(at.x, at.y) ?? document.body;
      fire('pointerdown', 1);
    },
    /** Moves to the centre of a slot, or to a point. */
    move(to: SlotIndex | Point) {
      at = typeof to === 'number' ? centreOf(to) : to;
      fire('pointermove', 1);
    },
    up() {
      fire('pointerup', 0);
    },
    /** The browser takes the gesture over: no position to trust, so none at all. */
    cancel() {
      at = { x: 0, y: 0 };
      fire('pointercancel', 0);
    },
  };
}

/** The slots shown as selected, read from their ARIA state. */
const shownSelection = () =>
  page
    .getByRole('gridcell', { selected: true })
    .elements()
    .map((cell) => Number(cell.getAttribute('aria-label')?.replace('Slot ', '')))
    .sort((a, b) => a - b);

test('the entry grid is a multi-select grid: every slot carries aria-selected, true for your selection', () => {
  mount(entry({ selection: new Set([index(0, 1), index(2, 3)]) }));

  const gridElement = page.getByRole('grid', { name: 'Your availability' }).element();
  expect(gridElement.getAttribute('aria-multiselectable')).toBe('true');
  expect(gridElement.hasAttribute('aria-readonly')).toBe(false);
  for (const cell of page.getByRole('gridcell').elements()) {
    expect(cell.getAttribute('aria-selected')).toMatch(/^(true|false)$/);
  }
  expect(shownSelection()).toEqual([index(0, 1), index(2, 3)]);
  expect(reported).toEqual([]);
});

test('a click toggles one slot, and the change callback reports your whole selection', async () => {
  mount(entry({ selection: new Set([index(1, 2)]) }));

  await userEvent.click(slotCell(index(0, 1)));
  expect(shownSelection()).toEqual([index(0, 1), index(1, 2)]);
  await userEvent.click(slotCell(index(1, 2)));
  expect(shownSelection()).toEqual([index(0, 1)]);
  await userEvent.click(slotCell(index(0, 1)));
  expect(shownSelection()).toEqual([]);

  expect(reported).toEqual([[index(0, 1), index(1, 2)], [index(0, 1)], []]);
});

test('a mouse drag paints a rectangle from the first slot pressed, and slots go back as it shrinks', async () => {
  // Selected before the drag: date 1 at 9:00 and date 2 at 10:30.
  mount(entry({ selection: new Set([index(1, 0), index(2, 3)]) }));

  // The first slot is unselected, so the drag adds.
  await userEvent.pointer({ target: slotCell(index(0, 1)), keys: '[MouseLeft>]' });
  expect(shownSelection()).toEqual([1, 4, 11]);
  // Across every date, two slots down: dates 0 to 2, slots 1 and 2.
  await userEvent.pointer({ target: slotCell(index(2, 2)) });
  await expect.poll(shownSelection).toEqual([1, 2, 4, 5, 6, 9, 10, 11]);
  // Back to dates 0 and 1, slot 1: the rest go back to how they were.
  await userEvent.pointer({ target: slotCell(index(1, 1)) });
  await expect.poll(shownSelection).toEqual([1, 4, 5, 11]);
  // Above the first slot, then release: the rectangle is where the pointer lifts.
  await userEvent.pointer({ target: slotCell(index(1, 0)), keys: '[/MouseLeft]' });
  expect(shownSelection()).toEqual([0, 1, 4, 5, 11]);

  expect(reported.at(-1)).toEqual([0, 1, 4, 5, 11]);
});

test('a mouse drag that leaves the grid keeps painting up to the nearest slots, and ends where it is released', async () => {
  const box = mount();
  // A wide block below the grid, reaching further right than the grid's last date.
  const below = document.createElement('div');
  below.style.height = '40px';
  box.append(below);
  expect(below.getBoundingClientRect().right).toBeGreaterThan(
    page.getByRole('grid').element().getBoundingClientRect().right + 20,
  );

  await userEvent.pointer([
    { target: slotCell(index(0, 1)), keys: '[MouseLeft>]' },
    { target: below, coords: { x: below.getBoundingClientRect().width - 5, y: 20 } },
  ]);
  // Below and to the right of the grid: up to the last date's last slot.
  await expect.poll(shownSelection).toEqual([1, 2, 3, 5, 6, 7, 9, 10, 11]);
  await userEvent.pointer({ keys: '[/MouseLeft]' });
  expect(shownSelection()).toEqual([1, 2, 3, 5, 6, 7, 9, 10, 11]);

  // The drag is over: back over the grid, the mouse paints nothing until it's pressed.
  await userEvent.hover(slotCell(index(0, 0)));
  await frames();
  expect(shownSelection()).toEqual([1, 2, 3, 5, 6, 7, 9, 10, 11]);
  await userEvent.click(slotCell(index(0, 0)));
  expect(shownSelection()).toEqual([0, 1, 2, 3, 5, 6, 7, 9, 10, 11]);
});

test('a drag from a selected slot removes, whatever the other slots were', async () => {
  mount(entry({ selection: new Set([index(0, 0), index(0, 2), index(1, 1), index(2, 0)]) }));

  await userEvent.pointer([
    { target: slotCell(index(0, 2)), keys: '[MouseLeft>]' },
    { target: slotCell(index(1, 0)) },
  ]);
  // Dates 0 and 1, slots 0 to 2, are cleared; date 2 keeps its slot.
  await expect.poll(shownSelection).toEqual([index(2, 0)]);
  // Dates 0, slots 1 and 2, stay cleared; the slots that left the rectangle are back.
  await userEvent.pointer({ target: slotCell(index(0, 1)), keys: '[/MouseLeft]' });
  expect(shownSelection()).toEqual([index(0, 0), index(1, 1), index(2, 0)]);
});

test('a tap with a finger toggles one slot', () => {
  mount(entry({ selection: new Set([index(2, 1)]) }));

  const touch = finger();
  touch.down(index(0, 3));
  touch.up();
  expect(shownSelection()).toEqual([index(0, 3), index(2, 1)]);
  touch.down(index(2, 1));
  touch.up();
  expect(shownSelection()).toEqual([index(0, 3)]);
});

test('an interrupted drag (pointercancel) keeps what it painted', async () => {
  mount();

  const touch = finger();
  touch.down(index(0, 0));
  touch.move(index(1, 2));
  await expect.poll(shownSelection).toEqual([0, 1, 2, 4, 5, 6]);
  touch.cancel();
  expect(shownSelection()).toEqual([0, 1, 2, 4, 5, 6]);

  // The drag is over: the finger's moves paint nothing more, and a new press starts afresh.
  touch.move(index(2, 3));
  await frames();
  expect(shownSelection()).toEqual([0, 1, 2, 4, 5, 6]);
  const next = finger(102);
  next.down(index(2, 3));
  next.up();
  expect(shownSelection()).toEqual([0, 1, 2, 4, 5, 6, 11]);
});

/** Records the slots whose attributes the grid writes, apart from the roving tab stop. */
function watchRepaints() {
  const written: SlotIndex[] = [];
  const record = (records: MutationRecord[]) => {
    for (const { target, attributeName } of records) {
      if (attributeName === 'tabindex') continue;
      written.push(Number((target as Element).getAttribute('aria-label')?.replace('Slot ', '')));
    }
  };
  const observer = new MutationObserver(record);
  observer.observe(page.getByRole('grid').element(), { attributes: true, subtree: true });
  return {
    /** The slots written since the last call, in order. */
    take() {
      record(observer.takeRecords());
      return written.splice(0);
    },
  };
}

test('each change repaints only the slots that changed, once a frame, and reports your selection', async () => {
  mount(entry({ selection: new Set([index(1, 1)]) }));
  const repaints = watchRepaints();
  const touch = finger();

  touch.down(index(0, 0));
  expect(repaints.take()).toEqual([index(0, 0)]);
  expect(reported).toEqual([[0, 5]]);

  // Two moves before the next frame: only where the finger is at the frame paints.
  touch.move(index(2, 3));
  touch.move(index(1, 1));
  expect(repaints.take()).toEqual([]);
  await expect.poll(shownSelection).toEqual([0, 1, 4, 5]);
  expect(repaints.take().sort((a, b) => a - b)).toEqual([index(0, 1), index(1, 0)]);
  expect(reported).toEqual([
    [0, 5],
    [0, 1, 4, 5],
  ]);

  // A finger that stays put changes nothing more.
  await frames();
  touch.up();
  expect(repaints.take()).toEqual([]);
  expect(reported).toHaveLength(2);
});

test('only the slots carry touch-action: none, and the header block lets the page pan vertically', () => {
  const box = mount();
  const panY = CSS.supports('touch-action', 'pan-y pinch-zoom') ? 'pan-y pinch-zoom' : 'pan-y';
  const touchAction = (element: Element) => getComputedStyle(element).touchAction;
  // touch-action isn't inherited: what applies is the intersection up the ancestor chain.
  const chain = (element: Element | null): Element[] =>
    element ? [element, ...chain(element.parentElement)] : [];
  const setOn = (element: Element) =>
    chain(element)
      .map(touchAction)
      .filter((action) => action !== 'auto');

  // A finger on a slot always paints.
  const slots = new Set<Element>(page.getByRole('gridcell').elements());
  for (const slot of slots) expect(setOn(slot)).toEqual(['none']);
  // The header block pans the page vertically (and pages the dates, with #13).
  const [head] = page.getByRole('rowgroup').elements();
  expect(head?.querySelector('[role="columnheader"]')).not.toBeNull();
  for (const header of page.getByRole('columnheader').elements()) {
    expect(setOn(header)).toEqual([panY]);
  }
  // The page scrolls from the time gutter.
  for (const time of page.getByRole('rowheader').elements()) expect(setOn(time)).toEqual([]);
  // Nothing else in the grid sets none.
  for (const element of box.querySelectorAll('*')) {
    if (!slots.has(element)) expect(touchAction(element)).not.toBe('none');
  }
});

test('a second finger landing mid-drag neither paints nor ends the drag', async () => {
  mount();

  const first = finger(101);
  const second = finger(102, false);
  first.down(index(0, 1));
  second.down(index(2, 0));
  second.move(index(2, 3));
  await frames();
  expect(shownSelection()).toEqual([index(0, 1)]);
  second.up();

  first.move(index(1, 2));
  await expect.poll(shownSelection).toEqual([1, 2, 5, 6]);
  first.up();
  expect(shownSelection()).toEqual([1, 2, 5, 6]);
});

test('Space toggles the focused slot, and leaves the page where it is', async () => {
  await mountAndTabIn(entry({ selection: new Set([index(1, 0)]) }));
  const prevented: boolean[] = [];
  const record = (event: KeyboardEvent) => prevented.push(event.defaultPrevented);
  document.addEventListener('keydown', record);

  await userEvent.keyboard(' ');
  expect(shownSelection()).toEqual([index(0, 0), index(1, 0)]);
  await userEvent.keyboard('{ArrowRight}');
  await userEvent.keyboard(' ');
  expect(shownSelection()).toEqual([index(0, 0)]);
  await userEvent.keyboard(' ');
  expect(shownSelection()).toEqual([index(0, 0), index(1, 0)]);
  document.removeEventListener('keydown', record);

  expect(prevented).toEqual([true, true, true, true]);
  expect(reported).toEqual([[0, 4], [0], [0, 4]]);
});

test('Shift+Arrows paint a live rectangle from the slot where Shift started, until Shift is released', async () => {
  await mountAndTabIn(entry({ selection: new Set([index(1, 1), index(2, 0)]) }));
  await userEvent.keyboard('{ArrowDown}');
  expect(focusedSlot()).toBe(index(0, 1));
  expect(shownSelection()).toEqual([5, 8]);

  // From an unselected slot, the rectangle adds.
  await userEvent.keyboard('{Shift>}{ArrowRight}');
  expect(focusedSlot()).toBe(index(1, 1));
  expect(shownSelection()).toEqual([1, 5, 8]);
  await userEvent.keyboard('{ArrowRight}{ArrowUp}');
  expect(shownSelection()).toEqual([0, 1, 4, 5, 8, 9]);
  // Shrinking puts the slots that leave the rectangle back how they were.
  await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
  expect(shownSelection()).toEqual([0, 1, 5, 8]);
  await userEvent.keyboard('{ArrowRight}{/Shift}');
  expect(shownSelection()).toEqual([0, 1, 4, 5, 8]);

  // With Shift released, the arrows only move focus.
  await userEvent.keyboard('{ArrowRight}{ArrowDown}{ArrowDown}{ArrowUp}{ArrowUp}');
  expect(focusedSlot()).toBe(index(2, 0));
  expect(shownSelection()).toEqual([0, 1, 4, 5, 8]);
  // A new rectangle, from a selected slot: it removes.
  await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}');
  expect(shownSelection()).toEqual([0, 1, 5]);
  expect(focusedSlot()).toBe(index(1, 0));
  expect(reported.at(-1)).toEqual([0, 1, 5]);
});

test('a keyboard rectangle ends when focus leaves the grid, even with Shift still held', async () => {
  await mountAndTabIn();

  await userEvent.keyboard('{Shift>}{ArrowRight}{Tab}{/Shift}');
  expect(shownSelection()).toEqual([index(0, 0), index(1, 0)]);
  expect(document.activeElement).toHaveAccessibleName('Before');

  // Back in the grid, on the slot where focus left: the keys start afresh from there.
  await userEvent.tab();
  expect(focusedSlot()).toBe(index(1, 0));
  await userEvent.keyboard(' ');
  expect(shownSelection()).toEqual([index(0, 0)]);
  await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');
  expect(shownSelection()).toEqual([index(0, 0), index(1, 0), index(1, 1)]);
});

test('a click moves keyboard focus to the slot clicked, without showing the focus ring', async () => {
  await mountAndTabIn();

  await userEvent.click(slotCell(index(2, 1)));
  expect(shownSelection()).toEqual([index(2, 1)]);
  expect(focusedSlot()).toBe(index(2, 1));
  expect(document.activeElement?.matches(':focus-visible')).toBe(false);

  // The keys carry on from there.
  await userEvent.keyboard(' ');
  expect(shownSelection()).toEqual([]);
  await userEvent.keyboard('{ArrowLeft} ');
  expect(shownSelection()).toEqual([index(1, 1)]);
});

test('Shift+Arrow at the edge of the dates moves nothing and paints nothing', async () => {
  await mountAndTabIn();

  await userEvent.keyboard('{Shift>}{ArrowLeft}{ArrowUp}{/Shift}');
  expect(focusedSlot()).toBe(index(0, 0));
  expect(shownSelection()).toEqual([]);
  await userEvent.keyboard('{Control>}{End}{/Control}{Shift>}{ArrowRight}{ArrowDown}{/Shift}');
  expect(focusedSlot()).toBe(index(2, 3));
  expect(shownSelection()).toEqual([]);
  expect(reported).toEqual([]);
});

/** The heatmap ramp, from docs/design-system/README.md ("Heatmap ramp"). */
const HEAT_FILLS = [
  'rgb(37, 37, 39)',
  'rgb(49, 55, 51)',
  'rgb(64, 74, 67)',
  'rgb(78, 93, 83)',
  'rgb(93, 113, 100)',
  'rgb(143, 180, 156)',
];
/** Your selection: a 2 px white inset ring (--color-slot-mark, --slot-mark-width). */
const RING = 'rgb(245, 245, 247) 0px 0px 0px 2px inset';
/** On heat 5, a 1 px dark line just inside the ring (--color-slot-mark-line). */
const LINE = 'rgb(22, 22, 24) 0px 0px 0px 3px inset';

/** Slot `n` at heat level n mod 6, so dates 0 and 1 hold every level once each. */
const everyHeat = () =>
  entry().slots.map((slot, n) => ({ ...slot, heat: (n % 6) as GridSlot['heat'] }));

test('your selection is a white ring on every heat level, with a dark line inside it on heat 5', () => {
  // Slots 0 to 5 are selected, one per heat level; slots 6 to 11 aren't.
  mount(entry({ slots: everyHeat(), selection: new Set([0, 1, 2, 3, 4, 5]) }));

  for (let slot = 0; slot < 12; slot++) {
    const style = getComputedStyle(slotCell(slot).element());
    const heat = slot % 6;
    // The fill is the heat level, selected or not.
    expect(style.backgroundColor).toBe(HEAT_FILLS[heat]);
    if (slot >= 6) expect(style.boxShadow).toBe('none');
    else expect(style.boxShadow).toBe(heat === 5 ? `${RING}, ${LINE}` : RING);
  }
});

test('keyboard focus on a selected slot shows the focus ring and your ring together', async () => {
  await mountAndTabIn(entry({ slots: everyHeat(), selection: new Set([0, 5]) }));

  const shadow = () => getComputedStyle(document.activeElement as Element).boxShadow;
  // --shadow-focus-slot: the accent outside a 2 px page-colour gap.
  const focusRing = 'rgb(22, 22, 24) 0px 0px 0px 2px, rgb(143, 180, 156) 0px 0px 0px 4px';
  expect(shadow()).toBe(`${focusRing}, ${RING}`);
  await userEvent.keyboard('{ArrowDown}');
  expect(shadow()).toBe(focusRing);
  await userEvent.keyboard('{ArrowRight}');
  expect(focusedSlot()).toBe(5);
  expect(shadow()).toBe(`${focusRing}, ${RING}, ${LINE}`);
});

test('mouse hover shows the lighter overlay and the count tooltip; keyboard focus or a tap shows none', async () => {
  const before = await mountAndTabIn(
    entry({
      slots: entry().slots.map((slot, n) => ({ ...slot, tooltip: `${n % 6} of 5 free` })),
      selection: new Set([index(1, 0)]),
    }),
  );
  const shownTooltips = () =>
    page
      .getByText(/of 5 free$/)
      .elements()
      .filter((element) => element.checkVisibility())
      .map((element) => element.textContent);
  // The mouse is off the grid (an earlier test may have left it anywhere).
  await userEvent.hover(before);
  expect(focusedSlot()).toBe(index(0, 0));
  expect(shownTooltips()).toEqual([]);

  await userEvent.hover(slotCell(index(1, 0)));
  expect(shownTooltips()).toEqual(['4 of 5 free']);
  // --color-slot-hover: a 12% light overlay on the heat fill, under your ring.
  const style = getComputedStyle(slotCell(index(1, 0)).element());
  expect(style.backgroundImage).toMatch(/^linear-gradient\(.*0\.12\)/);
  expect(style.boxShadow).toBe(RING);
  await userEvent.hover(before);
  expect(shownTooltips()).toEqual([]);

  // A tap paints, and shows nothing more.
  const touch = finger();
  touch.down(index(2, 1));
  touch.up();
  expect(shownSelection()).toEqual([index(1, 0), index(2, 1)]);
  expect(shownTooltips()).toEqual([]);
});

test('update changes the heatmap under your selection, which stays as it is', async () => {
  mount(entry({ selection: new Set([0, 5]) }));
  await userEvent.click(slotCell(11));
  const cells = page.getByRole('gridcell').elements();

  grid?.update({ slots: everyHeat() });
  expect(page.getByRole('gridcell').elements()).toEqual(cells);
  expect(shownSelection()).toEqual([0, 5, 11]);
  expect(getComputedStyle(slotCell(0).element()).boxShadow).toBe(RING);
  // Slots 5 and 11 are now at heat 5: the dark line shows inside the ring.
  expect(getComputedStyle(slotCell(5).element()).boxShadow).toBe(`${RING}, ${LINE}`);
  expect(getComputedStyle(slotCell(11).element()).boxShadow).toBe(`${RING}, ${LINE}`);
  expect(reported).toEqual([[0, 5, 11]]);
});

test('dispose removes the grid and stops painting, even mid-drag', async () => {
  const box = mount();
  const root = box.firstElementChild as HTMLElement;
  const touch = finger();
  touch.down(index(0, 0));

  grid?.dispose();
  grid = undefined;
  expect(box.childElementCount).toBe(0);

  // Put the old nodes back: nothing in them answers any more.
  box.append(root);
  touch.move(index(2, 3));
  await frames();
  touch.up();
  await userEvent.click(slotCell(index(1, 1)));
  await userEvent.keyboard(' ');
  expect(shownSelection()).toEqual([index(0, 0)]);
  expect(reported).toEqual([[index(0, 0)]]);
});

describe('auto-scroll', () => {
  /** The longest time window, 0:00 to midnight: 48 slots a date, 1,152 px of slots. */
  const allDay = () =>
    entry({
      timeWindow: { start: 0, end: 24 },
      slots: Array.from({ length: DATES.length * 48 }, (_, slot) => ({
        heat: 0,
        label: slotName(slot),
        tooltip: '0 of 5 free',
      })),
    });
  /** Holds a finger still long enough that an auto-scroll would have shown. */
  const hold = () => new Promise((resolve) => setTimeout(resolve, 400));

  afterEach(async () => {
    window.scrollTo(0, 0);
    await page.viewport(414, 896);
  });

  /**
   * A phone-sized page with the all-day grid, scrolled so the grid's top is `into` px
   * above the top of the screen and its date header is stuck there.
   */
  async function scrolledGrid(into: number) {
    await page.viewport(400, 600);
    mount(allDay());
    const gridTop = page.getByRole('grid').element().getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, gridTop + into);
    const [head] = page.getByRole('rowgroup').elements();
    const column = slotCell(48).element().getBoundingClientRect();
    return {
      /** The bottom of the sticky header, where the slots show from. */
      top: head?.getBoundingClientRect().bottom ?? 0,
      bottom: document.documentElement.clientHeight,
      /** The middle of date 1's column. */
      x: column.left + column.width / 2,
    };
  }

  /**
   * The slot at a point on screen, by the slots' rects as the painting reckons it. Not
   * `elementFromPoint`: WebKit snaps its hit-test to whole pixels, so a point less than
   * a pixel above a slot's fractional top edge would land on that slot, not the one the
   * painting picks.
   */
  const slotUnder = ({ x, y }: Point) => {
    const cell = page
      .getByRole('gridcell')
      .elements()
      .find((cell) => {
        const rect = cell.getBoundingClientRect();
        return rect.left <= x && x < rect.right && rect.top <= y && y < rect.bottom;
      });
    return Number(cell?.getAttribute('aria-label')?.replace('Slot ', ''));
  };
  /** The page's scroll position, polled until the auto-scroll has gone far enough. */
  const scrollY = () => expect.poll(() => window.scrollY, { timeout: 3000 });
  /** Every slot from `first` to `last`, both included. */
  const run = (first: SlotIndex, last: SlotIndex) =>
    Array.from({ length: last - first + 1 }, (_, n) => first + n);

  test('a drag held near the bottom edge scrolls the page and paints down to the slot under the finger', async () => {
    const screen = await scrolledGrid(100);
    expect(screen.top).toBeGreaterThan(0);
    const start = { x: screen.x, y: (screen.top + screen.bottom) / 2 };
    const end = { x: screen.x, y: screen.bottom - 8 };
    const first = slotUnder(start);
    const scrolled = window.scrollY;

    const touch = finger();
    touch.down(start);
    touch.move(end);
    await scrollY().toBeGreaterThan(scrolled + 100);
    // The finger never moved, but the slots under it did: they're painted down to it.
    touch.up();
    const last = slotUnder(end);
    expect(last).toBeGreaterThan(first + 4);
    expect(shownSelection()).toEqual(run(first, last));
  });

  test('a drag held just under the sticky header scrolls the page up and paints up to the slot under the finger', async () => {
    const screen = await scrolledGrid(700);
    const start = { x: screen.x, y: (screen.top + screen.bottom) / 2 };
    const end = { x: screen.x, y: screen.top + 8 };
    const first = slotUnder(start);
    const scrolled = window.scrollY;

    const touch = finger();
    touch.down(start);
    touch.move(end);
    await scrollY().toBeLessThan(scrolled - 100);
    touch.up();
    const last = slotUnder(end);
    expect(last).toBeLessThan(first - 4);
    expect(shownSelection()).toEqual(run(last, first));
  });

  test('a drag that starts in an edge zone scrolls only once the finger has left the zone, or gone past the edge', async () => {
    const screen = await scrolledGrid(100);
    const inZone = { x: screen.x, y: screen.bottom - 10 };
    let scrolled = window.scrollY;

    const touch = finger();
    touch.down(inZone);
    await hold();
    expect(window.scrollY).toBe(scrolled);
    // Out of the zone and back in: now it scrolls.
    touch.move({ ...inZone, y: screen.bottom - 100 });
    await frames();
    touch.move(inZone);
    await scrollY().toBeGreaterThan(scrolled + 50);
    touch.up();

    scrolled = window.scrollY;
    const again = finger(102);
    again.down(inZone);
    await hold();
    expect(window.scrollY).toBe(scrolled);
    // Past the edge: it scrolls straight away.
    again.move({ ...inZone, y: screen.bottom + 10 });
    await scrollY().toBeGreaterThan(scrolled + 50);
    again.up();
  });
});
