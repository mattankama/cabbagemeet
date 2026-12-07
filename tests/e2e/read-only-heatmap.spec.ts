import { expect, type Locator, type Page, test } from '@playwright/test';
import type { EventValue } from '../../src/event/event';
import { encode } from '../../src/event-link/event-link';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// The read-only heatmaps on Results and the event page, on emulated phones (ADR-0010):
// when the dates don't fit at 44 px each, they page five at a time, by the arrows or by a
// sideways swipe anywhere on the grid, and a tap on a slot shows its tooltip.

// Dates and times follow the device locale, so the tests fix it.
test.use({ locale: 'en-US' });

/** A name inside a sentence, wrapped in Unicode isolates as the app writes it. */
const isolated = (name: string) => `\u2068${name}\u2069`;

/**
 * Twelve dates from Tuesday 1 June 2027, 9:00 to 11:00 (four slots a date), with Ben still
 * to respond. On Monday 7 June, the seventh date, Ana is free all morning and Chloé only at
 * 9:00.
 */
const TWELVE_DATES: EventValue = {
  title: 'Summer hikes',
  timeZone: 'Europe/London',
  dates: Array.from({ length: 12 }, (_, day) => `2027-06-${String(day + 1).padStart(2, '0')}`),
  timeWindow: { start: 9, end: 11 },
  participants: [
    { name: 'Ana', response: new Set([24, 25, 26, 27]) },
    { name: 'Ben', response: null },
    { name: 'Chloé', response: new Set([24]) },
  ],
};

/** Each screen with a read-only heatmap, opened from an event link with 12 or 14 dates. */
const SCREENS = [
  {
    screen: 'Results',
    grid: "Everyone's responses",
    payload: async () => v1Fixtures.worstCase.payload,
  },
  {
    screen: 'the event page',
    grid: 'Responses so far',
    payload: () => encode(TWELVE_DATES),
  },
];

/** "2 of 3": the page of dates on screen, from the pager. */
const pageNumber = (page: Page) => page.locator('[aria-live="polite"]').getByText(/^\d+ of \d+$/);

/**
 * A finger swiping sideways by `dx` px from the centre of `slot`, through the Chrome
 * DevTools Protocol (Chromium only).
 */
async function swipe(page: Page, slot: Locator, dx: number) {
  await slot.scrollIntoViewIfNeeded();
  const box = await slot.boundingBox();
  if (!box) throw new Error('The slot is not on screen');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    points: { x: number; y: number }[],
  ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await touch('touchStart', [{ x, y }]);
  for (let step = 1; step <= 10; step++) await touch('touchMove', [{ x: x + (dx * step) / 10, y }]);
  await touch('touchEnd', []);
}

for (const { screen, grid, payload } of SCREENS) {
  test.describe(`the read-only heatmap on ${screen}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`./#${await payload()}`);
      await expect(page.getByRole('grid', { name: grid })).toBeVisible();
      await expect(pageNumber(page)).toHaveText('1 of 3');
    });

    test('pages by the arrows', async ({ page }) => {
      await page.getByRole('button', { name: 'Next dates' }).tap();
      await expect(pageNumber(page)).toHaveText('2 of 3');
      await page.getByRole('button', { name: 'Next dates' }).tap();
      await expect(pageNumber(page)).toHaveText('3 of 3');
      await page.getByRole('button', { name: 'Previous dates' }).tap();
      await expect(pageNumber(page)).toHaveText('2 of 3');
    });

    test('pages by a sideways swipe on the slots', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'Touch drags need the Chrome DevTools Protocol');
      // The first row's slots, a date each: the third date is on the first page, the
      // sixth on the second.
      const slots = page.getByRole('row').nth(1).getByRole('gridcell');

      await swipe(page, slots.nth(2), -200);
      await expect(pageNumber(page)).toHaveText('2 of 3');
      await swipe(page, slots.nth(5), 200);
      await expect(pageNumber(page)).toHaveText('1 of 3');
    });

    test('a tap on a slot shows its tooltip', async ({ page }) => {
      const slot = page.getByRole('gridcell').first();
      // The tooltip is the slot's count, the end of its accessible name: "Friday, April 2,
      // 12:00 AM to 12:30 AM, 13 of 20 free · can't: …".
      const name = (await slot.getAttribute('aria-label')) ?? '';
      const tooltip = name.split(', ').slice(3).join(', ');

      await slot.tap();

      await expect(page.getByText(tooltip, { exact: true })).toBeVisible();
    });
  });
}

test('on the event page, a tap on a slot of a later page shows its tooltip', async ({ page }) => {
  await page.goto(`./#${await encode(TWELVE_DATES)}`);

  await page.getByRole('button', { name: 'Next dates' }).tap();
  await expect(pageNumber(page)).toHaveText('2 of 3');
  await page.getByRole('gridcell', { name: /^Monday, June 7, 9:30 AM to 10:00 AM,/ }).tap();

  await expect(
    page.getByText(`1 of 2 free · can't: ${isolated('Chloé')}`, { exact: true }),
  ).toBeVisible();
});
