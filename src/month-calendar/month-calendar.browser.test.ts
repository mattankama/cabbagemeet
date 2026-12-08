import '../styles/index.css';
import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { IsoDate } from '../event/event';
import { type MonthCalendar, type MonthCalendarInput, mountMonthCalendar } from './month-calendar';

// The device locale is en-US in this project (vite.config.ts): weeks start on Sunday.

/** Sunday 6 December 2026. December 2026 starts on a Tuesday and ends on a Thursday. */
const TODAY = '2026-12-06';

let container: HTMLElement | undefined;
let calendar: MonthCalendar | undefined;
/** Every selection the change callback received, in order. */
let changes: (readonly IsoDate[])[] = [];

afterEach(() => {
  calendar?.dispose();
  calendar = undefined;
  container?.remove();
  container = undefined;
  changes = [];
});

function mount(input: Partial<MonthCalendarInput> = {}): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  calendar = mountMonthCalendar(container, {
    today: TODAY,
    selected: [],
    onChange: (selected) => changes.push(selected),
    ...input,
  });
  return container;
}

/** A date's cell, by its full name in en-US. */
const day = (name: string) => page.getByRole('gridcell', { name, exact: true });

test('the calendar opens on the current month as an APG date grid: a header per weekday, a row per week, a cell per date', async () => {
  mount();

  const grid = page.getByRole('grid', { name: 'December 2026' });
  await expect.element(grid).toHaveAttribute('aria-multiselectable', 'true');

  const headers = grid.getByRole('columnheader').elements();
  expect(headers.map((header) => header.textContent)).toEqual([
    'Sun',
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
  ]);
  expect(headers[0]).toHaveAccessibleName('Sunday');
  expect(headers[6]).toHaveAccessibleName('Saturday');

  // Five weeks: the first starts two days before the 1st, the last ends two days after the 31st.
  const [, ...weeks] = grid.getByRole('row').elements();
  const cells = weeks.map((week) =>
    Array.from(week.querySelectorAll('[role="gridcell"]'), (cell) => cell.textContent),
  );
  expect(cells).toEqual([
    ['', '', '1', '2', '3', '4', '5'],
    ['6', '7', '8', '9', '10', '11', '12'],
    ['13', '14', '15', '16', '17', '18', '19'],
    ['20', '21', '22', '23', '24', '25', '26'],
    ['27', '28', '29', '30', '31', '', ''],
  ]);

  // Each date is named in full, and today is marked as the current date.
  await expect.element(day('Tuesday, December 8, 2026')).toHaveTextContent('8');
  await expect.element(day('Sunday, December 6, 2026')).toHaveAttribute('aria-current', 'date');
  await expect.element(day('Monday, December 7, 2026')).not.toHaveAttribute('aria-current');
});

test('a click picks a date and a second click removes it; the change callback receives the selection in date order, and the count updates', async () => {
  mount();
  await expect.element(page.getByText('0 of 14')).toBeVisible();
  await expect
    .element(day('Thursday, December 10, 2026'))
    .toHaveAttribute('aria-selected', 'false');

  await userEvent.click(day('Thursday, December 10, 2026'));
  await expect.element(day('Thursday, December 10, 2026')).toHaveAttribute('aria-selected', 'true');
  await expect.element(page.getByText('1 of 14')).toBeVisible();

  await userEvent.click(day('Tuesday, December 8, 2026'));
  await expect.element(page.getByText('2 of 14')).toBeVisible();

  await userEvent.click(day('Thursday, December 10, 2026'));
  await expect
    .element(day('Thursday, December 10, 2026'))
    .toHaveAttribute('aria-selected', 'false');
  await expect.element(page.getByText('1 of 14')).toBeVisible();

  expect(changes).toEqual([['2026-12-10'], ['2026-12-08', '2026-12-10'], ['2026-12-08']]);
});

test('the dates already picked show as selected, and the count includes them', async () => {
  mount({ selected: ['2026-12-24', '2026-12-08'] });

  await expect.element(day('Tuesday, December 8, 2026')).toHaveAttribute('aria-selected', 'true');
  await expect.element(day('Thursday, December 24, 2026')).toHaveAttribute('aria-selected', 'true');
  await expect.element(page.getByText('2 of 14')).toBeVisible();

  await userEvent.click(day('Wednesday, December 16, 2026'));
  expect(changes).toEqual([['2026-12-08', '2026-12-16', '2026-12-24']]);
});

test('picked dates before today are left out of the selection', async () => {
  mount({ selected: ['2026-12-01', '2026-12-08'] });

  await expect.element(day('Tuesday, December 1, 2026')).toHaveAttribute('aria-selected', 'false');
  await expect.element(page.getByText('1 of 14')).toBeVisible();
  await userEvent.click(day('Thursday, December 10, 2026'));
  expect(changes).toEqual([['2026-12-08', '2026-12-10']]);
});

test('dates before today are disabled and a click leaves them unpicked; today and later dates can be picked', async () => {
  mount();

  for (const past of ['Tuesday, December 1, 2026', 'Saturday, December 5, 2026']) {
    await expect.element(day(past)).toHaveAttribute('aria-disabled', 'true');
    // Forced: Playwright won't click a disabled element, but a person can.
    await userEvent.click(day(past), { force: true });
    await expect.element(day(past)).not.toHaveAttribute('aria-selected', 'true');
  }
  expect(changes).toEqual([]);
  await expect.element(page.getByText('0 of 14')).toBeVisible();

  await expect.element(day('Sunday, December 6, 2026')).not.toHaveAttribute('aria-disabled');
  await userEvent.click(day('Sunday, December 6, 2026'));
  expect(changes).toEqual([['2026-12-06']]);
});

/** The 6th to the 18th of December 2026: 13 dates. */
const THIRTEEN = Array.from({ length: 13 }, (_, i) => `2026-12-${String(6 + i).padStart(2, '0')}`);

test('with 14 dates picked, every other date is disabled until one is removed', async () => {
  mount({ selected: THIRTEEN });
  const nineteenth = day('Saturday, December 19, 2026');
  const twentieth = day('Sunday, December 20, 2026');
  await expect.element(page.getByText('13 of 14')).toBeVisible();
  await expect.element(twentieth).not.toHaveAttribute('aria-disabled');

  await userEvent.click(nineteenth);
  await expect.element(page.getByText('14 of 14')).toBeVisible();
  await expect.element(twentieth).toHaveAttribute('aria-disabled', 'true');
  await expect.element(day('Thursday, December 31, 2026')).toHaveAttribute('aria-disabled', 'true');
  // The picked dates stay enabled, so one can be removed.
  await expect.element(nineteenth).not.toHaveAttribute('aria-disabled');
  await expect.element(day('Sunday, December 6, 2026')).not.toHaveAttribute('aria-disabled');

  await userEvent.click(twentieth, { force: true });
  await expect.element(twentieth).toHaveAttribute('aria-selected', 'false');
  expect(changes).toHaveLength(1);

  await userEvent.click(day('Sunday, December 6, 2026'));
  await expect.element(page.getByText('13 of 14')).toBeVisible();
  await expect.element(twentieth).not.toHaveAttribute('aria-disabled');
  await userEvent.click(twentieth);
  expect(changes.at(-1)).toEqual([...THIRTEEN.slice(1), '2026-12-19', '2026-12-20']);
});

test('disabled dates are drawn at the disabled opacity', () => {
  mount({ selected: [...THIRTEEN, '2026-12-19'] });

  const opacity = (name: string) => getComputedStyle(day(name).element()).opacity;
  expect(opacity('Saturday, December 5, 2026')).toBe('0.45');
  expect(opacity('Sunday, December 20, 2026')).toBe('0.45');
  expect(opacity('Saturday, December 19, 2026')).toBe('1');
});

test('a picked date is filled with the selected colour', () => {
  mount({ selected: ['2026-12-08'] });

  const picked = getComputedStyle(day('Tuesday, December 8, 2026').element());
  // --color-selected and --color-text-inverse, from docs/design-system/README.md.
  expect(picked.backgroundColor).toBe('rgb(245, 245, 247)');
  expect(picked.color).toBe('rgb(22, 22, 24)');
  const unpicked = getComputedStyle(day('Wednesday, December 9, 2026').element());
  expect(unpicked.backgroundColor).not.toBe('rgb(245, 245, 247)');
});

test('every date is 44 px tall and a seventh of the row wide, so 44 px wide only from a 360 px screen up; the month buttons are 44 × 44 px', () => {
  const box = mount();
  for (const [screenWidth, dateWidth] of [
    [320, 38.3],
    [360, 44],
    [375, 46.1],
  ] as const) {
    // The page column is the screen less 20 px of side padding (--gutter-compact) on each side.
    box.style.width = `${screenWidth - 2 * 20}px`;

    for (const cell of page.getByRole('gridcell').elements()) {
      const rect = cell.getBoundingClientRect();
      expect(rect.height).toBe(44);
      expect(rect.width).toBeCloseTo(dateWidth, 0);
    }
    for (const button of [previousMonth(), nextMonth()]) {
      const rect = button.element().getBoundingClientRect();
      expect([rect.width, rect.height]).toEqual([44, 44]);
    }
  }
});

const previousMonth = () => page.getByRole('button', { name: 'Previous month' });
const nextMonth = () => page.getByRole('button', { name: 'Next month' });
const shownMonth = () => page.getByRole('grid').element().getAttribute('aria-labelledby');
const monthName = () =>
  document.getElementById(shownMonth() ?? '')?.textContent ?? 'no month label';

test('the months go forward without limit and back no further than the current month', async () => {
  mount();
  await expect.element(previousMonth()).toHaveAttribute('aria-disabled', 'true');
  await userEvent.click(previousMonth(), { force: true });
  expect(monthName()).toBe('December 2026');

  await userEvent.click(nextMonth());
  await expect.element(page.getByRole('grid', { name: 'January 2027' })).toBeVisible();
  await expect.element(day('Friday, January 1, 2027')).toHaveTextContent('1');
  await expect.element(previousMonth()).not.toHaveAttribute('aria-disabled');

  await userEvent.click(previousMonth());
  await expect.element(page.getByRole('grid', { name: 'December 2026' })).toBeVisible();
  await expect.element(previousMonth()).toHaveAttribute('aria-disabled', 'true');

  for (let i = 0; i < 30; i++) await userEvent.click(nextMonth());
  await expect.element(page.getByRole('grid', { name: 'June 2029' })).toBeVisible();
  await expect.element(day('Friday, June 29, 2029')).not.toHaveAttribute('aria-disabled');
});

test('picked dates stay picked in other months, and the count covers every month', async () => {
  mount({ selected: ['2026-12-08'] });

  await userEvent.click(nextMonth());
  await userEvent.click(day('Tuesday, January 12, 2027'));
  await expect.element(page.getByText('2 of 14')).toBeVisible();
  expect(changes).toEqual([['2026-12-08', '2027-01-12']]);

  await userEvent.click(previousMonth());
  await expect.element(day('Tuesday, December 8, 2026')).toHaveAttribute('aria-selected', 'true');
});

/**
 * Mounts the calendar with a text field after it, so tabbing has somewhere to go and come
 * back from. (A text field, because WebKit on macOS leaves buttons out of the tab order.)
 */
function mountBeforeField(input: Partial<MonthCalendarInput> = {}) {
  const box = mount(input);
  const after = document.createElement('input');
  after.setAttribute('aria-label', 'After');
  box.append(after);
  return after;
}

/** Checks that focus is on a date, by its full name in en-US. */
function expectFocusOn(name: string) {
  expect(document.activeElement).toHaveAttribute('role', 'gridcell');
  expect(document.activeElement).toHaveAccessibleName(name);
}

/** The cells in the tab order. */
const tabStops = () =>
  page
    .getByRole('gridcell')
    .elements()
    .filter((cell) => cell.tabIndex === 0);

test('the calendar is one tab stop, on today when nothing is picked', async () => {
  const after = mountBeforeField();

  after.focus();
  await userEvent.tab({ shift: true });
  expectFocusOn('Sunday, December 6, 2026');
  expect(tabStops()).toHaveLength(1);

  await userEvent.tab();
  expect(document.activeElement).toBe(after);
});

test('the calendar opens on the month of the first picked date, with the tab stop on it', async () => {
  const after = mountBeforeField({ selected: ['2027-03-09', '2027-02-17'] });
  expect(monthName()).toBe('February 2027');

  after.focus();
  await userEvent.tab({ shift: true });
  expectFocusOn('Wednesday, February 17, 2027');
});

test('a click moves the tab stop to the date clicked', async () => {
  const after = mountBeforeField();

  await userEvent.click(day('Wednesday, December 9, 2026'));
  after.focus();
  await userEvent.tab({ shift: true });
  expectFocusOn('Wednesday, December 9, 2026');
  expect(tabStops()).toHaveLength(1);
});

/** Mounts the calendar and tabs into it, landing on today or the first picked date. */
async function focusCalendar(input: Partial<MonthCalendarInput> = {}) {
  const after = mountBeforeField(input);
  after.focus();
  await userEvent.tab({ shift: true });
  return after;
}

test('the arrow keys move by day and by week, into other months, and never before today', async () => {
  await focusCalendar();

  await userEvent.keyboard('{ArrowLeft}');
  expectFocusOn('Sunday, December 6, 2026');
  await userEvent.keyboard('{ArrowRight}');
  expectFocusOn('Monday, December 7, 2026');
  await userEvent.keyboard('{ArrowDown}');
  expectFocusOn('Monday, December 14, 2026');
  await userEvent.keyboard('{ArrowUp}');
  expectFocusOn('Monday, December 7, 2026');
  // A week before the 7th is past: focus stops at today.
  await userEvent.keyboard('{ArrowUp}');
  expectFocusOn('Sunday, December 6, 2026');

  await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
  expectFocusOn('Sunday, January 3, 2027');
  expect(monthName()).toBe('January 2027');
  await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}');
  expectFocusOn('Thursday, December 31, 2026');
  expect(monthName()).toBe('December 2026');
  await userEvent.keyboard('{ArrowRight}');
  expectFocusOn('Friday, January 1, 2027');
  await userEvent.keyboard('{ArrowUp}');
  expectFocusOn('Friday, December 25, 2026');

  // The tab stop stays where focus last was.
  expect(tabStops()).toHaveLength(1);
});

test('Home and End go to the start and end of the week, into other months, and never before today', async () => {
  await focusCalendar({ today: '2026-12-09', selected: ['2026-12-16'] });
  expectFocusOn('Wednesday, December 16, 2026');

  await userEvent.keyboard('{Home}');
  expectFocusOn('Sunday, December 13, 2026');
  await userEvent.keyboard('{End}');
  expectFocusOn('Saturday, December 19, 2026');

  // The week of the 31st ends in January.
  await userEvent.keyboard(
    '{ArrowDown}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}',
  );
  expectFocusOn('Thursday, December 31, 2026');
  await userEvent.keyboard('{End}');
  expectFocusOn('Saturday, January 2, 2027');
  expect(monthName()).toBe('January 2027');
  await userEvent.keyboard('{Home}');
  expectFocusOn('Sunday, December 27, 2026');
  expect(monthName()).toBe('December 2026');

  // Today's week started on the 6th, which is past: focus stops at today.
  await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}');
  expectFocusOn('Wednesday, December 9, 2026');
  await userEvent.keyboard('{ArrowRight}{Home}');
  expectFocusOn('Wednesday, December 9, 2026');
});

test('Page Up and Page Down change the month, Shift+Page Up and Shift+Page Down the year, and never go before today', async () => {
  await focusCalendar({ selected: ['2027-01-31'] });
  expectFocusOn('Sunday, January 31, 2027');

  // A shorter month stops at its last day.
  await userEvent.keyboard('{PageDown}');
  expectFocusOn('Sunday, February 28, 2027');
  expect(monthName()).toBe('February 2027');
  await userEvent.keyboard('{PageUp}');
  expectFocusOn('Thursday, January 28, 2027');
  await userEvent.keyboard('{Shift>}{PageDown}{/Shift}');
  expectFocusOn('Friday, January 28, 2028');
  expect(monthName()).toBe('January 2028');
  await userEvent.keyboard('{PageDown}{ArrowRight}');
  expectFocusOn('Tuesday, February 29, 2028');
  await userEvent.keyboard('{Shift>}{PageDown}{/Shift}');
  expectFocusOn('Wednesday, February 28, 2029');
  await userEvent.keyboard('{Shift>}{PageUp}{PageUp}{/Shift}');
  expectFocusOn('Sunday, February 28, 2027');

  // A month before the 28th of January is past: focus stops at today.
  await userEvent.keyboard('{PageUp}{PageUp}');
  expectFocusOn('Monday, December 28, 2026');
  await userEvent.keyboard('{PageUp}');
  expectFocusOn('Sunday, December 6, 2026');
  await userEvent.keyboard('{Shift>}{PageDown}{PageUp}{/Shift}');
  expectFocusOn('Sunday, December 6, 2026');
  expect(monthName()).toBe('December 2026');
});

test('the month buttons move the tab stop to the same day in the month they show, and never before today', async () => {
  mount({ selected: ['2026-12-20'] });
  const tabStop = () => tabStops()[0]?.getAttribute('aria-label');

  await userEvent.click(nextMonth());
  expect(tabStop()).toBe('Wednesday, January 20, 2027');
  await userEvent.click(previousMonth());
  expect(tabStop()).toBe('Sunday, December 20, 2026');

  await userEvent.click(day('Monday, December 7, 2026'));
  await userEvent.click(nextMonth());
  expect(tabStop()).toBe('Thursday, January 7, 2027');
  await userEvent.click(day('Monday, January 4, 2027'));
  await userEvent.click(previousMonth());
  expect(tabStop()).toBe('Sunday, December 6, 2026');
  expect(tabStops()).toHaveLength(1);
});

test('the previous-month button keeps focus when it gets back to the current month', async () => {
  mount();
  nextMonth().element().focus();
  await userEvent.keyboard('{Enter}');
  previousMonth().element().focus();
  await userEvent.keyboard('{Enter}');

  expect(monthName()).toBe('December 2026');
  expect(document.activeElement).toBe(previousMonth().element());
  await userEvent.keyboard('{Enter}');
  expect(monthName()).toBe('December 2026');
});

test('Space and Enter pick and remove the focused date, without scrolling the page', async () => {
  await focusCalendar();
  const prevented: boolean[] = [];
  const record = (event: KeyboardEvent) => prevented.push(event.defaultPrevented);
  document.addEventListener('keydown', record);

  await userEvent.keyboard('{ArrowRight}[Space]');
  await expect.element(day('Monday, December 7, 2026')).toHaveAttribute('aria-selected', 'true');
  await expect.element(page.getByText('1 of 14')).toBeVisible();
  await userEvent.keyboard('{ArrowRight}{Enter}');
  await userEvent.keyboard('{ArrowLeft}{Enter}');
  await expect.element(day('Monday, December 7, 2026')).toHaveAttribute('aria-selected', 'false');
  document.removeEventListener('keydown', record);

  expect(changes).toEqual([['2026-12-07'], ['2026-12-07', '2026-12-08'], ['2026-12-08']]);
  expect(prevented).toEqual([true, true, true, true, true, true]);
  expectFocusOn('Monday, December 7, 2026');
});

test('Space and Enter leave a date disabled by the maximum unpicked', async () => {
  await focusCalendar({ selected: [...THIRTEEN, '2026-12-19'] });

  await userEvent.keyboard('{ArrowDown}{ArrowDown}[Space]{Enter}');
  expectFocusOn('Sunday, December 20, 2026');
  await expect.element(day('Sunday, December 20, 2026')).toHaveAttribute('aria-selected', 'false');
  expect(changes).toEqual([]);
});

test('keys with Alt, Ctrl or Meta are left to the browser, so Ctrl+Page Down still switches tabs', async () => {
  await focusCalendar();
  const cell = document.activeElement as HTMLElement;

  for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
    for (const key of ['PageDown', 'ArrowRight', 'Home']) {
      const event = new KeyboardEvent('keydown', {
        key,
        [modifier]: true,
        bubbles: true,
        cancelable: true,
      });
      cell.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
  }
  expectFocusOn('Sunday, December 6, 2026');
});

test('the count describes the grid, and a problem shown next to the calendar describes it too until it is cleared', async () => {
  mount();
  const grid = page.getByRole('grid');
  await expect.element(grid).toHaveAccessibleDescription('0 of 14');

  calendar?.showProblem('Pick at least one date.');
  await expect.element(page.getByText('Pick at least one date.')).toBeVisible();
  await expect.element(grid).toHaveAccessibleDescription('Pick at least one date. 0 of 14');

  calendar?.showProblem(undefined);
  await expect.element(page.getByText('Pick at least one date.')).not.toBeInTheDocument();
  await expect.element(grid).toHaveAccessibleDescription('0 of 14');
});

test('dispose removes the calendar', () => {
  const box = mount();
  calendar?.dispose();
  calendar = undefined;
  expect(box.childElementCount).toBe(0);
});
