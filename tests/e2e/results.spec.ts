import { expect, type Locator, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// Dates and times follow the device locale, so the tests fix it.
test.use({ locale: 'en-US' });

const { complete, nobodyFreeAnywhere } = v1Fixtures;

/**
 * A name as the app writes it inside a sentence: wrapped in Unicode isolates, so a
 * right-to-left name keeps its own direction without reordering the words around it.
 */
const isolated = (name: string) => `⁨${name}⁩`;

test('a complete link opens Results: the title, the best time ranges and the heatmap, never the event page', async ({
  page,
}) => {
  await page.goto(`./#${complete.payload}`);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Book club');
  await expect(page.getByRole('list', { name: 'Best times' })).toBeVisible();
  await expect(page.getByRole('grid', { name: "Everyone's responses" })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Pick your name' })).toHaveCount(0);
  // The event is complete, so the heatmap has no caption.
  await expect(page.getByText(/have responded/)).toHaveCount(0);
});

test("the best time ranges come best first, each with its date, start, end, how many are free and who can't make it", async ({
  page,
}) => {
  await page.goto(`./#${complete.payload}`);

  const ranges = page.getByRole('list', { name: 'Best times' }).getByRole('button');
  // Ranked by the most free, then the longest, then the earliest (see the fixture).
  const expected = [
    ['Thursday, January 14', '7:30 PM – 9:00 PM', '4 of 4 free', ''],
    ['Tuesday, January 12', '8:00 PM – 9:00 PM', '4 of 4 free', ''],
    ['Tuesday, January 12', '9:00 PM – 10:00 PM', '3 of 4 free', 'Dev'],
    ['Wednesday, January 13', '6:00 PM – 7:00 PM', '3 of 4 free', 'Chloé'],
    ['Wednesday, January 13', '7:00 PM – 8:00 PM', '3 of 4 free', 'Ben'],
  ];
  await expect(ranges).toHaveCount(expected.length);
  for (const [index, [date, times, count, cant]] of expected.entries()) {
    const range = ranges.nth(index);
    const cantText = cant ? `can't: ${isolated(cant)}` : '';
    // On screen, a line each.
    await expect(range).toHaveText([date, times, count, cantText].filter(Boolean).join(' '), {
      useInnerText: true,
    });
    const [start, end] = (times ?? '').split(' – ');
    await expect(range).toHaveAccessibleName(
      `${date}, ${start} to ${end}, ${count}${cant ? ` · ${cantText}` : ''}`,
    );
  }
});

test('an event where nobody is free anywhere says so, above the heatmap', async ({ page }) => {
  await page.goto(`./#${nobodyFreeAnywhere.payload}`);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Picnic');
  await expect(
    page.getByText('Nobody is free at any of these times.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('list', { name: 'Best times' })).toHaveCount(0);
  await expect(page.getByRole('grid', { name: "Everyone's responses" })).toBeVisible();
});

/** Where an element sits on the page. */
async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('Not on screen');
  return { ...rect, right: rect.x + rect.width, bottom: rect.y + rect.height };
}

test.describe('layout', () => {
  for (const { width, layout } of [
    { width: 1100, layout: 'beside' },
    { width: 1099, layout: 'stacked' },
    { width: 390, layout: 'stacked' },
  ]) {
    test(`at ${width} px the list is ${layout === 'beside' ? 'beside the heatmap, in the wide layout' : 'first, with the heatmap under it'}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`./#${complete.payload}`);

      const list = await box(page.getByRole('list', { name: 'Best times' }));
      const grid = await box(page.getByRole('grid', { name: "Everyone's responses" }));
      if (layout === 'beside') {
        // --layout-max-width-wide
        await expect(page.getByRole('main')).toHaveCSS('max-width', '1180px');
        expect(list.right).toBeLessThan(grid.x);
        expect(list.y).toBeLessThan(grid.bottom);
        expect(grid.y).toBeLessThan(list.bottom);
      } else {
        // --layout-max-width
        await expect(page.getByRole('main')).toHaveCSS('max-width', '760px');
        expect(list.bottom).toBeLessThan(grid.y);
      }
    });
  }
});

test.describe('in a locale with day-first dates and a 24-hour clock', () => {
  test.use({ locale: 'en-GB' });

  test('each time range follows the device locale', async ({ page }) => {
    await page.goto(`./#${complete.payload}`);

    const best = page.getByRole('list', { name: 'Best times' }).getByRole('button').first();
    await expect(best).toHaveText('Thursday 14 January 19:30 – 21:00 4 of 4 free', {
      useInnerText: true,
    });
    await expect(best).toHaveAccessibleName('Thursday 14 January, 19:30 to 21:00, 4 of 4 free');
  });
});

test.describe('on a device far from the host', () => {
  test.use({ timezoneId: 'Pacific/Kiritimati' }); // UTC+14, the host is in London

  test("time ranges show the host's dates and clock times, never converted", async ({ page }) => {
    await page.goto(`./#${complete.payload}`);

    await expect(
      page.getByRole('list', { name: 'Best times' }).getByRole('button').first(),
    ).toHaveAccessibleName('Thursday, January 14, 7:30 PM to 9:00 PM, 4 of 4 free');
  });
});
