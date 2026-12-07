import { expect, type Page, test } from '@playwright/test';
import { submitResponse } from '../../src/event/event';
import { encode } from '../../src/event-link/event-link';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

// The time-zone note: a viewer whose UTC offset differs from the host's, at the start or end
// of the time window on any of the event's dates, is told the times are in the host's time
// zone. The device's time zone is set per test. Times are never converted.

// Dates, times and the time zone's name follow the device locale, so the tests fix it.
test.use({ locale: 'en-US' });

// Hosted by Ana in New York, which is UTC−5 on Friday 12 March 2027 and UTC−4 on Monday
// 15 March, after the clocks go forward. 9:00 to 12:00; Ben is still to respond.
const { acrossDaylightSaving } = v1Fixtures;

const NOTE = "These times are in Eastern Time, Ana's time zone, not yours.";

/** The same event once Ben has responded, free 9:00 to 10:00 on Friday: it's complete. */
function completeEvent() {
  const submitted = submitResponse(acrossDaylightSaving.event, 1, new Set([0, 1]));
  if (!submitted.ok) throw new Error(submitted.reason);
  return submitted.event;
}

/** Each screen with a grid, and how to open it on the event. */
const SCREENS = [
  {
    screen: 'the event page',
    grid: 'Responses so far',
    open: async (page: Page) => {
      await page.goto(`./#${acrossDaylightSaving.payload}`);
    },
  },
  {
    screen: 'the entry screen',
    grid: 'Your availability',
    open: async (page: Page) => {
      await page.goto(`./#${acrossDaylightSaving.payload}`);
      await page.getByRole('list', { name: 'Pick your name' }).getByRole('button').click();
      // The event page, with its own note, stays until the screen change is through.
      await expect(page.getByText('Answering as Ben', { exact: true })).toBeVisible();
    },
  },
  {
    screen: 'Results',
    grid: "Everyone's responses",
    open: async (page: Page) => {
      await page.goto(`./#${await encode(completeEvent())}`);
    },
  },
];

test.describe("on a device in the host's time zone", () => {
  test.use({ timezoneId: 'America/New_York' });

  for (const { screen, grid, open } of SCREENS) {
    test(`${screen} shows no time-zone label at all`, async ({ page }) => {
      await open(page);
      await expect(page.getByRole('grid', { name: grid })).toBeVisible();

      await expect(page.getByRole('note')).toHaveCount(0);
      await expect(page.getByText(/time zone|Eastern/)).toHaveCount(0);
    });
  }
});

test.describe('on a device in an equivalent time zone with another name', () => {
  // Toronto keeps New York's clocks on every date, daylight saving included.
  test.use({ timezoneId: 'America/Toronto' });

  test('the event page shows no note', async ({ page }) => {
    await page.goto(`./#${acrossDaylightSaving.payload}`);
    await expect(page.getByRole('grid', { name: 'Responses so far' })).toBeVisible();

    await expect(page.getByRole('note')).toHaveCount(0);
  });
});

test.describe('on a device set to Asia/Kolkata', () => {
  // Chromium reports the device's time zone by its older name, Asia/Calcutta.
  test.use({ timezoneId: 'Asia/Kolkata' });

  test('an event hosted in Asia/Kolkata shows no note', async ({ page }) => {
    const inKolkata = { ...acrossDaylightSaving.event, timeZone: 'Asia/Kolkata' };
    await page.goto(`./#${await encode(inKolkata)}`);
    await expect(page.getByRole('grid', { name: 'Responses so far' })).toBeVisible();

    await expect(page.getByRole('note')).toHaveCount(0);
  });
});

test.describe("on a device that keeps the host's offset only until the clocks change", () => {
  // Bogotá is UTC−5 all year: New York's offset on Friday, but not on Monday.
  test.use({ timezoneId: 'America/Bogota' });

  test("the event page names the host's time zone", async ({ page }) => {
    await page.goto(`./#${acrossDaylightSaving.payload}`);

    await expect(page.getByRole('note')).toHaveText(NOTE);
  });
});

test.describe("a doctored link naming a time zone Intl doesn't know", () => {
  test.use({ timezoneId: 'America/New_York' });

  test('still opens, and the note names the time zone as the link does', async ({ page }) => {
    const doctored = { ...acrossDaylightSaving.event, timeZone: 'Mars/Olympus_Mons' };
    await page.goto(`./#${await encode(doctored)}`);

    await expect(page.getByRole('note')).toHaveText(
      "These times are in Mars/Olympus_Mons, Ana's time zone, not yours.",
    );
    await expect(page.getByRole('grid', { name: 'Responses so far' })).toBeVisible();
  });
});

test.describe('on a device in another UTC offset', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  for (const { screen, grid, open } of SCREENS) {
    test(`${screen} names the host's time zone above the grid`, async ({ page }) => {
      await open(page);

      const note = page.getByRole('note');
      await expect(note).toHaveText(NOTE);
      const noteBox = await note.boundingBox();
      const gridBox = await page.getByRole('grid', { name: grid }).boundingBox();
      expect(noteBox && gridBox && noteBox.y + noteBox.height <= gridBox.y).toBe(true);
    });

    test(`${screen} shows the host's clock times, never converted`, async ({ page }) => {
      await open(page);

      // 9:00 in New York is 6:00 in Los Angeles.
      await expect(
        page.getByRole('grid', { name: grid }).getByRole('gridcell').first(),
      ).toHaveAccessibleName(/^Friday, March 12, 9:00 AM to 9:30 AM,/);
    });
  }

  test('the event page puts the note right after the title, before the names to pick from', async ({
    page,
  }) => {
    await page.goto(`./#${acrossDaylightSaving.payload}`);

    // In reading order: the title, the note, then "Pick your name" and the names.
    const main = page.getByRole('main');
    const order = await main.evaluate((element) =>
      Array.from(element.querySelectorAll('h1, [role="note"], h2, button'), (each) =>
        each.matches('[role="note"]') ? 'note' : `${each.tagName} ${each.textContent}`,
      ),
    );
    expect(order.slice(0, 4)).toEqual([
      'H1 Planning call',
      'note',
      'H2 Pick your name',
      'BUTTON Ben',
    ]);
    // And on screen, the note sits between the title and the names.
    const title = await page.getByRole('heading', { level: 1 }).boundingBox();
    const note = await page.getByRole('note').boundingBox();
    const names = await page.getByRole('list', { name: 'Pick your name' }).boundingBox();
    expect(title && note && title.y + title.height <= note.y).toBe(true);
    expect(note && names && note.y + note.height <= names.y).toBe(true);
  });

  test("Results gives the best time range in the host's clock times, never converted", async ({
    page,
  }) => {
    await page.goto(`./#${await encode(completeEvent())}`);

    await expect(
      page.getByRole('list', { name: 'Best times' }).getByRole('button').first(),
    ).toHaveAccessibleName('Friday, March 12, 9:00 AM to 10:00 AM, 2 of 2 free');
  });
});
