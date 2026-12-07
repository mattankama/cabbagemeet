import { expect, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// Dates and times follow the device locale, so the tests fix it.
test.use({ locale: 'en-US' });

const { partlyAnswered } = v1Fixtures;

test("a link that isn't complete opens the event page: the title, the pending names and the heatmap", async ({
  page,
}) => {
  await page.goto(`./#${partlyAnswered.payload}`);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Team lunch');
  const names = page.getByRole('list', { name: 'Pick your name' }).getByRole('button');
  await expect(names).toHaveText(['Chloé', 'Dev']);
  await expect(page.getByText('2 of 4 have responded', { exact: true })).toBeVisible();
  await expect(page.getByRole('grid', { name: 'Responses so far' })).toBeVisible();
  await expect(page.getByRole('main')).toHaveCSS('max-width', '760px'); // --layout-max-width
});

/**
 * A name as the app writes it inside a sentence: wrapped in Unicode isolates, so a
 * right-to-left name keeps its own direction without reordering the words around it.
 */
const isolated = (name: string) => `\u2068${name}\u2069`;

test("tapping a heatmap slot shows how many are free and who can't make it", async ({ page }) => {
  await page.goto(`./#${partlyAnswered.payload}`);
  const firstSlot = page.getByRole('gridcell', {
    name: /^Monday, February 1, 11:00 AM to 11:30 AM,/,
  });

  await firstSlot.tap();

  await expect(
    page.getByText(`1 of 2 free · can't: ${isolated('Ben')}`, { exact: true }),
  ).toBeVisible();
});

test('hovering a slot, or focusing it with the keyboard, shows the same text', async ({ page }) => {
  await page.goto(`./#${partlyAnswered.payload}`);

  await page.getByRole('gridcell', { name: /^Tuesday, February 2, 11:00 AM to 11:30 AM,/ }).hover();
  await expect(
    page.getByText(`0 of 2 free · can't: ${isolated('Ana')}, ${isolated('Ben')}`, { exact: true }),
  ).toBeVisible();

  // Move the mouse off the grid, then Tab from the last name into the grid's one tab stop.
  await page.mouse.move(0, 0);
  await page.getByRole('button', { name: 'Dev' }).focus();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('gridcell', { name: /^Monday, February 1, 11:00 AM to 11:30 AM,/ }),
  ).toBeFocused();
  await expect(
    page.getByText(`1 of 2 free · can't: ${isolated('Ben')}`, { exact: true }),
  ).toBeVisible();
});

test("each slot's accessible name gives its date, time, count and who can't make it", async ({
  page,
}) => {
  await page.goto(`./#${partlyAnswered.payload}`);

  const slots = page.getByRole('grid', { name: 'Responses so far' }).getByRole('gridcell');
  await expect(slots).toHaveCount(12);
  await expect(slots.nth(0)).toHaveAccessibleName(
    `Monday, February 1, 11:00 AM to 11:30 AM, 1 of 2 free · can't: ${isolated('Ben')}`,
  );
  // Everyone who has responded is free at 12:00 on the first date.
  await expect(
    page.getByRole('gridcell', {
      name: 'Monday, February 1, 12:00 PM to 12:30 PM, 2 of 2 free',
      exact: true,
    }),
  ).toBeVisible();
  // The last slot ends when the time window does.
  await expect(slots.nth(11)).toHaveAccessibleName(
    'Tuesday, February 2, 1:30 PM to 2:00 PM, 2 of 2 free',
  );
});

test('the title and the names each take their own text direction', async ({ page }) => {
  await page.goto(`./#${v1Fixtures.namesInManyScripts.payload}`);

  const title = page.getByRole('heading', { level: 1, name: 'ערב משחקים 🎲' });
  await expect(title).toHaveAttribute('dir', 'auto');
  await expect(title).toHaveCSS('direction', 'rtl');

  const names = page.getByRole('list', { name: 'Pick your name' }).getByRole('button');
  await expect(names).toHaveText([
    '王小明',
    'प्रिया',
    '👩🏽\u200D💻',
    '🇯🇵 Kenji',
    'Bartholomew Montgomery-Whitfield',
  ]);
  for (const name of await names.all()) await expect(name).toHaveAttribute('dir', 'auto');

  // Names in a sentence are isolated, so a right-to-left name can't reorder it.
  await expect(page.getByRole('gridcell').nth(0)).toHaveAccessibleName(
    `Wednesday, February 10, 7:00 PM to 7:30 PM, 1 of 3 free · can't: ${isolated('محمد')}, ${isolated('Zoe\u0308')}`,
  );
  await expect(page.getByRole('gridcell').nth(1)).toHaveAccessibleName(
    `Thursday, February 11, 7:00 PM to 7:30 PM, 2 of 3 free · can't: ${isolated('נועה')}`,
  );
});

test('with no responses yet, the caption counts none and each slot says so', async ({ page }) => {
  await page.goto(`./#${v1Fixtures.notAnsweredYet.payload}`);

  await expect(page.getByText('0 of 3 have responded', { exact: true })).toBeVisible();
  await expect(page.getByRole('gridcell').first()).toHaveAccessibleName(
    'Friday, January 8, 6:00 PM to 6:30 PM, No one has responded yet',
  );
});

test('a complete link opens Results, not the event page', async ({ page }) => {
  await page.goto(`./#${v1Fixtures.complete.payload}`);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Book club');
  await expect(page.getByRole('list', { name: 'Pick your name' })).toHaveCount(0);
});

test.describe('on a device far from the host', () => {
  test.use({ timezoneId: 'Pacific/Kiritimati' }); // UTC+14, the host is in London

  test("slots show the host's clock times, never converted", async ({ page }) => {
    await page.goto(`./#${partlyAnswered.payload}`);

    await expect(page.getByRole('gridcell').first()).toHaveAccessibleName(
      /^Monday, February 1, 11:00 AM to 11:30 AM,/,
    );
  });
});

test.describe('in a locale with day-first dates and a 24-hour clock', () => {
  test.use({ locale: 'en-GB' });

  test('slot names follow the device locale', async ({ page }) => {
    await page.goto(`./#${partlyAnswered.payload}`);

    await expect(page.getByRole('gridcell').first()).toHaveAccessibleName(
      `Monday 1 February, 11:00 to 11:30, 1 of 2 free · can't: ${isolated('Ben')}`,
    );
  });
});
