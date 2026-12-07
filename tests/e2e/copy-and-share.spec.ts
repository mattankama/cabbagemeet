import { expect, type Locator, type Page, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// Dates and times follow the device locale, so the tests fix it.
test.use({ locale: 'en-US' });

const { complete, emptyResponse, someResponses } = v1Fixtures;

const eventLinkField = (page: Page) => page.getByRole('textbox', { name: 'Event link' });

/**
 * Opens the handoff screen the way a participant reaches it: Chloé picks her name on a
 * event some have responded to, marks one slot and submits. Returns the new event link.
 */
async function openHandoff(page: Page): Promise<string> {
  await page.goto(`./#${someResponses.payload}`);
  await page
    .getByRole('list', { name: 'Pick your name' })
    .getByRole('button', { name: 'Chloé' })
    .click();
  await page.getByRole('gridcell', { name: /^Monday, February 1, 12:00 PM to 12:30 PM,/ }).tap();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Send it to the next person');
  return page.url();
}

/**
 * Opens the handoff screen once the event is complete: Chloé, the last pending participant,
 * marks one slot and submits. Returns the new, complete event link.
 */
async function openCompleteHandoff(page: Page): Promise<string> {
  await page.goto(`./#${emptyResponse.payload}`);
  await page
    .getByRole('list', { name: 'Pick your name' })
    .getByRole('button', { name: 'Chloé' })
    .click();
  await page.getByRole('gridcell', { name: /^Friday, February 5, 9:30 AM to 10:00 AM,/ }).tap();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Everyone has responded');
  return page.url();
}

/** Opens Results from a complete event link. Returns the event link. */
async function openResults(page: Page): Promise<string> {
  await page.goto(`./#${complete.payload}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Book club');
  return page.url();
}

/** The screens that hand the event link on, and how a test reaches each. */
const screens = [
  { name: 'the handoff screen', open: openHandoff },
  { name: 'the handoff screen of a complete event', open: openCompleteHandoff },
  { name: 'Results', open: openResults },
] as const;

/** What the clipboard holds now. */
const clipboardText = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** The part of a text field's value that's selected. */
const selectedText = (field: Locator) =>
  field.evaluate((input: HTMLInputElement) =>
    input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0),
  );

test.describe('with clipboard permission granted', () => {
  test.beforeEach(async ({ context, browserName }) => {
    // Chromium asks for a permission to write. WebKit lets any write made in a tap through,
    // and knows only the permission to read, which the test needs to check what was written.
    await context.grantPermissions(
      browserName === 'webkit' ? ['clipboard-read'] : ['clipboard-read', 'clipboard-write'],
    );
  });

  for (const { name, open } of screens) {
    test(`Copy on ${name} writes the event link and confirms "Link copied"`, async ({ page }) => {
      const link = await open(page);

      await page.getByRole('button', { name: 'Copy' }).click();

      await expect(page.getByRole('status')).toHaveText('Link copied');
      expect(await clipboardText(page)).toBe(link);
    });
  }

  test('"Link copied" goes away after a few seconds, and comes back on the next Copy', async ({
    page,
  }) => {
    await openResults(page);
    const copy = page.getByRole('button', { name: 'Copy' });
    await copy.click();
    await expect(page.getByRole('status')).toHaveText('Link copied');

    await expect(page.getByRole('status')).toHaveText('', { timeout: 6000 });

    await copy.click();
    await expect(page.getByRole('status')).toHaveText('Link copied');
  });
});

test('Results shows the event link in a read-only field', async ({ page }) => {
  const link = await openResults(page);

  await expect(eventLinkField(page)).toHaveValue(link);
  await expect(eventLinkField(page)).not.toBeEditable();
});

test('Results reached through "See results" shows the same event link', async ({ page }) => {
  const link = await openCompleteHandoff(page);

  await page.getByRole('button', { name: 'See results' }).click();

  await expect(page.getByRole('list', { name: 'Best times' })).toBeVisible();
  await expect(eventLinkField(page)).toHaveValue(link);
});

test.describe('with the clipboard write denied', () => {
  test.beforeEach(async ({ page, browserName }) => {
    // Chromium denies a write when the permission isn't granted. WebKit lets any write made
    // in a tap through, so the test refuses it in WebKit's place, the way Chromium does.
    if (browserName !== 'webkit') return;
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () =>
        Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError'));
    });
  });

  for (const { name, open } of screens) {
    test(`Copy on ${name} selects the event link in its field, to copy by hand`, async ({
      page,
    }) => {
      const link = await open(page);

      await page.getByRole('button', { name: 'Copy' }).click();

      await expect(eventLinkField(page)).toBeFocused();
      expect(await selectedText(eventLinkField(page))).toBe(link);
      await expect(page.getByRole('status')).toHaveText('');
    });
  }
});

/**
 * Puts a stand-in for the Web Share API on the page before it loads. It records what each
 * share is given, and settles the way a share sheet would once the person shares, or, with
 * `cancel`, once they close it without sharing.
 */
async function stubShare(page: Page, { cancel = false } = {}) {
  await page.addInitScript((cancel) => {
    const shared: ShareData[] = [];
    Object.assign(window, { shared });
    navigator.share = async (data) => {
      shared.push({ ...data });
      if (cancel) throw new DOMException('Share canceled', 'AbortError');
    };
  }, cancel);
}

/** What each share so far was given. */
const sharedData = (page: Page) =>
  page.evaluate(() => (window as unknown as { shared: ShareData[] }).shared);

test.describe('with Web Share', () => {
  test.beforeEach(async ({ page }) => {
    await stubShare(page);
  });

  test('Share on the handoff screen passes the event title, the line to pass it on and the event link', async ({
    page,
  }) => {
    const link = await openHandoff(page);

    await page.getByRole('button', { name: 'Share' }).click();

    await expect
      .poll(() => sharedData(page))
      .toEqual([
        { title: 'Team lunch', text: "Add when you're free, then pass it on.", url: link },
      ]);
  });

  test('Share on the handoff screen of a complete event passes the same, with the complete event link', async ({
    page,
  }) => {
    const link = await openCompleteHandoff(page);

    await page.getByRole('button', { name: 'Share' }).click();

    await expect
      .poll(() => sharedData(page))
      .toEqual([{ title: 'Coffee', text: "Add when you're free, then pass it on.", url: link }]);
  });

  test('Share on Results passes the event title and the event link', async ({ page }) => {
    const link = await openResults(page);

    await page.getByRole('button', { name: 'Share' }).click();

    await expect.poll(() => sharedData(page)).toEqual([{ title: 'Book club', url: link }]);
  });
});

test('cancelling the share shows nothing', async ({ page }) => {
  await stubShare(page, { cancel: true });
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await openHandoff(page);

  await page.getByRole('button', { name: 'Share' }).click();

  await expect.poll(async () => (await sharedData(page)).length).toBe(1);
  await expect(page.getByRole('status')).toHaveText('');
  await expect(eventLinkField(page)).not.toBeFocused();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Send it to the next person');
  expect(errors).toEqual([]);
});

test.describe('without Web Share', () => {
  test.beforeEach(async ({ page }) => {
    // WebKit has the API, so the test takes it away; Chromium on Linux doesn't.
    await page.addInitScript(() => {
      Reflect.deleteProperty(Navigator.prototype, 'share');
      Reflect.deleteProperty(Navigator.prototype, 'canShare');
    });
  });

  for (const { name, open } of screens) {
    test(`${name} has no Share button, and Copy and the event link's field still work`, async ({
      page,
    }) => {
      const link = await open(page);

      await expect(page.getByRole('button', { name: 'Copy' })).toBeVisible();
      await expect(eventLinkField(page)).toHaveValue(link);
      await expect(page.getByRole('button', { name: 'Share' })).toHaveCount(0);
    });
  }
});
