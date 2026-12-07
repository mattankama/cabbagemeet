import '../styles/index.css';
import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import {
  type AvailabilityGrid,
  type GridSlot,
  mountAvailabilityGrid,
  type ReadOnlyGridInput,
} from './availability-grid';

// The device locale is en-US in this project (vite.config.ts).

const DATES = ['2026-12-08', '2026-12-09', '2026-12-11'];
const DATE_NAMES = ['Tuesday 8 December', 'Wednesday 9 December', 'Friday 11 December'];
const TIMES = ['9:00', '9:30', '10:00', '10:30', '11:00'];

/** The caller's text for a slot, as the screens will write it. */
function slotAt(date: number, slot: number, heat: GridSlot['heat'] = 0): GridSlot {
  const count = `${heat} of 5 free`;
  return {
    heat,
    label: `${DATE_NAMES[date]}, ${TIMES[slot]} to ${TIMES[slot + 1]}, ${count}`,
    tooltip: count,
  };
}

/** Three dates, 9:00 to 11:00: four slots per date, indexed date * 4 + slot. */
function heatmap(overrides: Partial<ReadOnlyGridInput> = {}): ReadOnlyGridInput {
  return {
    label: 'Availability so far',
    dates: DATES,
    timeWindow: { start: 9, end: 11 },
    mode: 'read-only',
    slots: DATES.flatMap((_, date) => [0, 1, 2, 3].map((slot) => slotAt(date, slot))),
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
});

function mount(input = heatmap()): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  grid = mountAvailabilityGrid(container, input);
  return container;
}

/**
 * Mounts the grid between two text fields, so tabbing has somewhere to come from and go
 * to. (Text fields, because WebKit on macOS leaves buttons out of the tab order.)
 */
function mountBetweenFields(input = heatmap()) {
  const box = mount(input);
  const before = document.createElement('input');
  before.setAttribute('aria-label', 'Before');
  const after = document.createElement('input');
  after.setAttribute('aria-label', 'After');
  box.prepend(before);
  box.append(after);
  return { before, after };
}

/** Checks that focus is on the given slot of the default heatmap. */
function expectFocusOn(date: number, slot: number) {
  expect(document.activeElement).toHaveAttribute('role', 'gridcell');
  expect(document.activeElement).toHaveAccessibleName(slotAt(date, slot).label);
}

/** A time as en-US writes it, whichever space the engine puts before AM or PM. */
const time = (clock: string, half: 'AM' | 'PM') => new RegExp(`^${clock}\\s${half}$`);

test('the read-only grid follows the APG grid pattern: a row per time, a header per date and per time, a cell per slot', async () => {
  mount();

  const gridElement = page.getByRole('grid', { name: 'Availability so far' });
  await expect.element(gridElement).toHaveAttribute('aria-readonly', 'true');
  const [headerRow, ...rows] = gridElement.getByRole('row').elements();

  // The corner above the time gutter is an empty header, so each date header sits in
  // the same column as its slots.
  const columnHeaders = Array.from(headerRow?.querySelectorAll('[role="columnheader"]') ?? []);
  expect(columnHeaders).toHaveLength(1 + 3);
  expect(columnHeaders[0]).toHaveAccessibleName('');
  expect(columnHeaders[1]).toHaveAccessibleName('Tuesday, December 8');
  expect(columnHeaders[2]).toHaveAccessibleName('Wednesday, December 9');
  expect(columnHeaders[3]).toHaveAccessibleName('Friday, December 11');

  expect(rows).toHaveLength(4);
  const times = [time('9:00', 'AM'), time('9:30', 'AM'), time('10:00', 'AM'), time('10:30', 'AM')];
  rows.forEach((row, slot) => {
    const cells = Array.from(row.querySelectorAll('[role]'));
    expect(cells.map((cell) => cell.getAttribute('role'))).toEqual([
      'rowheader',
      'gridcell',
      'gridcell',
      'gridcell',
    ]);
    expect(cells[0]).toHaveAccessibleName(times[slot] as RegExp);
    // Each slot's accessible name is exactly the caller's text.
    cells.slice(1).forEach((cell, date) => {
      expect(cell).toHaveAccessibleName(slotAt(date, slot).label);
    });
  });
});

test('the grid is one tab stop, and Tab enters it on the first slot', async () => {
  const { before, after } = mountBetweenFields();

  before.focus();
  await userEvent.tab();
  expectFocusOn(0, 0);

  await userEvent.tab();
  expect(document.activeElement).toBe(after);

  await userEvent.tab({ shift: true });
  expectFocusOn(0, 0);
});

test('the arrow keys move focus one slot and stop at the first and last date and slot, never wrapping', async () => {
  const { before, after } = mountBetweenFields();
  before.focus();
  await userEvent.tab();

  await userEvent.keyboard('{ArrowLeft}{ArrowUp}');
  expectFocusOn(0, 0);
  await userEvent.keyboard('{ArrowRight}');
  expectFocusOn(1, 0);
  await userEvent.keyboard('{ArrowDown}');
  expectFocusOn(1, 1);
  await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
  expectFocusOn(2, 1);
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
  expectFocusOn(2, 3);
  await userEvent.keyboard('{ArrowLeft}{ArrowUp}');
  expectFocusOn(1, 2);

  // The tab stop stays where focus last was.
  await userEvent.tab();
  expect(document.activeElement).toBe(after);
  await userEvent.tab({ shift: true });
  expectFocusOn(1, 2);
});

test('Home and End go to the first and last date in the row, Ctrl+Home and Ctrl+End to the first and last slot', async () => {
  const { before } = mountBetweenFields();
  before.focus();
  await userEvent.tab();
  await userEvent.keyboard('{ArrowDown}{ArrowRight}');

  await userEvent.keyboard('{End}');
  expectFocusOn(2, 1);
  await userEvent.keyboard('{Home}');
  expectFocusOn(0, 1);
  await userEvent.keyboard('{Control>}{End}{/Control}');
  expectFocusOn(2, 3);
  await userEvent.keyboard('{Control>}{Home}{/Control}');
  expectFocusOn(0, 0);
});

test('Page Up and Page Down are left to the browser', async () => {
  const { before } = mountBetweenFields();
  before.focus();
  await userEvent.tab();
  await userEvent.keyboard('{ArrowDown}');
  const prevented: boolean[] = [];
  const record = (event: KeyboardEvent) => prevented.push(event.defaultPrevented);
  document.addEventListener('keydown', record);

  await userEvent.keyboard('{PageDown}{PageUp}');
  document.removeEventListener('keydown', record);

  expect(prevented).toEqual([false, false]);
  expectFocusOn(0, 1);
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

/** Every slot's heat level, cycling 0 to 5 through the slots. */
const allHeats = (offset = 0) =>
  DATES.flatMap((_, date) =>
    [0, 1, 2, 3].map((slot) =>
      slotAt(date, slot, ((date * 4 + slot + offset) % 6) as GridSlot['heat']),
    ),
  );

const slotCell = (slot: GridSlot) => page.getByRole('gridcell', { name: slot.label, exact: true });

test('each slot is filled with the colour of its heat level', async () => {
  const slots = allHeats();
  mount(heatmap({ slots }));

  for (const slot of slots) {
    const cell = slotCell(slot).element();
    expect(getComputedStyle(cell).backgroundColor).toBe(HEAT_FILLS[slot.heat]);
  }
});

test.each([200, 320, 400, 1000])(
  'in a %i px container, date columns stretch up to 96 px and the grid sits at the left',
  (width) => {
    const box = mount();
    box.style.width = `${width}px`;
    const boxRect = box.getBoundingClientRect();
    const headers = page.getByRole('columnheader').elements().slice(1);
    const columns = headers.map((header) => header.getBoundingClientRect());
    const firstRow = page.getByRole('row').elements()[1];
    const slots = Array.from(firstRow?.querySelectorAll('[role="gridcell"]') ?? [], (cell) =>
      cell.getBoundingClientRect(),
    );

    const columnWidth = columns[0]?.width ?? 0;
    for (const [date, column] of columns.entries()) {
      expect(column.width).toBeCloseTo(columnWidth, 1);
      expect(column.width).toBeLessThanOrEqual(96);
      // Each date's slots sit under its header.
      expect(slots[date]?.left).toBeCloseTo(column.left, 1);
      expect(slots[date]?.width).toBeCloseTo(column.width, 1);
    }

    const gridRect = page.getByRole('grid').element().getBoundingClientRect();
    expect(gridRect.left).toBeCloseTo(boxRect.left, 1);
    const gridRight = columns.at(-1)?.right ?? 0;
    if (columnWidth < 96) expect(gridRight).toBeCloseTo(boxRect.right, 1);
    else expect(gridRight).toBeLessThan(boxRect.right);
  },
);

/** What a header shows on screen, with its lines joined by spaces. */
const shown = (element: Element) =>
  // biome-ignore lint/performance/useDomNodeTextContent: the text as rendered, a line per part
  (element as HTMLElement).innerText.replace(/\s+/g, ' ').trim();

test('date headers show the weekday and day, and the time gutter is labelled on the hour, in 12-hour time for en-US', () => {
  mount();

  const dateHeaders = page.getByRole('columnheader').elements().slice(1);
  expect(dateHeaders.map(shown)).toEqual(['Tue 8', 'Wed 9', 'Fri 11']);
  const timeHeaders = page.getByRole('rowheader').elements();
  expect(timeHeaders.map(shown)).toEqual(['9 AM', '', '10 AM', '']);
});

/** The longest time window, 0:00 to midnight: 48 slots a date, taller than the page. */
function allDay(): ReadOnlyGridInput {
  return heatmap({
    timeWindow: { start: 0, end: 24 },
    slots: Array.from({ length: 3 * 48 }, (_, index) => ({
      heat: 0,
      label: `Date ${Math.floor(index / 48)}, slot ${index % 48}`,
      tooltip: '0 of 5 free',
    })),
  });
}

test('the date header sticks to the top, and focus moving to a row out of view scrolls it into view below the header', async () => {
  const { before } = mountBetweenFields(allDay());
  const header = page.getByRole('row').elements()[0] as HTMLElement;
  const focusedRect = () => (document.activeElement as HTMLElement).getBoundingClientRect();
  before.focus();
  await userEvent.tab();

  // Down to the last slot, far below the fold: the page scrolls and the header sticks.
  await userEvent.keyboard('{Control>}{End}{/Control}');
  expect(document.activeElement).toHaveAccessibleName('Date 2, slot 47');
  expect(focusedRect().bottom).toBeLessThanOrEqual(document.documentElement.clientHeight);
  expect(page.getByRole('grid').element().getBoundingClientRect().top).toBeLessThan(0);
  expect(header.getBoundingClientRect().top).toBeCloseTo(0, 0);

  // Back up a row at a time, past the rows hidden under the header: each one comes out
  // below the header rather than behind it.
  for (let slot = 46; slot >= 0; slot--) {
    await userEvent.keyboard('{ArrowUp}');
    expect(document.activeElement).toHaveAccessibleName(`Date 2, slot ${slot}`);
    expect(focusedRect().top).toBeGreaterThanOrEqual(header.getBoundingClientRect().bottom);
  }

  // And the same for a jump.
  await userEvent.keyboard('{Control>}{End}{/Control}');
  await userEvent.keyboard('{Control>}{Home}{/Control}');
  expect(document.activeElement).toHaveAccessibleName('Date 0, slot 0');
  expect(focusedRect().top).toBeGreaterThanOrEqual(header.getBoundingClientRect().bottom);
  expect(focusedRect().top).toBeGreaterThanOrEqual(0);
});

test('keyboard focus shows the slot focus ring: the accent outside a 2 px page-colour gap', async () => {
  const { before } = mountBetweenFields();
  before.focus();
  await userEvent.tab();
  await userEvent.keyboard('{ArrowRight}');

  // --shadow-focus-slot, from docs/design-system/README.md ("Slot states").
  const ring = getComputedStyle(document.activeElement as Element).boxShadow;
  expect(ring).toContain('rgb(22, 22, 24) 0px 0px 0px 2px');
  expect(ring).toContain('rgb(143, 180, 156) 0px 0px 0px 4px');
  expect(getComputedStyle(slotCell(slotAt(0, 0)).element()).boxShadow).toBe('none');
});

/** The default heatmap, with a tooltip that names each slot: "Tooltip 1-2" is date 1, slot 2. */
const withTooltips = () =>
  heatmap({
    slots: DATES.flatMap((_, date) =>
      [0, 1, 2, 3].map((slot) => ({ ...slotAt(date, slot), tooltip: `Tooltip ${date}-${slot}` })),
    ),
  });

/** The texts of the tooltips on screen. */
const shownTooltips = () =>
  page
    .getByText(/^Tooltip \d-\d$/)
    .elements()
    .filter((element) => element.checkVisibility())
    .map((element) => element.textContent);

test('a slot shows its tooltip while it has keyboard focus', async () => {
  const { before } = mountBetweenFields(withTooltips());
  // The slot under the mouse would win, and an earlier test file in the same tab can leave
  // the mouse anywhere: it rests on the field before the grid.
  await userEvent.hover(before);
  before.focus();
  expect(shownTooltips()).toEqual([]);

  await userEvent.tab();
  expect(shownTooltips()).toEqual(['Tooltip 0-0']);
  await userEvent.keyboard('{ArrowRight}{ArrowDown}');
  expect(shownTooltips()).toEqual(['Tooltip 1-1']);

  await userEvent.tab();
  expect(shownTooltips()).toEqual([]);
});

test('hovering a slot with the mouse shows its tooltip over a lighter slot, and changes nothing else', async () => {
  const { after } = mountBetweenFields(withTooltips());
  const gridElement = page.getByRole('grid').element();
  const untouched = gridElement.outerHTML;
  const hovered = slotCell(slotAt(2, 1)).element();

  await userEvent.hover(hovered);
  expect(shownTooltips()).toEqual(['Tooltip 2-1']);
  // The tooltip sits just above its slot.
  const tip = page.getByText('Tooltip 2-1').element().getBoundingClientRect();
  const slotRect = hovered.getBoundingClientRect();
  expect(tip.bottom).toBeLessThanOrEqual(slotRect.top);
  expect(tip.bottom).toBeGreaterThan(slotRect.top - 12);
  expect(tip.left).toBeLessThan(slotRect.right);
  expect(tip.right).toBeGreaterThan(slotRect.left);
  // --color-slot-hover: a 12% light overlay on the heat fill.
  expect(getComputedStyle(hovered).backgroundImage).toMatch(/^linear-gradient\(.*0\.12\)/);

  await userEvent.hover(slotCell(slotAt(0, 3)));
  expect(shownTooltips()).toEqual(['Tooltip 0-3']);
  expect(getComputedStyle(hovered).backgroundImage).toBe('none');

  await userEvent.hover(after);
  expect(shownTooltips()).toEqual([]);
  expect(gridElement.outerHTML).toBe(untouched);
  expect(document.activeElement).toBe(document.body);
});

/**
 * A finger pressing `target`, moving by each offset in turn, then lifting (or the
 * browser taking the gesture over for a scroll, with `pointercancel`). Scripted pointer
 * events, as in the prototype's checks: no test runner drives real touch in every engine.
 */
function finger(
  target: Element,
  moves: ReadonlyArray<readonly [number, number]> = [],
  end: 'pointerup' | 'pointercancel' = 'pointerup',
) {
  const rect = target.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const at = (dx: number, dy: number): PointerEventInit => ({
    pointerId: 7,
    pointerType: 'touch',
    isPrimary: true,
    bubbles: true,
    cancelable: true,
    clientX: x + dx,
    clientY: y + dy,
  });
  target.dispatchEvent(new PointerEvent('pointerdown', at(0, 0)));
  let last: readonly [number, number] = [0, 0];
  for (const move of moves) {
    target.dispatchEvent(new PointerEvent('pointermove', at(...move)));
    last = move;
  }
  target.dispatchEvent(new PointerEvent(end, at(...last)));
}

test('a tap on a slot shows its tooltip until a tap elsewhere, and changes nothing else', () => {
  mount(withTooltips());
  const gridElement = page.getByRole('grid').element();
  const untouched = gridElement.outerHTML;

  finger(slotCell(slotAt(1, 2)).element());
  expect(shownTooltips()).toEqual(['Tooltip 1-2']);
  // A finger that barely moves still taps.
  finger(slotCell(slotAt(2, 0)).element(), [[2, 3]]);
  expect(shownTooltips()).toEqual(['Tooltip 2-0']);
  expect(gridElement.outerHTML).toBe(untouched);

  finger(document.body);
  expect(shownTooltips()).toEqual([]);
});

test('a press that moves far enough to scroll or swipe is not a tap', () => {
  mount(withTooltips());
  const cell = slotCell(slotAt(1, 1)).element();

  // A vertical pan: the browser scrolls the page and cancels the pointer.
  finger(
    cell,
    [
      [0, 4],
      [0, 12],
    ],
    'pointercancel',
  );
  expect(shownTooltips()).toEqual([]);
  // A sideways swipe.
  finger(cell, [
    [-6, 0],
    [-30, 1],
  ]);
  expect(shownTooltips()).toEqual([]);
});

test('Escape puts the tooltip away until focus or the pointer moves on', async () => {
  const { before } = mountBetweenFields(withTooltips());
  before.focus();
  await userEvent.tab();
  expect(shownTooltips()).toEqual(['Tooltip 0-0']);

  await userEvent.keyboard('{Escape}');
  expect(shownTooltips()).toEqual([]);
  expectFocusOn(0, 0);
  await userEvent.keyboard('{ArrowDown}');
  expect(shownTooltips()).toEqual(['Tooltip 0-1']);

  await userEvent.hover(slotCell(slotAt(2, 2)));
  expect(shownTooltips()).toEqual(['Tooltip 2-2']);
  await userEvent.keyboard('{Escape}');
  expect(shownTooltips()).toEqual([]);
});

test('the whole read-only grid lets the page pan vertically and pinch-zoom, and nothing in it sets touch-action: none', () => {
  const box = mount();
  const expected = CSS.supports('touch-action', 'pan-y pinch-zoom') ? 'pan-y pinch-zoom' : 'pan-y';

  // touch-action isn't inherited: what applies is the intersection up the ancestor chain.
  const chain = (element: Element | null): Element[] =>
    element ? [element, ...chain(element.parentElement)] : [];
  for (const cell of [
    ...page.getByRole('gridcell').elements(),
    ...page.getByRole('columnheader').elements(),
    ...page.getByRole('rowheader').elements(),
  ]) {
    const actions = chain(cell).map((element) => getComputedStyle(element).touchAction);
    expect(actions.filter((action) => action !== 'auto')).toEqual([expected]);
  }
  for (const element of box.querySelectorAll('*')) {
    expect(getComputedStyle(element).touchAction).not.toBe('none');
  }
});

/**
 * The edges of a slot that a highlight's outline runs along: on Results, a time range's
 * slots are outlined as one run (docs/design-system/README.md, "Slot states").
 */
function outlineEdges(cell: Element) {
  const style = getComputedStyle(cell, '::after');
  return (['top', 'right', 'bottom', 'left'] as const).filter(
    (edge) =>
      style.getPropertyValue(`border-${edge}-style`) === 'solid' &&
      style.getPropertyValue(`border-${edge}-width`) === '2px' &&
      // --color-range-outline
      style.getPropertyValue(`border-${edge}-color`) === 'rgb(245, 245, 247)',
  );
}

/** Every slot's opacity, by slot index, once any fade has finished. */
const opacities = () =>
  page
    .getByRole('gridcell')
    .elements()
    .map((cell) => getComputedStyle(cell).opacity);

/** The slots of the default heatmap in `SlotIndex` order: date * 4 + slot. */
const cellsInSlotOrder = () =>
  DATES.flatMap((_, date) => [0, 1, 2, 3].map((slot) => slotCell(slotAt(date, slot)).element()));

test('update can highlight slots: each run of them is outlined as one, and every other slot dims', async () => {
  mount();
  const cells = cellsInSlotOrder();
  const dimmedBut = (...shown: number[]) =>
    cells.map((_, index) => (shown.includes(index) ? '1' : '0.4')); // --slot-dim-opacity

  // Date 1, 9:30 to 10:30: two back-to-back slots, outlined together.
  grid?.update({ highlight: new Set([5, 6]) });
  await expect
    .poll(() => cells.map((cell) => getComputedStyle(cell).opacity))
    .toEqual(dimmedBut(5, 6));
  expect(cells.map(outlineEdges)).toEqual(
    cells.map((_, index) => {
      if (index === 5) return ['top', 'right', 'left'];
      if (index === 6) return ['right', 'bottom', 'left'];
      return [];
    }),
  );

  // A single slot is outlined all round.
  grid?.update({ highlight: new Set([8]) });
  await expect
    .poll(() => cells.map((cell) => getComputedStyle(cell).opacity))
    .toEqual(dimmedBut(8));
  expect(cells.map(outlineEdges)).toEqual(
    cells.map((_, index) => (index === 8 ? ['top', 'right', 'bottom', 'left'] : [])),
  );
});

test("a highlighted run's rows paint over the rows after them, so the rows below don't cover its outline", () => {
  mount();
  const rows = page.getByRole('row').elements().slice(1);
  const raised = () =>
    rows.map((row) => {
      const style = getComputedStyle(row);
      return style.position === 'relative' && style.zIndex === '1';
    });
  expect(raised()).toEqual([false, false, false, false]);

  // Date 1, 9:30 to 10:30: the second and third rows.
  grid?.update({ highlight: new Set([5, 6]) });
  expect(raised()).toEqual([false, true, true, false]);

  grid?.update({ highlight: new Set() });
  expect(raised()).toEqual([false, false, false, false]);
});

test('an empty highlight outlines nothing and dims nothing', async () => {
  mount();
  grid?.update({ highlight: new Set([1, 2, 3]) });
  await expect.poll(opacities).toContain('0.4');

  grid?.update({ highlight: new Set() });
  await expect.poll(opacities).toEqual(Array(12).fill('1'));
  expect(cellsInSlotOrder().map(outlineEdges)).toEqual(Array(12).fill([]));
});

test('update changes the heat levels and the text in place, without remounting', async () => {
  const { before } = mountBetweenFields(withTooltips());
  before.focus();
  await userEvent.tab();
  await userEvent.keyboard('{ArrowRight}');
  const focused = document.activeElement;
  const cells = page.getByRole('gridcell').elements();

  const slots = allHeats(3).map((slot) => ({
    ...slot,
    label: `Later: ${slot.label}`,
    tooltip: 'Tooltip 9-9',
  }));
  grid?.update({ label: 'Availability now', slots });

  expect(page.getByRole('grid', { name: 'Availability now' }).elements()).toHaveLength(1);
  const cellsNow = page.getByRole('gridcell').elements();
  expect(cellsNow.every((cell, index) => cell === cells[index])).toBe(true);
  for (const slot of slots) {
    const cell = slotCell(slot).element();
    expect(getComputedStyle(cell).backgroundColor).toBe(HEAT_FILLS[slot.heat]);
  }
  // Focus stays on the same slot, which now has its new name and tooltip.
  expect(document.activeElement).toBe(focused);
  expect(focused).toHaveAccessibleName(slots[4]?.label as string);
  expect(shownTooltips()).toEqual(['Tooltip 9-9']);
});

test('dispose removes the grid and its listeners', async () => {
  const box = mount(withTooltips());
  const root = box.firstElementChild as HTMLElement;
  const cell = slotCell(slotAt(1, 1)).element() as HTMLElement;

  grid?.dispose();
  grid = undefined;
  expect(box.childElementCount).toBe(0);

  // Put the old nodes back: nothing in them answers any more.
  box.append(root);
  cell.focus();
  await userEvent.keyboard('{ArrowRight}');
  expect(document.activeElement).toBe(cell);
  await userEvent.hover(cell);
  finger(cell);
  expect(shownTooltips()).toEqual([]);
});
