import { expect, type Page, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// Back, Forward and reload on the screens that an event link, or the bare URL, opens by
// itself, with no screen named in history.state (ADR-0011). The pushed screens have theirs
// beside their other tests: entry in availability-entry.spec.ts, the host's entry in
// host-first-link.spec.ts, and the handoff screen in handoff.spec.ts (participants still
// pending) and handoff-complete.spec.ts (the event complete, and Results after it).

test.use({ locale: 'en-US', timezoneId: 'America/New_York' });

const { emptyResponse, partlyAnswered, complete } = v1Fixtures;

const mainHeading = (page: Page) => page.getByRole('heading', { level: 1 });
const pendingNames = (page: Page) =>
  page.getByRole('list', { name: 'Pick your name' }).getByRole('button');

/** The event page of the other link the tab is on: "Coffee", with Chloé pending. */
async function expectOtherLink(page: Page) {
  await expect(mainHeading(page)).toHaveText('Coffee');
  await expect(pendingNames(page)).toHaveText(['Chloé']);
}

const linkScreens = [
  {
    screen: 'the event page',
    payload: partlyAnswered.payload,
    async expectScreen(page: Page) {
      await expect(mainHeading(page)).toHaveText('Team lunch');
      await expect(pendingNames(page)).toHaveText(['Chloé', 'Dev']);
    },
  },
  {
    screen: 'Results',
    payload: complete.payload,
    async expectScreen(page: Page) {
      await expect(mainHeading(page)).toHaveText('Book club');
      await expect(page.getByRole('list', { name: 'Best times' })).toBeVisible();
    },
  },
  {
    screen: 'the broken-link screen for a damaged link',
    payload: partlyAnswered.payload.slice(0, -6),
    async expectScreen(page: Page) {
      await expect(page.getByRole('main')).toHaveText(
        'This link is damaged or incomplete. Ask the person who sent it to send it again.',
      );
    },
  },
  {
    screen: 'the broken-link screen for a newer version',
    // Format version 2: the version is the first character's six bits ('C' is 2).
    payload: `C${partlyAnswered.payload.slice(1)}`,
    async expectScreen(page: Page) {
      await expect(page.getByRole('main')).toHaveText(
        'This link was made with a newer version of CabbageMeet. Reload the page.',
      );
    },
  },
];

for (const { screen, payload, expectScreen } of linkScreens) {
  test(`reload keeps ${screen}, and Back and Forward step away from it and back`, async ({
    page,
  }) => {
    await page.goto(`./#${emptyResponse.payload}`);
    await expectOtherLink(page);
    await page.goto(`./#${payload}`);
    await expectScreen(page);

    await page.reload();
    await expectScreen(page);

    await page.goBack();
    await expectOtherLink(page);

    await page.goForward();
    await expectScreen(page);
  });
}

/** The create-event form, empty. */
async function expectEmptyForm(page: Page) {
  await expect(mainHeading(page)).toHaveText('Create an event');
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('');
}

test('reload keeps the create-event form, without what was typed, and Back and Forward step back to it and away', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByRole('textbox', { name: 'Title' }).fill('Book club');

  await page.reload();
  // What was typed isn't kept as a draft.
  await expectEmptyForm(page);

  // Another link opened in the same tab, as pasting it into the address bar does.
  await page.goto(`./#${emptyResponse.payload}`);
  await expectOtherLink(page);

  await page.goBack();
  await expectEmptyForm(page);

  await page.goForward();
  await expectOtherLink(page);
});
