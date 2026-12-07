import { expect, type Page, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// Dates and times follow the device locale, so the tests fix it.
test.use({ locale: 'en-US' });

const { someResponses } = v1Fixtures;

/** Picks a pending participant's name on the event page. */
async function pickName(page: Page, name: string) {
  await page.getByRole('list', { name: 'Pick your name' }).getByRole('button', { name }).click();
}

/** The slot at 12:00 on Monday 1 February, when Ana and Ben are both free. */
const mondayNoon = (page: Page) =>
  page.getByRole('gridcell', { name: /^Monday, February 1, 12:00 PM to 12:30 PM,/ });

const eventLinkField = (page: Page) => page.getByRole('textbox', { name: 'Event link' });

/**
 * A name as the app writes it inside a sentence: wrapped in Unicode isolates, so a
 * right-to-left name keeps its own direction without reordering the words around it.
 */
const isolated = (name: string) => `\u2068${name}\u2069`;

test('after submitting, the handoff screen lists the pending participants and shows the new event link', async ({
  page,
}) => {
  await page.goto(`./#${someResponses.payload}`);
  const oldLink = page.url();
  await pickName(page, 'Chloé');
  await mondayNoon(page).tap();

  await page.getByRole('button', { name: 'Submit' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Send it to the next person');
  await expect(
    page.getByText(
      'Send this link by direct message to one of these people, not to a group chat:',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveText(['Dev']);
  // The address bar now shows the new event link, and the field holds the same link.
  expect(page.url()).not.toBe(oldLink);
  expect(page.url()).toMatch(/\/cabbagemeet\/#[\w-]+$/);
  await expect(eventLinkField(page)).toHaveValue(page.url());
  await expect(eventLinkField(page)).not.toBeEditable();
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'handoff' });
});

/** Picks Chloé, marks Monday noon and submits: the handoff screen shows the new event link. */
async function submitAsChloe(page: Page): Promise<string> {
  await pickName(page, 'Chloé');
  await mondayNoon(page).tap();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Send it to the next person');
  return page.url();
}

/** The event page of the new event link: Chloé's response is in it, and only Dev is pending. */
async function expectEventPageWithChloesResponse(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Team lunch');
  const names = page.getByRole('list', { name: 'Pick your name' }).getByRole('button');
  await expect(names).toHaveText(['Dev']);
  await expect(page.getByText('3 of 4 have responded', { exact: true })).toBeVisible();
  await expect(mondayNoon(page)).toHaveAccessibleName(
    'Monday, February 1, 12:00 PM to 12:30 PM, 3 of 3 free',
  );
}

test('Back from the handoff screen shows the new event link, and the old one is gone from the history', async ({
  page,
}) => {
  // The tab was somewhere before the event link, so Back can step past it.
  await page.goto('./');
  await page.goto(`./#${someResponses.payload}`);
  const historyLength = () => page.evaluate(() => history.length);
  const before = await historyLength();
  const newLink = await submitAsChloe(page);
  // The event page's entry now holds the new event link, and the handoff screen follows it.
  expect(await historyLength()).toBe(before + 1);

  await page.goBack();

  expect(page.url()).toBe(newLink);
  await expectEventPageWithChloesResponse(page);
  // The entry the app wrote for the new event link names its screen (ADR-0011).
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'event-page' });

  // Back once more leaves the event: the old event link was never there to come back to.
  await page.goBack();
  expect(new URL(page.url()).hash).toBe('');
});

test('Forward and reload on the handoff screen show it again', async ({ page }) => {
  await page.goto(`./#${someResponses.payload}`);
  const newLink = await submitAsChloe(page);
  await page.goBack();
  await expectEventPageWithChloesResponse(page);

  await page.goForward();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Send it to the next person');
  await expect(eventLinkField(page)).toHaveValue(newLink);

  await page.reload();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Send it to the next person');
  await expect(page.getByRole('listitem')).toHaveText(['Dev']);
  await expect(eventLinkField(page)).toHaveValue(newLink);
  await page.goBack();
  expect(page.url()).toBe(newLink);
  await expectEventPageWithChloesResponse(page);
});

test('a response submitted after reloading the entry screen hands off the same way', async ({
  page,
}) => {
  await page.goto(`./#${someResponses.payload}`);
  await pickName(page, 'Chloé');
  await page.reload();
  await mondayNoon(page).tap();
  await page.getByRole('button', { name: 'Submit' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Send it to the next person');
  const newLink = page.url();
  await page.goBack();
  expect(page.url()).toBe(newLink);
  await expectEventPageWithChloesResponse(page);
});

test('the new event link, opened in a fresh page, shows the event with that participant no longer pending', async ({
  page,
  context,
}) => {
  await page.goto(`./#${someResponses.payload}`);
  await submitAsChloe(page);
  const link = await eventLinkField(page).inputValue();
  // Nothing is stored on the device: the event link carries the response.
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(await context.cookies()).toEqual([]);

  const fresh = await context.newPage();
  await fresh.goto(link);

  await expectEventPageWithChloesResponse(fresh);
});

test('"Submit anyway" submits an empty response', async ({ page, context }) => {
  await page.goto(`./#${someResponses.payload}`);
  await pickName(page, 'Chloé');
  await page.getByRole('button', { name: 'Submit' }).click();

  await page.getByRole('dialog').getByRole('button', { name: 'Submit anyway' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Send it to the next person');
  await expect(page.getByRole('listitem')).toHaveText(['Dev']);
  const fresh = await context.newPage();
  await fresh.goto(await eventLinkField(page).inputValue());
  const names = fresh.getByRole('list', { name: 'Pick your name' }).getByRole('button');
  await expect(names).toHaveText(['Dev']);
  await expect(fresh.getByText('3 of 4 have responded', { exact: true })).toBeVisible();
  // Chloé counts now, as free at none of the times.
  await expect(mondayNoon(fresh)).toHaveAccessibleName(
    `Monday, February 1, 12:00 PM to 12:30 PM, 2 of 3 free · can't: ${isolated('Chloé')}`,
  );
});
