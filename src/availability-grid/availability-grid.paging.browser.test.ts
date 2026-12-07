import '../styles/index.css';
import { afterEach, describe, expect, test } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import {
  type AvailabilityGrid,
  type AvailabilityGridInput,
  type EntryGridInput,
  mountAvailabilityGrid,
  type ReadOnlyGridInput,
} from './availability-grid';

// Paging (ADR-0009, ADR-0010): when the dates don't fit at 44 px each, the grid shows
// five at a time, paged by the arrows, a swipe or the keyboard. The device locale is
// en-US in this project (vite.config.ts).

declare module 'vitest/browser' {
  interface BrowserCommands {
    /** Turns the page's reduced-motion preference on or off (vite.config.ts). */
    emulateReducedMotion: (reduce: boolean) => Promise<void>;
  }
}

/** Every day from Tuesday 1 December 2026. */
const days = (count: number) =>
  Array.from({ length: count }, (_, day) => `2026-12-${String(day + 1).padStart(2, '0')}`);

/**
 * Each slot is named by its place, so a test can read it off the page: "Date 3, slot 1".
 * The time window is 9:00 to 11:00: four slots a date.
 */
const slotName = (date: number, slot: number) => `Date ${date}, slot ${slot}`;

function heatmap(dateCount = 14): ReadOnlyGridInput {
  const dates = days(dateCount);
  return {
    label: 'Availability so far',
    dates,
    timeWindow: { start: 9, end: 11 },
    mode: 'read-only',
    slots: dates.flatMap((_, date) =>
      [0, 1, 2, 3].map((slot) => ({
        heat: 0 as const,
        label: slotName(date, slot),
        tooltip: `Tooltip ${date}-${slot}`,
      })),
    ),
  };
}

let container: HTMLElement | undefined;
let grid: AvailabilityGrid | undefined;

afterEach(async () => {
  grid?.dispose();
  grid = undefined;
  container?.remove();
  container = undefined;
  await page.viewport(414, 896);
});

/** Mounts the grid in a container `width` px wide. */
function mount(input: AvailabilityGridInput, width: number): HTMLElement {
  container = document.createElement('div');
  container.style.width = `${width}px`;
  document.body.append(container);
  grid = mountAvailabilityGrid(container, input);
  return container;
}

/** The date headers, without the empty corner above the time gutter. */
const dateHeaders = () => page.getByRole('columnheader').elements().slice(1);

/** The centre of an element, in client coordinates. */
function centreOf(element: Element) {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** The dates whose header can be seen: nothing covers or clips its centre. */
const shownDates = () =>
  dateHeaders().flatMap((header, date) => {
    const { x, y } = centreOf(header);
    return header.contains(document.elementFromPoint(x, y)) ? [date] : [];
  });

/** Every date index from `first` to `last`, both included. */
const run = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, n) => first + n);

const previousArrow = () => page.getByRole('button', { name: 'Previous dates' });
const nextArrow = () => page.getByRole('button', { name: 'Next dates' });

test.each([
  { width: 300, columns: 51.2, shown: run(0, 4) },
  { width: 659, columns: 96, shown: run(0, 4) },
  { width: 660, columns: 44, shown: run(0, 13) },
  { width: 1192, columns: 82, shown: run(0, 13) },
  { width: 1500, columns: 96, shown: run(0, 13) },
])(
  '14 dates in a $width px container show $shown.length at a time, $columns px wide',
  async ({ width, columns, shown }) => {
    await page.viewport(1600, 900);
    const box = mount(heatmap(14), width);

    expect(shownDates()).toEqual(shown);
    const paged = shown.length < 14;
    expect(previousArrow().elements()).toHaveLength(paged ? 1 : 0);
    expect(nextArrow().elements()).toHaveLength(paged ? 1 : 0);

    // Each shown date's column is the same width, with its slots under its header, and
    // the grid sits at the left.
    const firstRow = page.getByRole('row').elements()[1];
    const slots = Array.from(firstRow?.querySelectorAll('[role="gridcell"]') ?? []);
    for (const date of shown) {
      const header = dateHeaders()[date]?.getBoundingClientRect();
      const slot = slots[date]?.getBoundingClientRect();
      expect(header?.width).toBeCloseTo(columns, 1);
      expect(slot?.left).toBeCloseTo(header?.left ?? Number.NaN, 1);
      expect(slot?.width).toBeCloseTo(columns, 1);
    }
    const gutter = page.getByRole('rowheader').elements()[0]?.getBoundingClientRect();
    expect(gutter?.left).toBeCloseTo(box.getBoundingClientRect().left, 1);
  },
);

/** The polite live region that names the dates on screen. */
const liveRegion = () => container?.querySelector<HTMLElement>('[aria-live="polite"]');

/** The range label as it reads on screen: the dates on screen, then "N of M". */
const rangeLabel = () => {
  const region = liveRegion();
  // biome-ignore lint/performance/useDomNodeTextContent: the text as rendered, a line per part
  const text = region?.innerText ?? '';
  return text.split('\n').map((line) => line.trim());
};

/** A date range as en-US writes it, whatever spaces the engine puts around the dash. */
const range = (from: string, to: string) => new RegExp(`^${from}\\s*–\\s*${to}$`);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('14 dates page as 5, 5 and 4 with the arrows, dimmed on the first and last page, and the range label follows', async () => {
  mount(heatmap(14), 300);

  expect(rangeLabel()?.[0]).toMatch(range('Tue, Dec 1', 'Sat, Dec 5'));
  expect(rangeLabel()?.[1]).toBe('1 of 3');
  await expect.element(previousArrow()).toHaveAttribute('aria-disabled', 'true');
  await expect.element(nextArrow()).not.toHaveAttribute('aria-disabled');

  await nextArrow().click();
  await expect.poll(shownDates).toEqual(run(5, 9));
  expect(rangeLabel()?.[0]).toMatch(range('Sun, Dec 6', 'Thu, Dec 10'));
  expect(rangeLabel()?.[1]).toBe('2 of 3');
  await expect.element(previousArrow()).not.toHaveAttribute('aria-disabled');

  await nextArrow().click();
  await expect.poll(shownDates).toEqual(run(10, 13));
  expect(rangeLabel()?.[0]).toMatch(range('Fri, Dec 11', 'Mon, Dec 14'));
  expect(rangeLabel()?.[1]).toBe('3 of 3');
  await expect.element(nextArrow()).toHaveAttribute('aria-disabled', 'true');

  // A dimmed arrow does nothing.
  await nextArrow().click({ force: true });
  await wait(250);
  expect(shownDates()).toEqual(run(10, 13));
  expect(rangeLabel()?.[1]).toBe('3 of 3');

  await previousArrow().click();
  await expect.poll(shownDates).toEqual(run(5, 9));
  await previousArrow().click();
  await expect.poll(shownDates).toEqual(run(0, 4));
  expect(rangeLabel()?.[1]).toBe('1 of 3');
});

test('an arrow pressed from the keyboard keeps focus when it dims on the last page', async () => {
  mount(heatmap(14), 300);

  (nextArrow().element() as HTMLElement).focus();
  await userEvent.keyboard('{Enter}{Enter}');
  await expect.poll(shownDates).toEqual(run(10, 13));
  expect(document.activeElement).toBe(nextArrow().element());
  await userEvent.keyboard('{Enter}');
  expect(rangeLabel()?.[1]).toBe('3 of 3');
  // (WebKit on macOS leaves buttons out of the tab order, so no Shift+Tab here.)
  (previousArrow().element() as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(shownDates).toEqual(run(5, 9));
});

/** The entry grid: the same dates and slots, with nothing selected yet. */
function entry(dateCount = 14, onSelectionChange = () => {}): EntryGridInput {
  return { ...heatmap(dateCount), mode: 'entry', selection: new Set(), onSelectionChange };
}

/** Waits until no slide is running on the page. */
const settled = () => expect.poll(() => document.getAnimations().length).toBe(0);

/**
 * A finger pressing at `start`, as scripted pointer events: no test runner drives real
 * touch in every engine. Its events go to what it pressed, as touch's implicit capture
 * does. Ids from 101 up, which no real pointer has here.
 */
function finger(start: { x: number; y: number }, pointerId = 101) {
  const target = document.elementFromPoint(start.x, start.y) ?? document.body;
  let at = { dx: 0, dy: 0 };
  const fire = (type: string) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        pointerId,
        isPrimary: true,
        pointerType: 'touch',
        bubbles: true,
        cancelable: true,
        clientX: start.x + at.dx,
        clientY: start.y + at.dy,
        button: 0,
        buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
      }),
    );
  fire('pointerdown');
  return {
    /** Moves to `dx`, `dy` from the start, at once. */
    move(dx: number, dy = 0) {
      at = { dx, dy };
      fire('pointermove');
    },
    /** Moves sideways to `dx` from the start, 10 px every 30 ms: a slow swipe. */
    async slide(dx: number) {
      const step = Math.sign(dx - at.dx) * 10;
      while (Math.abs(dx - at.dx) > 10) {
        at = { ...at, dx: at.dx + step };
        fire('pointermove');
        await wait(30);
      }
      at = { ...at, dx };
      fire('pointermove');
    },
    /** Lifts the finger, after holding it still long enough that it isn't a flick. */
    async liftSlowly() {
      await wait(150);
      fire('pointerup');
    },
    lift() {
      fire('pointerup');
    },
  };
}

/** Where an element's left edge is now. */
const leftOf = (element: Element | undefined) =>
  element?.getBoundingClientRect().left ?? Number.NaN;

test('a swipe on the date header moves the header and the slot columns with the finger, while the time gutter stays put', async () => {
  mount(entry(14), 300);
  const header = dateHeaders()[0];
  const slot = page.getByRole('gridcell', { name: slotName(0, 3) }).element();
  const time = page.getByRole('rowheader').elements()[3];
  const before = { header: leftOf(header), slot: leftOf(slot), time: leftOf(time) };

  // A press that hasn't moved far enough yet moves nothing.
  const swipe = finger(centreOf(dateHeaders()[2] as Element));
  swipe.move(-6);
  expect(leftOf(header)).toBeCloseTo(before.header, 1);
  await swipe.slide(-40);
  expect(leftOf(header)).toBeCloseTo(before.header - 40, 0);
  expect(leftOf(slot)).toBeCloseTo(before.slot - 40, 0);
  expect(leftOf(time)).toBeCloseTo(before.time, 1);

  // A short, slow swipe springs back.
  await swipe.liftSlowly();
  await settled();
  expect(shownDates()).toEqual(run(0, 4));
  expect(leftOf(header)).toBeCloseTo(before.header, 1);
  expect(leftOf(slot)).toBeCloseTo(before.slot, 1);
  expect(rangeLabel()?.[1]).toBe('1 of 3');
});

test('a swipe past 30% of a page turns it, and so does a quick flick', async () => {
  // A page is 256 px wide: 30% of it is 76.8 px.
  mount(entry(14), 300);
  const headerAt = (date: number) => centreOf(dateHeaders()[date] as Element);

  const long = finger(headerAt(3));
  await long.slide(-90);
  await long.liftSlowly();
  await expect.poll(rangeLabel).toEqual([expect.anything(), '2 of 3']);
  await settled();
  expect(shownDates()).toEqual(run(5, 9));

  // Short, but quick: every move at once.
  const flick = finger(headerAt(7));
  flick.move(-10);
  flick.move(-25);
  flick.move(-40);
  flick.lift();
  expect(rangeLabel()?.[1]).toBe('3 of 3');
  await settled();
  expect(shownDates()).toEqual(run(10, 13));

  // And back the other way.
  const back = finger(headerAt(11));
  await back.slide(90);
  await back.liftSlowly();
  await settled();
  expect(shownDates()).toEqual(run(5, 9));
  const quickBack = finger(headerAt(7));
  quickBack.move(15);
  quickBack.move(40);
  quickBack.lift();
  await settled();
  expect(shownDates()).toEqual(run(0, 4));
});

test('the first and last pages resist being pulled further, then spring back', async () => {
  mount(entry(14), 300);
  const first = dateHeaders()[0];
  const before = leftOf(first);

  const pull = finger(centreOf(first as Element));
  await pull.slide(100);
  // The strip follows only 30% of the way.
  expect(leftOf(first)).toBeCloseTo(before + 30, 0);
  pull.lift();
  await settled();
  expect(shownDates()).toEqual(run(0, 4));
  expect(leftOf(first)).toBeCloseTo(before, 1);

  await nextArrow().click();
  await nextArrow().click();
  await settled();
  const last = dateHeaders()[13];
  const settledLast = leftOf(last);
  const push = finger(centreOf(last as Element));
  await push.slide(-100);
  expect(leftOf(last)).toBeCloseTo(settledLast - 30, 0);
  push.lift();
  await settled();
  expect(shownDates()).toEqual(run(10, 13));
});

test('a press on the header that moves more up or down than sideways is left to the page, and pages nothing', async () => {
  mount(entry(14), 300);
  const header = dateHeaders()[2];
  const before = leftOf(header);

  const pan = finger(centreOf(header as Element));
  pan.move(-3, 12);
  pan.move(-120, 30);
  expect(leftOf(header)).toBeCloseTo(before, 1);
  pan.lift();
  await wait(250);
  expect(shownDates()).toEqual(run(0, 4));
});

const slotCell = (date: number, slot: number) =>
  page.getByRole('gridcell', { name: slotName(date, slot), exact: true });

/** The slots shown as selected, by name, in date then slot order. */
const shownSelection = () => {
  const place = (name: string) => name.match(/\d+/g)?.map(Number) ?? [];
  return page
    .getByRole('gridcell', { selected: true })
    .elements()
    .map((cell) => cell.getAttribute('aria-label') ?? '')
    .sort((a, b) => {
      const [dateA = 0, slotA = 0] = place(a);
      const [dateB = 0, slotB = 0] = place(b);
      return dateA - dateB || slotA - slotB;
    });
};

/** The names of every slot from date `first` to `last` and slot `top` to `bottom`. */
const rectangle = (first: number, last: number, top: number, bottom: number) =>
  run(first, last).flatMap((date) => run(top, bottom).map((slot) => slotName(date, slot)));

test('on the entry grid, a sideways swipe on the slots paints and never pages', async () => {
  mount(entry(14), 300);

  const swipe = finger(centreOf(slotCell(3, 1).element()));
  swipe.move(-30);
  swipe.move(-80);
  swipe.move(-150);
  await expect.poll(shownSelection).toEqual(rectangle(0, 3, 1, 1));
  swipe.lift();
  await wait(250);
  expect(shownDates()).toEqual(run(0, 4));
  expect(shownSelection()).toEqual(rectangle(0, 3, 1, 1));
});

test('on the entry grid, a drag stays on its page, however far it goes', async () => {
  mount(entry(14), 300);
  await nextArrow().click();
  await settled();

  const start = centreOf(slotCell(6, 0).element());
  const drag = finger(start);
  const twoDown = centreOf(slotCell(6, 2).element()).y - start.y;
  drag.move(400, twoDown);
  await expect.poll(shownSelection).toEqual(rectangle(6, 9, 0, 2));
  drag.move(-400, twoDown);
  await expect.poll(shownSelection).toEqual(rectangle(5, 6, 0, 2));
  drag.lift();
  await wait(250);
  expect(shownDates()).toEqual(run(5, 9));
});

test('on the entry grid, a press while the dates slide paints the slot that settles under it', async () => {
  mount(entry(14), 300);
  const where = centreOf(slotCell(2, 1).element());

  (nextArrow().element() as HTMLElement).click();
  const tap = finger(where);
  tap.lift();
  expect(shownSelection()).toEqual([slotName(7, 1)]);
  await settled();
  expect(document.elementFromPoint(where.x, where.y)).toBe(slotCell(7, 1).element());
});

/** The texts of the tooltips on screen. */
const shownTooltips = () =>
  page
    .getByText(/^Tooltip \d+-\d$/)
    .elements()
    .filter((element) => element.checkVisibility())
    .map((element) => element.textContent);

test('on a read-only grid, a sideways swipe on the slots pages, and a press that stays put shows its tooltip', async () => {
  mount(heatmap(14), 300);

  const swipe = finger(centreOf(slotCell(2, 1).element()));
  await swipe.slide(-90);
  await swipe.liftSlowly();
  await settled();
  expect(shownDates()).toEqual(run(5, 9));
  expect(shownTooltips()).toEqual([]);

  const tap = finger(centreOf(slotCell(7, 2).element()));
  tap.move(3, 2);
  tap.lift();
  expect(shownTooltips()).toEqual(['Tooltip 7-2']);

  // Its slot slides away with the page, and so does the tooltip.
  const flick = finger(centreOf(slotCell(7, 2).element()));
  flick.move(20);
  flick.move(50);
  flick.lift();
  expect(shownTooltips()).toEqual([]);
  await settled();
  expect(shownDates()).toEqual(run(0, 4));
  expect(shownTooltips()).toEqual([]);

  // A press that moves more up or down than sideways is the page's: nothing pages.
  const pan = finger(centreOf(slotCell(3, 1).element()));
  pan.move(-2, 10);
  pan.move(-100, 40);
  pan.lift();
  await wait(250);
  expect(shownDates()).toEqual(run(0, 4));
  expect(shownTooltips()).toEqual([]);
});

/**
 * Mounts the grid after a text field, and focuses the grid's tab stop from it with Tab,
 * past the arrows (which WebKit on macOS leaves out of the tab order).
 */
async function mountAndTabIn(input: AvailabilityGridInput, width: number) {
  const box = mount(input, width);
  const before = document.createElement('input');
  before.setAttribute('aria-label', 'Before');
  box.prepend(before);
  before.focus();
  do await userEvent.tab();
  while (document.activeElement?.tagName === 'BUTTON');
}

/** Checks that focus is on a slot, and that the slot shows. */
async function expectFocusOn(date: number, slot: number) {
  expect(document.activeElement).toHaveAccessibleName(slotName(date, slot));
  await settled();
  const { x, y } = centreOf(document.activeElement as Element);
  expect(document.elementFromPoint(x, y)).toBe(document.activeElement);
}

test('focus pages with the arrow keys, landing on the next page as it slides in, and stops at the first and last date', async () => {
  await mountAndTabIn(heatmap(14), 300);
  await expectFocusOn(0, 0);

  await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
  await expectFocusOn(4, 0);
  expect(shownDates()).toEqual(run(0, 4));

  // Past the page's last date: focus is on the next page's first date at once, and the
  // page slides in with it.
  await userEvent.keyboard('{ArrowRight}');
  expect(document.activeElement).toHaveAccessibleName(slotName(5, 0));
  expect(rangeLabel()?.[1]).toBe('2 of 3');
  await expectFocusOn(5, 0);
  expect(shownDates()).toEqual(run(5, 9));
  // The focused slot's tooltip shows once its page is at rest.
  await expect.poll(shownTooltips).toEqual(['Tooltip 5-0']);

  await userEvent.keyboard('{ArrowLeft}');
  await expectFocusOn(4, 0);
  expect(shownDates()).toEqual(run(0, 4));
  await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}');
  await expectFocusOn(0, 0);
  expect(rangeLabel()?.[1]).toBe('1 of 3');

  // Up and down stay on the page.
  await userEvent.keyboard('{ArrowDown}{ArrowDown}');
  await expectFocusOn(0, 2);
  expect(shownDates()).toEqual(run(0, 4));
});

test('Home and End, and Ctrl+Home and Ctrl+End, page as needed', async () => {
  await mountAndTabIn(heatmap(14), 300);
  await userEvent.keyboard('{ArrowDown}');

  await userEvent.keyboard('{End}');
  await expectFocusOn(13, 1);
  expect(shownDates()).toEqual(run(10, 13));
  // The last date is as far as focus goes.
  await userEvent.keyboard('{ArrowRight}');
  await expectFocusOn(13, 1);

  await userEvent.keyboard('{Home}');
  await expectFocusOn(0, 1);
  expect(shownDates()).toEqual(run(0, 4));

  await userEvent.keyboard('{Control>}{End}{/Control}');
  await expectFocusOn(13, 3);
  expect(shownDates()).toEqual(run(10, 13));
  await userEvent.keyboard('{Control>}{Home}{/Control}');
  await expectFocusOn(0, 0);
  expect(shownDates()).toEqual(run(0, 4));
  // The first date is as far as focus goes the other way.
  await userEvent.keyboard('{ArrowLeft}');
  await expectFocusOn(0, 0);
});

test('on the entry grid, Shift+Arrow at a page edge moves nothing, so a keyboard rectangle stays on its page', async () => {
  await mountAndTabIn(entry(14), 300);
  await userEvent.keyboard('{ArrowRight}{ArrowRight}');

  await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowDown}{/Shift}');
  await expectFocusOn(4, 1);
  expect(shownDates()).toEqual(run(0, 4));
  expect(shownSelection()).toEqual(rectangle(2, 4, 0, 1));

  // Without Shift, focus pages on.
  await userEvent.keyboard('{ArrowRight}');
  await expectFocusOn(5, 1);
  // Date 5 is this page's first: Shift+Arrow Left stays on it.
  await userEvent.keyboard('{Shift>}{ArrowLeft}{ArrowRight}{/Shift}');
  await expectFocusOn(6, 1);
  expect(shownDates()).toEqual(run(5, 9));
  expect(shownSelection()).toEqual([...rectangle(2, 4, 0, 1), ...rectangle(5, 6, 1, 1)]);
});

test("the caller can page to a date, and a date that's on screen, or not in the event, pages nothing", async () => {
  mount(heatmap(14), 300);

  grid?.showDate('2026-12-12');
  expect(rangeLabel()?.[1]).toBe('3 of 3');
  await settled();
  expect(shownDates()).toEqual(run(10, 13));

  grid?.showDate('2026-12-14');
  grid?.showDate('2027-01-05');
  expect(rangeLabel()?.[1]).toBe('3 of 3');

  grid?.showDate('2026-12-06');
  await settled();
  expect(shownDates()).toEqual(run(5, 9));
});

test('a page turn takes the tab stop with it, so Tab enters the grid on the dates on screen', async () => {
  const box = mount(heatmap(14), 300);
  const before = document.createElement('input');
  before.setAttribute('aria-label', 'Before');
  box.prepend(before);

  await nextArrow().click();
  await nextArrow().click();
  await settled();
  before.focus();
  do await userEvent.tab();
  while (document.activeElement?.tagName === 'BUTTON');
  await expectFocusOn(10, 0);
  expect(shownDates()).toEqual(run(10, 13));

  // Going back, it lands on the page's last date.
  await previousArrow().click();
  before.focus();
  do await userEvent.tab();
  while (document.activeElement?.tagName === 'BUTTON');
  await expectFocusOn(9, 0);
});

test("the fit rule is checked again when the container's width changes, keeping focus, your selection and the tab stop's page", async () => {
  await page.viewport(1000, 900);
  await mountAndTabIn(entry(14), 300);
  await userEvent.keyboard(
    '{End}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft} ',
  );
  await expectFocusOn(7, 0);
  expect(shownSelection()).toEqual([slotName(7, 0)]);
  const focused = document.activeElement;

  (container as HTMLElement).style.width = '700px';
  await expect.poll(shownDates).toEqual(run(0, 13));
  expect(nextArrow().elements()).toHaveLength(0);
  expect(document.activeElement).toBe(focused);
  expect(shownSelection()).toEqual([slotName(7, 0)]);

  (container as HTMLElement).style.width = '320px';
  await expect.poll(shownDates).toEqual(run(5, 9));
  expect(rangeLabel()?.[1]).toBe('2 of 3');
  expect(document.activeElement).toBe(focused);
  expect(shownSelection()).toEqual([slotName(7, 0)]);
});

test('re-fitting the dates to a new width leaves no size change undelivered (no ResizeObserver loop)', async () => {
  const loops: string[] = [];
  const onError = (event: ErrorEvent) => {
    if (event.message.includes('ResizeObserver loop')) loops.push(event.message);
  };
  window.addEventListener('error', onError);
  try {
    await page.viewport(1000, 900);
    const box = mount(entry(14), 300);

    // Each width changes how many dates fit, and with it the pager and the grid's height.
    for (const width of ['700px', '320px', '700px', '300px']) {
      box.style.width = width;
      const all = width === '700px';
      await expect.poll(() => shownDates().length).toBe(all ? 14 : 5);
      await expect.poll(() => nextArrow().elements().length).toBe(all ? 0 : 1);
    }
    // Any loop is reported once the frame's notifications are through.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    expect(loops).toEqual([]);
  } finally {
    window.removeEventListener('error', onError);
  }
});

test('on the entry grid, the pager is part of the header block: it lets the page pan vertically', () => {
  mount(entry(14), 300);
  const panY = CSS.supports('touch-action', 'pan-y pinch-zoom') ? 'pan-y pinch-zoom' : 'pan-y';
  // touch-action isn't inherited: what applies is the intersection up the ancestor chain.
  const chain = (element: Element | null): Element[] =>
    element ? [element, ...chain(element.parentElement)] : [];
  const setOn = (element: Element) =>
    chain(element)
      .map((each) => getComputedStyle(each).touchAction)
      .filter((action) => action !== 'auto' && action !== 'manipulation');

  const range = liveRegion() as HTMLElement;
  for (const element of [previousArrow().element(), nextArrow().element(), range]) {
    expect(setOn(element)).toEqual([panY]);
  }
  for (const header of dateHeaders()) expect(setOn(header)).toEqual([panY]);
});

describe('reduced motion', () => {
  afterEach(async () => {
    await commands.emulateReducedMotion(false);
  });

  test('a page turn slides, and under reduced motion it is instant', async () => {
    mount(heatmap(14), 300);

    // A slide runs: at first, the dates on screen are where they were.
    (nextArrow().element() as HTMLElement).click();
    expect(document.getAnimations()).not.toHaveLength(0);
    expect(shownDates()).toEqual(run(0, 4));
    await settled();
    expect(shownDates()).toEqual(run(5, 9));

    await commands.emulateReducedMotion(true);
    expect(matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true);
    (nextArrow().element() as HTMLElement).click();
    expect(document.getAnimations()).toHaveLength(0);
    expect(shownDates()).toEqual(run(10, 13));

    // A released swipe, and focus paging with the keys, too.
    const swipe = finger(centreOf(dateHeaders()[11] as Element));
    swipe.move(20);
    swipe.move(60);
    swipe.lift();
    expect(document.getAnimations()).toHaveLength(0);
    expect(shownDates()).toEqual(run(5, 9));
    slotCell(5, 0).element().focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.getAnimations()).toHaveLength(0);
    expect(shownDates()).toEqual(run(0, 4));
  });
});
