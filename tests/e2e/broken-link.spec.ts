import { expect, type Page, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

const { payload } = v1Fixtures.partlyAnswered;

const damaged = 'This link is damaged or incomplete. Ask the person who sent it to send it again.';
const newerVersion = 'This link was made with a newer version of CabbageMeet. Reload the page.';

/** Each character of a payload holds six bits, and the first one is the format version. */
const alterAt = (at: number) => {
  const other = payload[at] === 'A' ? 'B' : 'A';
  return payload.slice(0, at) + other + payload.slice(at + 1);
};

async function expectNoEventData(page: Page) {
  await expect(page.getByText('Team lunch')).toHaveCount(0);
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('grid')).toHaveCount(0);
}

test('a truncated link says it is damaged, and shows no event data', async ({ page }) => {
  await page.goto(`./#${payload.slice(0, -6)}`);

  await expect(page.getByRole('main')).toHaveText(damaged);
  await expect(page.getByRole('main')).toHaveCSS('max-width', '760px'); // --layout-max-width
  await expectNoEventData(page);
});

test('an altered link says it is damaged, and shows no event data', async ({ page }) => {
  await page.goto(`./#${alterAt(Math.floor(payload.length / 2))}`);

  await expect(page.getByRole('main')).toHaveText(damaged);
  await expectNoEventData(page);
});

test('a link from a newer version says to reload, and shows no event data', async ({ page }) => {
  // Format version 2: the version is the first character's six bits ('B' is 1, 'C' is 2).
  await page.goto(`./#C${payload.slice(1)}`);

  await expect(page.getByRole('main')).toHaveText(newerVersion);
  await expectNoEventData(page);
});
