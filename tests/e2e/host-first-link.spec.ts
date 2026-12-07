import { expect, type Page, test } from '@playwright/test';
import type { EventValue } from '../../src/event/event';
import { decode } from '../../src/event-link/event-link';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// The host's path from the create-event form to the first event link (spec #5, ADR-0011).

// Dates and times follow the device locale, and the event takes the device's time zone.
test.use({ locale: 'en-US', timezoneId: 'America/New_York' });

test.beforeEach(async ({ page }) => {
  // Today is Sunday 6 December 2026, so the calendar offers the dates below.
  await page.clock.setFixedTime(new Date('2026-12-06T12:00:00-05:00'));
});

/** Picks a date on the form's calendar, such as "December 20, 2026". */
async function pickDate(page: Page, date: string) {
  await page.getByRole('region', { name: 'Dates' }).getByRole('gridcell', { name: date }).click();
}

/**
 * Fills in a valid form: "Book club" on 22 and 20 December, 10:00 to 12:00, for Ana (typed
 * with spaces around her name), Ben and Cy.
 */
async function fillForm(page: Page) {
  await page.getByRole('textbox', { name: 'Title' }).fill('Book club');
  await pickDate(page, 'December 22, 2026');
  await pickDate(page, 'December 20, 2026');
  await page.getByRole('combobox', { name: 'Start' }).selectOption({ label: '10:00 AM' });
  await page.getByRole('combobox', { name: 'End' }).selectOption({ label: '12:00 PM' });
  const people = page.getByRole('region', { name: 'People' });
  await people.getByRole('textbox', { name: 'Your name' }).fill('  Ana ');
  await people.getByRole('textbox', { name: 'Person 2' }).fill('Ben');
  await people.getByRole('button', { name: 'Add a person' }).click();
  await people.getByRole('textbox', { name: 'Person 3' }).fill('Cy');
}

const next = (page: Page) => page.getByRole('button', { name: 'Next: your availability' });

test('a valid form opens the entry screen for the host, with no event link yet', async ({
  page,
}) => {
  await page.goto('./');
  const formUrl = page.url();
  await fillForm(page);

  await next(page).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Book club');
  await expect(page.getByText('Answering as Ana', { exact: true })).toBeVisible();
  await expect(page.getByText('No one else has responded yet.', { exact: true })).toBeVisible();
  const slots = page.getByRole('grid', { name: 'Your availability' }).getByRole('gridcell');
  // Two dates, four half hours each, in date order, and nobody has responded.
  await expect(slots).toHaveCount(8);
  await expect(slots.first()).toHaveAccessibleName(
    'Sunday, December 20, 10:00 AM to 10:30 AM, No one else has responded yet',
  );
  await expect(slots.last()).toHaveAccessibleName(
    'Tuesday, December 22, 11:30 AM to 12:00 PM, No one else has responded yet',
  );
  for (const slot of await slots.all()) {
    await expect(slot).toHaveAttribute('data-heat', '0');
    await expect(slot).toHaveAttribute('aria-selected', 'false');
  }
  // There's no event link until the host submits; the screen is named in history.state.
  expect(page.url()).toBe(formUrl);
  expect(new URL(page.url()).hash).toBe('');
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'entry', rosterIndex: 0 });
});

/** The form's fields, expected to hold what `fillForm` typed. */
async function expectFormAsFilled(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create an event');
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Book club');
  const dates = page.getByRole('region', { name: 'Dates' });
  await expect(dates.getByText('2 of 14')).toBeVisible();
  await expect(dates.getByRole('gridcell', { name: 'December 20, 2026' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(dates.getByRole('gridcell', { name: 'December 22, 2026' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('combobox', { name: 'Start' }).locator('option:checked')).toHaveText(
    '10:00 AM',
  );
  await expect(page.getByRole('combobox', { name: 'End' }).locator('option:checked')).toHaveText(
    '12:00 PM',
  );
  const people = page.getByRole('region', { name: 'People' });
  await expect(people.getByRole('textbox', { name: 'Your name' })).toHaveValue('  Ana ');
  await expect(people.getByRole('textbox', { name: 'Person 2' })).toHaveValue('Ben');
  await expect(people.getByRole('textbox', { name: 'Person 3' })).toHaveValue('Cy');
  await expect(people.getByRole('textbox')).toHaveCount(3);
}

test("Back from the host's entry screen returns to the form, with every field as typed", async ({
  page,
}) => {
  await page.goto('./');
  await fillForm(page);
  await next(page).click();
  await expect(page.getByText('Answering as Ana', { exact: true })).toBeVisible();

  await page.goBack();

  await expectFormAsFilled(page);
  expect(new URL(page.url()).hash).toBe('');
  // Next named the form's own entry before it pushed the entry screen (ADR-0011).
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'create' });

  // The form as typed is still valid, so Next opens the entry screen again.
  await next(page).click();
  await expect(page.getByText('Answering as Ana', { exact: true })).toBeVisible();
});

test("Forward from the form opens the host's entry screen again, with nothing marked", async ({
  page,
}) => {
  await page.goto('./');
  await fillForm(page);
  await next(page).click();
  const firstSlot = page.getByRole('gridcell').first();
  await firstSlot.tap();
  await expect(firstSlot).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expectFormAsFilled(page);

  await page.goForward();

  await expect(page.getByText('Answering as Ana', { exact: true })).toBeVisible();
  await expect(page.getByRole('gridcell')).toHaveCount(8);
  await expect(page.getByRole('gridcell').first()).toHaveAttribute('aria-selected', 'false');

  // And Back from there returns to the form as typed.
  await page.goBack();
  await expectFormAsFilled(page);
});

/** The host's entry slot at 10:00 on Sunday 20 December. */
const sundayTen = (page: Page) =>
  page.getByRole('gridcell', { name: /^Sunday, December 20, 10:00 AM to 10:30 AM,/ });

/** Fills in the form, goes on to the entry screen, marks Sunday at 10:00 and submits. */
async function createAndSubmit(page: Page) {
  await fillForm(page);
  await next(page).click();
  await sundayTen(page).tap();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Send it to the next person');
}

/** The event that the event link in the address bar holds. */
async function eventInAddressBar(page: Page): Promise<EventValue> {
  const decoded = await decode(new URL(page.url()).hash.replace(/^#/, ''));
  if (!decoded.ok) throw new Error(`The address bar's event link is ${decoded.reason}`);
  return decoded.event;
}

test("the host's submit lands on the handoff screen, listing everyone else, with the first event link", async ({
  page,
}) => {
  await page.goto('./');

  await createAndSubmit(page);

  await expect(page.getByRole('listitem')).toHaveText(['Ben', 'Cy']);
  expect(page.url()).toMatch(/\/cabbagemeet\/#[\w-]+$/);
  await expect(page.getByRole('textbox', { name: 'Event link' })).toHaveValue(page.url());
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'handoff' });
  // The event link holds the event as the form made it, with the host's response in it.
  const event = await eventInAddressBar(page);
  expect(event.title).toBe('Book club');
  expect(event.dates).toEqual(['2026-12-20', '2026-12-22']);
  expect(event.timeWindow).toEqual({ start: 10, end: 12 });
  expect(event.participants).toEqual([
    { name: 'Ana', response: new Set([0]) },
    { name: 'Ben', response: null },
    { name: 'Cy', response: null },
  ]);
});

test('Back from the handoff screen shows the event page of the new event link, and the create form is gone from the history', async ({
  page,
}) => {
  // The tab was on another event link before, so Back can step past the new one.
  await page.goto(`./#${v1Fixtures.someResponses.payload}`);
  await page.goto('./');
  const historyLength = () => page.evaluate(() => history.length);
  const before = await historyLength();
  await createAndSubmit(page);
  const newLink = page.url();
  // The create form's entry now holds the new event link, and the handoff screen follows it.
  expect(await historyLength()).toBe(before + 1);

  await page.goBack();

  expect(page.url()).toBe(newLink);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Book club');
  const names = page.getByRole('list', { name: 'Pick your name' }).getByRole('button');
  await expect(names).toHaveText(['Ben', 'Cy']);
  await expect(page.getByText('1 of 3 have responded', { exact: true })).toBeVisible();
  await expect(sundayTen(page)).toHaveAccessibleName(
    'Sunday, December 20, 10:00 AM to 10:30 AM, 1 of 1 free',
  );
  // The app wrote the form's entry over with the new event link's, naming its screen.
  expect(await page.evaluate(() => history.state)).toEqual({ screen: 'event-page' });

  // Back once more goes to the event link from before: the create form isn't there to return to.
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Team lunch');
  await expect(page.getByRole('heading', { name: 'Create an event' })).toHaveCount(0);
});

/** The form's fields, expected to be as an empty form starts. */
async function expectEmptyForm(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create an event');
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('');
  await expect(page.getByRole('region', { name: 'Dates' }).getByText('0 of 14')).toBeVisible();
  const people = page.getByRole('region', { name: 'People' });
  await expect(people.getByRole('textbox')).toHaveCount(2);
  await expect(people.getByRole('textbox', { name: 'Your name' })).toHaveValue('');
  await expect(people.getByRole('textbox', { name: 'Person 2' })).toHaveValue('');
}

test("reloading the host's entry screen shows an empty create-event form", async ({ page }) => {
  await page.goto('./');
  await fillForm(page);
  await next(page).click();
  await expect(page.getByText('Answering as Ana', { exact: true })).toBeVisible();

  await page.reload();

  await expectEmptyForm(page);
  expect(new URL(page.url()).hash).toBe('');
  // Nothing was kept as a draft on the device.
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

  // Filled in again, the form goes on to the entry screen, and Back returns to it as typed.
  await fillForm(page);
  await next(page).click();
  await expect(page.getByText('Answering as Ana', { exact: true })).toBeVisible();
  await page.goBack();
  await expectFormAsFilled(page);
});

test('once the host has submitted, the bare URL in the same tab starts a new, empty form', async ({
  page,
}) => {
  await page.goto('./');
  await createAndSubmit(page);

  // As editing the address bar down to the bare URL and its "#" does: the page stays loaded.
  await page.evaluate(() => {
    location.hash = '';
  });

  await expectEmptyForm(page);
});

// Zones whose IANA name has no older alias: Chromium reports Asia/Kolkata as Asia/Calcutta.
for (const timezoneId of ['Asia/Tokyo', 'America/Los_Angeles']) {
  test.describe(`on a device set to ${timezoneId}`, () => {
    test.use({ timezoneId });

    test("the event takes the device's time zone", async ({ page }) => {
      await page.goto('./');

      await createAndSubmit(page);

      expect((await eventInAddressBar(page)).timeZone).toBe(timezoneId);
    });
  });
}
