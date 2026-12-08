import { expect, type Locator, type Page, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// Dates and times follow the device locale, so the tests fix it.
test.use({ locale: 'en-US' });

const { someResponses, noResponsesYet, emptyResponse } = v1Fixtures;

/** Picks a pending participant's name on the event page. */
async function pickName(page: Page, name: string) {
  await page.getByRole('list', { name: 'Pick your name' }).getByRole('button', { name }).click();
}

test("picking a pending participant's name opens the entry screen for them", async ({ page }) => {
  await page.goto(`./#${someResponses.payload}`);
  const link = page.url();

  await pickName(page, 'Chloé');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Team lunch');
  await expect(page.getByText('Answering as Chloé', { exact: true })).toBeVisible();
  // Ana and Ben have responded; Dev, the other one, hasn't.
  await expect(page.getByText('2 of 3 others have responded', { exact: true })).toBeVisible();
  await expect(page.getByRole('grid', { name: 'Your availability' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Pick your name' })).toHaveCount(0);
  // The address bar still shows the event link; the screen is named in history.state.
  expect(page.url()).toBe(link);
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'entry', rosterIndex: 2 });
});

test('with no other responses, the caption says no one else has responded', async ({ page }) => {
  await page.goto(`./#${noResponsesYet.payload}`);

  await pickName(page, 'Ben');

  await expect(page.getByText('Answering as Ben', { exact: true })).toBeVisible();
  await expect(page.getByText('No one else has responded yet.', { exact: true })).toBeVisible();
  await expect(page.getByRole('gridcell').first()).toHaveAccessibleName(
    'Friday, January 8, 6:00 PM to 6:30 PM, No one else has responded yet',
  );
});

test("the grid shows the others' counts without their names, and nothing marked yet", async ({
  page,
}) => {
  await page.goto(`./#${someResponses.payload}`);
  await pickName(page, 'Chloé');

  const slots = page.getByRole('grid', { name: 'Your availability' }).getByRole('gridcell');
  await expect(slots).toHaveCount(12);
  // Ana is free at 11:00 on the first date and Ben isn't; the entry grid doesn't name him.
  await expect(slots.nth(0)).toHaveAccessibleName(
    'Monday, February 1, 11:00 AM to 11:30 AM, 1 of 2 free',
  );
  for (const slot of await slots.all()) {
    await expect(slot).toHaveAttribute('aria-selected', 'false');
  }

  await slots.nth(0).hover();
  await expect(page.getByText('1 of 2 free', { exact: true })).toBeVisible();

  // One tap can't wipe your work: there's no "Clear all".
  await expect(page.getByRole('button', { name: /clear/i })).toHaveCount(0);
});

test('Back from the entry screen returns to the names and drops the unsubmitted selection', async ({
  page,
}) => {
  await page.goto(`./#${someResponses.payload}`);
  const link = page.url();
  await pickName(page, 'Chloé');
  const firstSlot = page.getByRole('gridcell').first();
  await firstSlot.tap();
  await expect(firstSlot).toHaveAttribute('aria-selected', 'true');

  await page.goBack();

  const names = page.getByRole('list', { name: 'Pick your name' }).getByRole('button');
  await expect(names).toHaveText(['Chloé', 'Dev']);
  await expect(page.getByText('2 of 4 have responded', { exact: true })).toBeVisible();
  expect(page.url()).toBe(link);

  // Forward opens the entry screen again, with nothing marked.
  await page.goForward();
  await expect(page.getByText('Answering as Chloé', { exact: true })).toBeVisible();
  await expect(page.getByRole('gridcell').first()).toHaveAttribute('aria-selected', 'false');

  // Back again, and another name can be picked.
  await page.goBack();
  await pickName(page, 'Dev');
  await expect(page.getByText('Answering as Dev', { exact: true })).toBeVisible();
});

test('reloading the entry screen keeps it under the same name, with no slots marked', async ({
  page,
}) => {
  await page.goto(`./#${someResponses.payload}`);
  const link = page.url();
  await pickName(page, 'Dev');
  const firstSlot = page.getByRole('gridcell').first();
  await firstSlot.tap();
  await expect(firstSlot).toHaveAttribute('aria-selected', 'true');

  await page.reload();

  await expect(page.getByText('Answering as Dev', { exact: true })).toBeVisible();
  await expect(page.getByRole('gridcell').first()).toHaveAttribute('aria-selected', 'false');
  expect(page.url()).toBe(link);

  // Back still returns to the names.
  await page.goBack();
  await expect(page.getByRole('list', { name: 'Pick your name' })).toBeVisible();
});

test('the Submit button says a response is final', async ({ page }) => {
  await page.goto(`./#${someResponses.payload}`);
  await pickName(page, 'Chloé');

  const submit = page.getByRole('button', { name: 'Submit' });
  await expect(submit).toBeVisible();
  await expect(submit).toHaveAccessibleDescription(
    "You can't change your response after you submit.",
  );
  await expect(
    page.getByText("You can't change your response after you submit.", { exact: true }),
  ).toBeVisible();
});

test('submitting with no slots marked asks first, and "Keep editing" returns to the grid', async ({
  page,
}) => {
  await page.goto(`./#${someResponses.payload}`);
  const link = page.url();
  await pickName(page, 'Chloé');

  await page.getByRole('button', { name: 'Submit' }).click();

  const dialog = page.getByRole('dialog', {
    name: "You haven't marked any times. Submit anyway?",
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button')).toHaveText(['Submit anyway', 'Keep editing']);

  await dialog.getByRole('button', { name: 'Keep editing' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText('Answering as Chloé', { exact: true })).toBeVisible();
  const firstSlot = page.getByRole('gridcell').first();
  await firstSlot.tap();
  await expect(firstSlot).toHaveAttribute('aria-selected', 'true');
  expect(page.url()).toBe(link);
});

/**
 * Presses the mouse at the start of `from`'s text, drags to the end of `to`'s and lets go,
 * the way a user selects text with a mouse; returns the text it selected.
 */
async function dragToSelect(page: Page, from: Locator, to: Locator) {
  await expect(from).toBeVisible();
  await expect(to).toBeVisible();
  const fromBox = await from.boundingBox();
  const toBox = await to.boundingBox();
  if (!fromBox || !toBox) throw new Error('Not on screen');
  await page.mouse.move(fromBox.x + 1, fromBox.y + fromBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(toBox.x + toBox.width - 1, toBox.y + toBox.height / 2, { steps: 10 });
  await page.mouse.up();
  return page.evaluate(() => getSelection()?.toString() ?? '');
}

// On iOS, a tap on a slot and then a drag selected the nearest selectable text, so no
// text on the entry screen can be (issue #28).
test('no text on the entry screen can be selected, nor in its empty-response dialog', async ({
  page,
}) => {
  await page.goto(`./#${emptyResponse.payload}`);
  await pickName(page, 'Chloé');

  // From the title, across the grid, down past the Submit button's label to the note.
  const title = page.getByRole('heading', { level: 1, name: 'Coffee' });
  const note = page.getByText("You can't change your response after you submit.", {
    exact: true,
  });
  expect(await dragToSelect(page, title, note)).toBe('');

  await page.getByRole('button', { name: 'Submit' }).click();
  const question = page.getByText("You haven't marked any times. Submit anyway?", {
    exact: true,
  });
  expect(await dragToSelect(page, question, question)).toBe('');
});

// Only the entry screen turns selection off: it doesn't leak to the other screens, nor
// stay behind once the entry screen is gone.
test('text on the event page can still be selected, also after Back from the entry screen', async ({
  page,
}) => {
  await page.goto(`./#${emptyResponse.payload}`);
  const title = page.getByRole('heading', { level: 1, name: 'Coffee' });
  expect(await dragToSelect(page, title, title)).toBe('Coffee');

  await pickName(page, 'Chloé');
  await expect(page.getByText('Answering as Chloé', { exact: true })).toBeVisible();
  await page.goBack();

  await expect(page.getByRole('list', { name: 'Pick your name' })).toBeVisible();
  expect(await dragToSelect(page, title, title)).toBe('Coffee');
});
