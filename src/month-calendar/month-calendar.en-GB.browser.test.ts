import '../styles/index.css';
import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { type MonthCalendar, mountMonthCalendar } from './month-calendar';

// The device locale is en-GB in this project (vite.config.ts): weeks start on Monday,
// and dates are written day first.

let container: HTMLElement | undefined;
let calendar: MonthCalendar | undefined;

afterEach(() => {
  calendar?.dispose();
  calendar = undefined;
  container?.remove();
  container = undefined;
});

function mount() {
  container = document.createElement('div');
  document.body.append(container);
  calendar = mountMonthCalendar(container, {
    today: '2026-12-06',
    selected: ['2026-12-16'],
    onChange: () => {},
  });
}

/** en-GB's full date, whichever CLDR version the engine has ("Wednesday 16 December 2026", with or without a comma). */
const fullDate = (weekday: string, day: number, month: string) =>
  new RegExp(`^${weekday},? ${day} ${month} 2026$`);

test('weeks start on Monday, and the month, weekdays and dates follow en-GB', async () => {
  mount();

  const grid = page.getByRole('grid', { name: 'December 2026' });
  const headers = grid.getByRole('columnheader').elements();
  expect(headers.map((header) => header.textContent)).toEqual([
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
    'Sun',
  ]);
  expect(headers[0]).toHaveAccessibleName('Monday');

  // December 2026 starts on a Tuesday: one empty cell before the 1st.
  const [, firstWeek] = grid.getByRole('row').elements();
  expect(
    Array.from(firstWeek?.querySelectorAll('[role="gridcell"]') ?? [], (cell) => cell.textContent),
  ).toEqual(['', '1', '2', '3', '4', '5', '6']);

  const sixteenth = grid.getByRole('gridcell', { selected: true }).element();
  expect(sixteenth).toHaveAccessibleName(fullDate('Wednesday', 16, 'December'));
});

test('Home and End go to Monday and Sunday', async () => {
  mount();
  page.getByRole('gridcell', { selected: true }).element().focus();

  await userEvent.keyboard('{Home}');
  expect(document.activeElement).toHaveAccessibleName(fullDate('Monday', 14, 'December'));
  await userEvent.keyboard('{End}');
  expect(document.activeElement).toHaveAccessibleName(fullDate('Sunday', 20, 'December'));
});
