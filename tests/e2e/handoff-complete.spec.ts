import { expect, type Page, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// The handoff screen once the last pending participant has submitted (spec #5, ADR-0011).

// Dates and times follow the device locale, so the tests fix it.
test.use({ locale: 'en-US' });

// Ana (the host) and Ben have responded; Chloé is the last pending participant.
const { emptyResponse } = v1Fixtures;

const mainHeading = (page: Page) => page.getByRole('heading', { level: 1 });
const eventLinkField = (page: Page) => page.getByRole('textbox', { name: 'Event link' });

/**
 * Opens the event link as Chloé, marks 9:30 and submits: the event is now complete. Waits
 * for the handoff screen, as the submit lands after the click returns: it encodes the new
 * event link and steps back in the tab's history before writing it (ADR-0011). Until then
 * the address bar still holds the old event link, and a Back drops the submit.
 */
async function submitAsChloe(page: Page) {
  await page
    .getByRole('list', { name: 'Pick your name' })
    .getByRole('button', { name: 'Chloé' })
    .click();
  await page.getByRole('gridcell', { name: /^Friday, February 5, 9:30 AM to 10:00 AM,/ }).tap();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(mainHeading(page)).toHaveText('Everyone has responded');
}

test('the last submit says everyone has responded, and to send the link back to the host by name', async ({
  page,
}) => {
  await page.goto(`./#${emptyResponse.payload}`);
  const oldLink = page.url();

  await submitAsChloe(page);

  await expect(mainHeading(page)).toHaveText('Everyone has responded');
  await expect(page.getByText('Send this link back to Ana.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'See results' })).toBeVisible();
  // Nobody is pending, so there's no one to send it on to.
  await expect(page.getByRole('list')).toHaveCount(0);
  await expect(page.getByText(/direct message/)).toHaveCount(0);
  // The address bar shows the new, complete event link, and the field holds the same link.
  expect(page.url()).not.toBe(oldLink);
  await expect(eventLinkField(page)).toHaveValue(page.url());
  await expect(eventLinkField(page)).not.toBeEditable();
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'handoff' });
});

/**
 * A name as the app writes it inside a sentence: wrapped in Unicode isolates, so a
 * right-to-left name keeps its own direction without reordering the words around it.
 */
const isolated = (name: string) => `⁨${name}⁩`;

/** Results for the complete event: Ana and Chloé are free at 9:30, and Ben never is. */
async function expectResults(page: Page) {
  await expect(mainHeading(page)).toHaveText('Coffee');
  const ranges = page.getByRole('list', { name: 'Best times' }).getByRole('button');
  await expect(ranges).toHaveCount(2);
  await expect(ranges.first()).toHaveAccessibleName(
    `Friday, February 5, 9:30 AM to 10:00 AM, 2 of 3 free · can't: ${isolated('Ben')}`,
  );
  await expect(page.getByRole('grid', { name: "Everyone's responses" })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Pick your name' })).toHaveCount(0);
}

/** The handoff screen for the complete event. */
async function expectCompleteHandoff(page: Page) {
  await expect(mainHeading(page)).toHaveText('Everyone has responded');
  await expect(page.getByText('Send this link back to Ana.', { exact: true })).toBeVisible();
}

test('Back from the handoff screen shows Results, never the event page where Chloé is still pending', async ({
  page,
}) => {
  // The tab was somewhere before the event link, so Back can step past it.
  await page.goto('./');
  await page.goto(`./#${emptyResponse.payload}`);
  await submitAsChloe(page);
  await expectCompleteHandoff(page);
  const newLink = page.url();

  await page.goBack();

  expect(page.url()).toBe(newLink);
  await expectResults(page);
  // The entry the app wrote for the new event link names its screen (ADR-0011).
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'results' });

  // Back once more leaves the event: the old event link was never there to come back to.
  await page.goBack();
  expect(new URL(page.url()).hash).toBe('');
  await expect(mainHeading(page)).toHaveText('Create an event');
});

test('Forward and reload on the complete handoff screen show it again', async ({ page }) => {
  await page.goto(`./#${emptyResponse.payload}`);
  await submitAsChloe(page);
  const newLink = page.url();
  await page.goBack();
  await expectResults(page);

  await page.goForward();

  await expectCompleteHandoff(page);
  await expect(eventLinkField(page)).toHaveValue(newLink);

  await page.reload();

  await expectCompleteHandoff(page);
  await expect(eventLinkField(page)).toHaveValue(newLink);
  await expect(page.getByRole('button', { name: 'See results' })).toBeVisible();
  await page.goBack();
  await expectResults(page);
});

test('"See results" shows Results; Back returns to the handoff screen, and Forward and reload to Results', async ({
  page,
}) => {
  await page.goto(`./#${emptyResponse.payload}`);
  await submitAsChloe(page);
  await expectCompleteHandoff(page);
  const link = page.url();

  await page.getByRole('button', { name: 'See results' }).click();

  await expectResults(page);
  await expect(mainHeading(page)).toBeFocused();
  expect(page.url()).toBe(link);
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'results' });

  await page.goBack();
  await expectCompleteHandoff(page);
  await expect(eventLinkField(page)).toHaveValue(link);

  await page.goForward();
  await expectResults(page);

  await page.reload();
  await expectResults(page);
  expect(page.url()).toBe(link);
});
