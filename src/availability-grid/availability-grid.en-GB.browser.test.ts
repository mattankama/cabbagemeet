import '../styles/index.css';
import { afterEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { type AvailabilityGrid, mountAvailabilityGrid } from './availability-grid';

// Files named *.en-GB.browser.test.ts run with the device locale set to en-GB
// (vite.config.ts), which writes dates day first and uses 24-hour time.

let container: HTMLElement | undefined;
let grid: AvailabilityGrid | undefined;

afterEach(() => {
  grid?.dispose();
  container?.remove();
});

const shown = (element: Element) =>
  // biome-ignore lint/performance/useDomNodeTextContent: the text as rendered, a line per part
  (element as HTMLElement).innerText.replace(/\s+/g, ' ').trim();

test('date headers and the time gutter follow an en-GB device: day before month, 24-hour time', () => {
  container = document.createElement('div');
  document.body.append(container);
  grid = mountAvailabilityGrid(container, {
    label: 'Availability so far',
    dates: ['2026-12-08', '2026-12-09'],
    timeWindow: { startHour: 9, endHour: 11 },
    mode: 'read-only',
    slots: Array.from({ length: 2 * 4 }, (_, index) => ({
      heat: 0,
      label: `Slot ${index}`,
      tooltip: '0 of 5 free',
    })),
  });

  const dateHeaders = page.getByRole('columnheader').elements().slice(1);
  expect(dateHeaders[0]).toHaveAccessibleName('Tuesday 8 December');
  expect(dateHeaders[1]).toHaveAccessibleName('Wednesday 9 December');
  expect(dateHeaders.map(shown)).toEqual(['Tue 8', 'Wed 9']);

  const timeHeaders = page.getByRole('rowheader').elements();
  ['09:00', '09:30', '10:00', '10:30'].forEach((time, slot) => {
    expect(timeHeaders[slot]).toHaveAccessibleName(time);
  });
  expect(timeHeaders.map(shown)).toEqual(['09:00', '', '10:00', '']);
});
