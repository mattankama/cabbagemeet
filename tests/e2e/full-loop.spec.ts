import { type BrowserContext, expect, type Page, test } from '@playwright/test';

// The whole handoff loop, from an empty URL to Results (spec #5, seam 1): the host creates
// the event, and the event link travels to each pending participant in turn, each opening
// it in a fresh page, until the last submit completes the event.

// Dates and times follow the device locale, and the event takes the device's time zone.
test.use({ locale: 'en-US', timezoneId: 'America/New_York' });

/** Picks a date on the create-event form's calendar, such as "December 20, 2026". */
async function pickDate(page: Page, date: string) {
  await page.getByRole('region', { name: 'Dates' }).getByRole('gridcell', { name: date }).click();
}

/**
 * Marks slots on the entry grid by tapping each, named by its date and start, such as
 * "Sunday, December 20, 10:30 AM", then submits.
 */
async function markAndSubmit(page: Page, slots: readonly string[]) {
  for (const slot of slots) {
    const cell = page.getByRole('gridcell', { name: new RegExp(`^${slot} to `) });
    await cell.tap();
    await expect(cell).toHaveAttribute('aria-selected', 'true');
  }
  await page.getByRole('button', { name: 'Submit' }).click();
}

const mainHeading = (page: Page) => page.getByRole('heading', { level: 1 });
const pendingNames = (page: Page) =>
  page.getByRole('list', { name: 'Pick your name' }).getByRole('button');

/** The event link on the handoff screen, to hand to the next participant. */
const eventLinkOn = (page: Page) => page.getByRole('textbox', { name: 'Event link' }).inputValue();

/** Opens `link` in a fresh page, as the next participant does on their own phone. */
async function openFresh(context: BrowserContext, link: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(link);
  return page;
}

/** Opens the event link as `name`: the event page, with the names still pending. */
async function respondAs(
  context: BrowserContext,
  link: string,
  name: string,
  expected: { pending: readonly string[]; caption: string },
): Promise<Page> {
  const page = await openFresh(context, link);
  await expect(mainHeading(page)).toHaveText('Dinner');
  await expect(pendingNames(page)).toHaveText([...expected.pending]);
  await expect(page.getByText(expected.caption, { exact: true })).toBeVisible();
  await page
    .getByRole('list', { name: 'Pick your name' })
    .getByRole('button', { name, exact: true })
    .click();
  await expect(page.getByText(`Answering as ${name}`, { exact: true })).toBeVisible();
  return page;
}

/** What an origin keeps on the device, seen from one of its pages. */
const storedOnDevice = (page: Page) =>
  page.evaluate(async () => ({
    localStorage: localStorage.length,
    sessionStorage: sessionStorage.length,
    indexedDB: (await indexedDB.databases()).map(({ name }) => name),
    cookies: document.cookie,
  }));

/**
 * A name as the app writes it inside a sentence: wrapped in Unicode isolates, so a
 * right-to-left name keeps its own direction without reordering the words around it.
 */
const isolated = (name: string) => `⁨${name}⁩`;

test('the host creates the event, each participant responds in turn in a fresh page, and the complete event link opens Results', async ({
  context,
  baseURL,
}) => {
  // Today is Sunday 6 December 2026, so the calendar offers the dates below.
  await context.clock.setFixedTime(new Date('2026-12-06T12:00:00-05:00'));
  // Record every request, and never let one to another origin leave the machine.
  const origin = new URL(baseURL ?? '').origin;
  const requests: string[] = [];
  context.on('request', (request) => requests.push(request.url()));
  await context.route(
    (url) => url.origin !== origin,
    (route) => route.abort(),
  );

  // The host, Ana, starts from the bare URL: "Dinner" on 20 and 22 December, 10:00 to
  // 12:00, for Ana, Ben and Cy.
  const ana = await openFresh(context, './');
  await expect(mainHeading(ana)).toHaveText('Create an event');
  await ana.getByRole('textbox', { name: 'Title' }).fill('Dinner');
  await pickDate(ana, 'December 20, 2026');
  await pickDate(ana, 'December 22, 2026');
  await ana.getByRole('combobox', { name: 'Start' }).selectOption({ label: '10:00 AM' });
  await ana.getByRole('combobox', { name: 'End' }).selectOption({ label: '12:00 PM' });
  const people = ana.getByRole('region', { name: 'People' });
  await people.getByRole('textbox', { name: 'Your name' }).fill('Ana');
  await people.getByRole('textbox', { name: 'Person 2' }).fill('Ben');
  await people.getByRole('button', { name: 'Add a person' }).click();
  await people.getByRole('textbox', { name: 'Person 3' }).fill('Cy');
  await ana.getByRole('button', { name: 'Next: your availability' }).click();
  await expect(ana.getByText('Answering as Ana', { exact: true })).toBeVisible();
  await markAndSubmit(ana, [
    'Sunday, December 20, 10:00 AM',
    'Sunday, December 20, 10:30 AM',
    'Sunday, December 20, 11:00 AM',
    'Tuesday, December 22, 11:00 AM',
    'Tuesday, December 22, 11:30 AM',
  ]);
  await expect(mainHeading(ana)).toHaveText('Send it to the next person');
  await expect(ana.getByRole('listitem')).toHaveText(['Ben', 'Cy']);
  const firstLink = await eventLinkOn(ana);

  // Ben opens it on his phone.
  const ben = await respondAs(context, firstLink, 'Ben', {
    pending: ['Ben', 'Cy'],
    caption: '1 of 3 have responded',
  });
  await markAndSubmit(ben, [
    'Sunday, December 20, 10:30 AM',
    'Sunday, December 20, 11:00 AM',
    'Sunday, December 20, 11:30 AM',
    'Tuesday, December 22, 11:00 AM',
    'Tuesday, December 22, 11:30 AM',
  ]);
  await expect(mainHeading(ben)).toHaveText('Send it to the next person');
  await expect(ben.getByRole('listitem')).toHaveText(['Cy']);
  const secondLink = await eventLinkOn(ben);

  // Cy, the last pending participant, completes the event.
  const cy = await respondAs(context, secondLink, 'Cy', {
    pending: ['Cy'],
    caption: '2 of 3 have responded',
  });
  await markAndSubmit(cy, [
    'Sunday, December 20, 10:30 AM',
    'Sunday, December 20, 11:00 AM',
    'Tuesday, December 22, 10:00 AM',
    'Tuesday, December 22, 11:30 AM',
  ]);
  await expect(mainHeading(cy)).toHaveText('Everyone has responded');
  await expect(cy.getByText('Send this link back to Ana.', { exact: true })).toBeVisible();
  const completeLink = await eventLinkOn(cy);

  // Cy sends it back to Ana, and it opens Results.
  const results = await openFresh(context, completeLink);
  await expect(mainHeading(results)).toHaveText('Dinner');
  await expect(results.getByRole('list', { name: 'Pick your name' })).toHaveCount(0);
  const ranges = results.getByRole('list', { name: 'Best times' }).getByRole('button');
  // Everyone is free from 10:30 to 11:30 on Sunday and from 11:30 on Tuesday; Ana and Ben
  // at 11:00 on Tuesday; one each at Sunday 10:00, Sunday 11:30 and Tuesday 10:00, of
  // which the earliest two make the list; and nobody at 10:30 on Tuesday.
  const ranking = [
    'Sunday, December 20, 10:30 AM to 11:30 AM, 3 of 3 free',
    'Tuesday, December 22, 11:30 AM to 12:00 PM, 3 of 3 free',
    `Tuesday, December 22, 11:00 AM to 11:30 AM, 2 of 3 free · can't: ${isolated('Cy')}`,
    `Sunday, December 20, 10:00 AM to 10:30 AM, 1 of 3 free · can't: ${isolated('Ben')}, ${isolated('Cy')}`,
    `Sunday, December 20, 11:30 AM to 12:00 PM, 1 of 3 free · can't: ${isolated('Ana')}, ${isolated('Cy')}`,
  ];
  await expect(ranges).toHaveCount(ranking.length);
  for (const [place, range] of ranking.entries()) {
    await expect(ranges.nth(place)).toHaveAccessibleName(range);
  }

  // No request left the site's origin.
  expect(requests.some((url) => url.startsWith(`${origin}/cabbagemeet/assets/`))).toBe(true);
  expect(
    requests.filter((url) => !url.startsWith('data:') && new URL(url).origin !== origin),
  ).toEqual([]);
  // Nothing is stored on the device, in any of the pages.
  for (const page of [ana, ben, cy, results]) {
    expect(await storedOnDevice(page)).toEqual({
      localStorage: 0,
      sessionStorage: 0,
      indexedDB: [],
      cookies: '',
    });
  }
  expect(await context.cookies()).toEqual([]);
});
