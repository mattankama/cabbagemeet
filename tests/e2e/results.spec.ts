import { expect, type Locator, type Page, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// Dates and times follow the device locale, so the tests fix it.
test.use({ locale: 'en-US' });

const { complete, nobodyFreeAnywhere } = v1Fixtures;

/**
 * A name as the app writes it inside a sentence: wrapped in Unicode isolates, so a
 * right-to-left name keeps its own direction without reordering the words around it.
 */
const isolated = (name: string) => `\u2068${name}\u2069`;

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

/**
 * What the heatmap brings out: the slots outlined (2 px, in --color-range-outline), by
 * accessible name, and how many slots are dimmed (--slot-dim-opacity).
 */
function highlight(page: Page) {
  return page.getByRole('gridcell').evaluateAll((cells) => ({
    outlined: cells
      .filter((cell) => {
        const outline = getComputedStyle(cell, '::after');
        return (
          outline.borderLeftStyle === 'solid' &&
          outline.borderLeftWidth === '2px' &&
          outline.borderLeftColor === 'rgb(245, 245, 247)'
        );
      })
      .map((cell) => cell.getAttribute('aria-label')),
    dimmed: cells.filter((cell) => getComputedStyle(cell).opacity === '0.4').length,
  }));
}

const NOTHING = { outlined: [], dimmed: 0 };

/** The complete fixture's time ranges, best first: 3 dates of 8 slots, 24 in all. */
const BEST = {
  outlined: [
    'Thursday, January 14, 7:30 PM to 8:00 PM, 4 of 4 free',
    'Thursday, January 14, 8:00 PM to 8:30 PM, 4 of 4 free',
    'Thursday, January 14, 8:30 PM to 9:00 PM, 4 of 4 free',
  ],
  dimmed: 21,
};
const SECOND = {
  outlined: [
    'Tuesday, January 12, 8:00 PM to 8:30 PM, 4 of 4 free',
    'Tuesday, January 12, 8:30 PM to 9:00 PM, 4 of 4 free',
  ],
  dimmed: 22,
};
const THIRD = {
  outlined: [
    `Tuesday, January 12, 9:00 PM to 9:30 PM, 3 of 4 free · can't: ${isolated('Dev')}`,
    `Tuesday, January 12, 9:30 PM to 10:00 PM, 3 of 4 free · can't: ${isolated('Dev')}`,
  ],
  dimmed: 22,
};

const bestTimes = (page: Page) =>
  page.getByRole('list', { name: 'Best times' }).getByRole('button');

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

/**
 * A tap by a finger alone, with no mouse over the page, as on a phone. WebKit's emulated
 * iPhone keeps a mouse all the same: a tap leaves it where the finger was, and about
 * 100 ms after the page next scrolls WebKit moves it there again, hovering whatever has
 * scrolled under that point. A time range hovered with the mouse is highlighted ahead of
 * the one tapped, so the mouse goes to the page's top-left corner, its margin, off every
 * time range.
 */
async function tapWithoutMouse(locator: Locator) {
  await locator.tap();
  await locator.page().mouse.move(0, 0);
}

test.describe('highlighting a time range', () => {
  test('a tap outlines its slots and dims the rest until it is tapped again, and never scrolls', async ({
    page,
  }) => {
    await page.goto(`./#${complete.payload}`);
    await page.evaluate(() => window.scrollTo(0, 40));
    const third = bestTimes(page).nth(2);
    await expect(third).toHaveAttribute('aria-pressed', 'false');

    await tapWithoutMouse(third);
    await expect.poll(() => highlight(page)).toEqual(THIRD);
    await expect(third).toHaveAttribute('aria-pressed', 'true');
    expect(await scrollY(page)).toBe(40);

    // A tap anywhere else keeps it.
    await tapWithoutMouse(page.getByRole('heading', { level: 1 }));
    await tapWithoutMouse(page.getByRole('gridcell').first());
    await expect.poll(() => highlight(page)).toEqual(THIRD);

    // (Playwright scrolls to show what it taps, so measure from here.)
    await page.evaluate(() => window.scrollTo(0, 40));
    await tapWithoutMouse(third);
    await expect.poll(() => highlight(page)).toEqual(NOTHING);
    await expect(third).toHaveAttribute('aria-pressed', 'false');
    expect(await scrollY(page)).toBe(40);
  });

  test('a tap on another time range moves the highlight to it', async ({ page }) => {
    await page.goto(`./#${complete.payload}`);

    await bestTimes(page).nth(2).tap();
    await bestTimes(page).nth(0).tap();

    await expect.poll(() => highlight(page)).toEqual(BEST);
    await expect(bestTimes(page).nth(0)).toHaveAttribute('aria-pressed', 'true');
    await expect(bestTimes(page).nth(2)).toHaveAttribute('aria-pressed', 'false');
  });

  test('hovering a time range with the mouse highlights it, and moving away goes back to the one tapped', async ({
    page,
  }) => {
    await page.goto(`./#${complete.payload}`);

    await bestTimes(page).nth(0).hover();
    await expect.poll(() => highlight(page)).toEqual(BEST);
    await page.mouse.move(0, 0);
    await expect.poll(() => highlight(page)).toEqual(NOTHING);

    await bestTimes(page).nth(2).tap();
    await bestTimes(page).nth(0).hover();
    await expect.poll(() => highlight(page)).toEqual(BEST);
    await page.mouse.move(0, 0);
    await expect.poll(() => highlight(page)).toEqual(THIRD);
  });

  test('keyboard focus on a time range highlights it, and Enter keeps it', async ({
    page,
    browserName,
  }) => {
    await page.goto(`./#${complete.payload}`);
    // Focus starts on the main heading; the time ranges come next. (WebKit on macOS leaves
    // buttons out of the Tab order, so there focus moves to them directly.)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    const moveFocus = async (key: 'Tab' | 'Shift+Tab', to: number) => {
      if (browserName === 'webkit') await bestTimes(page).nth(to).focus();
      else await page.keyboard.press(key);
      await expect(bestTimes(page).nth(to)).toBeFocused();
    };

    await moveFocus('Tab', 0);
    await expect.poll(() => highlight(page)).toEqual(BEST);
    await moveFocus('Tab', 1);
    await moveFocus('Tab', 2);
    await expect.poll(() => highlight(page)).toEqual(THIRD);

    await page.keyboard.press('Enter');
    await expect(bestTimes(page).nth(2)).toHaveAttribute('aria-pressed', 'true');
    await moveFocus('Shift+Tab', 1);
    await expect.poll(() => highlight(page)).toEqual(SECOND);
    // Focus leaves the time ranges: the one pressed stays highlighted.
    await page.getByRole('heading', { level: 1 }).focus();
    await expect.poll(() => highlight(page)).toEqual(THIRD);
  });

  test('pages the heatmap to the time range’s date', async ({ page }) => {
    // 14 dates: a phone shows them five at a time. The best time range is on 25 April,
    // the twelfth date, on the third page.
    await page.goto(`./#${v1Fixtures.worstCase.payload}`);
    await expect(page.getByText('1 of 3', { exact: true })).toBeVisible();

    await bestTimes(page).nth(0).tap();

    await expect(page.getByText('3 of 3', { exact: true })).toBeVisible();
    await expect
      .poll(async () =>
        (await highlight(page)).outlined.map((name) => name?.split(', ').slice(0, 3)),
      )
      .toEqual([
        ['Sunday', 'April 25', '12:00 PM to 12:30 PM'],
        ['Sunday', 'April 25', '12:30 PM to 1:00 PM'],
        ['Sunday', 'April 25', '1:00 PM to 1:30 PM'],
      ]);
    // Its date's column has slid in: it sits within the grid, not clipped beside it.
    const april25 = page.getByRole('columnheader', { name: 'Sunday, April 25', exact: true });
    await expect
      .poll(async () => {
        const [header, grid] = [await box(april25), await box(page.getByRole('grid'))];
        return header.x >= grid.x && header.right <= grid.right + 1;
      })
      .toBe(true);
  });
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
