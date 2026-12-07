import { expect, type Locator, type Page, test } from '@playwright/test';

// The create-event screen at the empty URL (spec #5, "create-event").

test.use({ locale: 'en-US', timezoneId: 'America/New_York' });

test('the bare CabbageMeet URL opens the create-event screen', async ({ page }) => {
  await page.goto('./');

  await expect(page.getByRole('heading', { level: 1, name: 'Create an event' })).toBeVisible();
});

test('the create-event screen is dark, in the system font, in the standard page column', async ({
  page,
}) => {
  await page.goto('./');

  const html = page.locator('html');
  await expect(html).toHaveCSS('color-scheme', 'dark');
  await expect(html).toHaveCSS('background-color', 'rgb(22, 22, 24)'); // --color-bg #161618
  await expect(html).toHaveCSS('color', 'rgb(245, 245, 247)'); // --color-text #f5f5f7

  const main = page.getByRole('main');
  // The system stack (no web font). Chromium reports BlinkMacSystemFont as "system-ui",
  // so only the stack's two ends are compared.
  await expect(main).toHaveCSS('font-family', /^-apple-system, .*, sans-serif$/);
  await expect(main).toHaveCSS('max-width', '760px');
});

test('an empty URL opens the form: Title, Dates, Times and People, in that order', async ({
  page,
}) => {
  await page.goto('./');

  const form = page.getByRole('main');
  await expect(form.getByRole('heading', { level: 2 })).toHaveText([
    'Title',
    'Dates',
    'Times',
    'People',
  ]);
  await expect(form.getByRole('textbox', { name: 'Title' })).toBeVisible();
  await expect(form.getByRole('grid')).toBeVisible();
  await expect(form.getByRole('combobox', { name: 'Start' })).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Your name' })).toBeVisible();
  await expect(form.getByRole('button', { name: 'Next: your availability' })).toBeVisible();
});

test('the time window starts at 9:00–17:00, on the hour, ending at midnight at the latest', async ({
  page,
}) => {
  await page.goto('./');

  const start = page.getByRole('combobox', { name: 'Start' });
  const end = page.getByRole('combobox', { name: 'End' });
  await expect(start.locator('option:checked')).toHaveText('9:00 AM');
  await expect(end.locator('option:checked')).toHaveText('5:00 PM');

  const startOptions = await start.locator('option').allTextContents();
  expect(startOptions).toHaveLength(24);
  expect(startOptions.slice(0, 2)).toEqual(['12:00 AM', '1:00 AM']);
  expect(startOptions.at(-1)).toBe('11:00 PM');

  const endOptions = await end.locator('option').allTextContents();
  expect(endOptions).toHaveLength(24);
  expect(endOptions[0]).toBe('1:00 AM');
  expect(endOptions.slice(-2)).toEqual(['11:00 PM', 'Midnight']);
});

test.describe('on a device set to 24-hour time', () => {
  test.use({ locale: 'en-GB' });

  test('the time window shows in the device time format', async ({ page }) => {
    await page.goto('./');

    const start = page.getByRole('combobox', { name: 'Start' });
    const end = page.getByRole('combobox', { name: 'End' });
    await expect(start.locator('option:checked')).toHaveText('09:00');
    await expect(end.locator('option:checked')).toHaveText('17:00');
    await expect(start.locator('option').first()).toHaveText('00:00');
    await expect(end.locator('option').last()).toHaveText('Midnight');
  });
});

/** A family emoji: three people joined by zero-width joiners, one character of 18 bytes. */
const family = ['👩', '👩', '👧'].join(String.fromCodePoint(0x200d));
/** A thumbs-up with a skin tone: one character of 8 bytes. */
const thumbsUp = `👍${String.fromCodePoint(0x1f3fd)}`;

/** Puts the caret in a text field, as a tap there would. Home doesn't move it in WebKit on macOS. */
async function placeCaret(field: Locator, offset: number) {
  await field.evaluate((input: HTMLInputElement, at) => input.setSelectionRange(at, at), offset);
}

test.describe('text fields stop at their byte limit without splitting a character', () => {
  const cases = [
    // [script, one character, how many the title takes (80 bytes), how many a name takes (32)]
    ['Latin', 'a', 80, 32],
    ['Hebrew', 'ש', 40, 16],
    ['Chinese', '中', 26, 10],
    ['emoji', family, 4, 1],
    ['emoji with a skin tone', thumbsUp, 10, 4],
  ] as const;

  for (const [script, character, titleFits, nameFits] of cases) {
    test(script, async ({ page }) => {
      await page.goto('./');
      const fields = [
        [page.getByRole('textbox', { name: 'Title' }), titleFits],
        [page.getByRole('textbox', { name: 'Your name' }), nameFits],
        [page.getByRole('textbox', { name: 'Person 2' }), nameFits],
      ] as const;

      for (const [field, fits] of fields) {
        await field.fill(character.repeat(fits + 1));
        await expect(field).toHaveValue(character.repeat(fits));
        await expect(field).toHaveAttribute('dir', 'auto');
      }
    });
  }

  test('typing into a full field changes nothing', async ({ page }) => {
    await page.goto('./');
    const title = page.getByRole('textbox', { name: 'Title' });
    await title.fill('a'.repeat(80));

    await title.pressSequentially('b');
    await placeCaret(title, 0);
    await title.pressSequentially('中');
    await expect(title).toHaveValue('a'.repeat(80));
  });

  test('text pasted into the middle is cut, not the text after it', async ({ page }) => {
    await page.goto('./');
    const title = page.getByRole('textbox', { name: 'Title' });
    await title.fill('a'.repeat(76));

    await placeCaret(title, 2);
    await page.keyboard.insertText('中中');
    await expect(title).toHaveValue(`aa中${'a'.repeat(74)}`);
  });
});

test('the calendar takes up to 14 dates from today onward and shows how many', async ({ page }) => {
  // 02:00 UTC on 7 December is still 6 December in New York, the device's time zone.
  await page.clock.setFixedTime(new Date('2026-12-07T02:00:00Z'));
  await page.goto('./');
  const dates = page.getByRole('region', { name: 'Dates' });
  const day = (name: string) => dates.getByRole('gridcell', { name });

  await expect(dates.getByText('0 of 14')).toBeVisible();
  await expect(day('Saturday, December 5, 2026')).toHaveAttribute('aria-disabled', 'true');
  for (let date = 6; date <= 19; date++) {
    await dates.getByRole('gridcell', { name: `December ${date}, 2026` }).click();
  }
  await expect(dates.getByText('14 of 14')).toBeVisible();
  await expect(day('Sunday, December 6, 2026')).toHaveAttribute('aria-selected', 'true');
  await expect(day('Sunday, December 20, 2026')).toHaveAttribute('aria-disabled', 'true');
});

test('"Add a person" adds name fields up to 20 names in all, then is disabled', async ({
  page,
}) => {
  await page.goto('./');
  const people = page.getByRole('region', { name: 'People' });
  const add = people.getByRole('button', { name: 'Add a person' });
  await expect(people.getByRole('textbox')).toHaveCount(2);

  await add.click();
  await expect(people.getByRole('textbox', { name: 'Person 3' })).toBeFocused();
  for (let names = 4; names <= 20; names++) await add.click();

  await expect(people.getByRole('textbox')).toHaveCount(20);
  await expect(people.getByRole('textbox', { name: 'Person 20' })).toBeVisible();
  await expect(add).toBeDisabled();

  await people.getByRole('button', { name: 'Remove person 20' }).click();
  await expect(people.getByRole('textbox')).toHaveCount(19);
  await expect(add).toBeEnabled();
});

test('other names can be removed, and "Your name" cannot', async ({ page }) => {
  await page.goto('./');
  const people = page.getByRole('region', { name: 'People' });
  await people.getByRole('button', { name: 'Add a person' }).click();
  await people.getByRole('button', { name: 'Add a person' }).click();
  await people.getByRole('textbox', { name: 'Your name' }).fill('Ana');
  await people.getByRole('textbox', { name: 'Person 2' }).fill('Ben');
  await people.getByRole('textbox', { name: 'Person 3' }).fill('Cy');
  await people.getByRole('textbox', { name: 'Person 4' }).fill('Dee');

  await people.getByRole('button', { name: 'Remove person 3' }).click();
  await expect.poll(() => values(people.getByRole('textbox'))).toEqual(['Ana', 'Ben', 'Dee']);
  await expect(people.getByRole('textbox', { name: 'Person 3' })).toHaveValue('Dee');
  await expect(people.getByRole('textbox', { name: 'Person 3' })).toBeFocused();

  await people.getByRole('button', { name: 'Remove person 3' }).click();
  await expect(people.getByRole('button', { name: 'Add a person' })).toBeFocused();
  await people.getByRole('button', { name: 'Remove person 2' }).click();
  await expect.poll(() => values(people.getByRole('textbox'))).toEqual(['Ana']);
  await expect(people.getByRole('button', { name: /^Remove/ })).toHaveCount(0);
});

/** The values of the text fields, in order. */
function values(fields: Locator): Promise<string[]> {
  return fields.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
}

test('a counter appears near the limit, showing how many more characters like the last one fit', async ({
  page,
}) => {
  await page.goto('./');
  const title = page.getByRole('textbox', { name: 'Title' });
  const name = page.getByRole('textbox', { name: 'Person 2' });

  // It appears once a quarter of the bytes or less is left: 20 of 80, 8 of 32.
  await title.fill('a'.repeat(59));
  await name.fill('a'.repeat(23));
  await expect(page.getByText(/ left$/)).toHaveCount(0);

  // Latin: a byte a letter.
  await title.fill('a'.repeat(60));
  await expect(page.getByText('20 left')).toBeVisible();
  await expect(title).toHaveAccessibleDescription('20 left');
  await title.fill('a'.repeat(80));
  await expect(title).toHaveAccessibleDescription('0 left');

  // Hebrew: 2 bytes a letter. 12 letters leave 8 bytes, room for 4 more.
  await name.fill('אבגדהוזחטיכל');
  await expect(name).toHaveAccessibleDescription('4 left');
  // Chinese: 3 bytes a character. 8 leave 8 bytes, room for 2 more; 10 leave 2, room for none.
  await name.fill('中'.repeat(8));
  await expect(name).toHaveAccessibleDescription('2 left');
  await name.fill('中'.repeat(10));
  await expect(name).toHaveAccessibleDescription('0 left');
  // Emoji: 4 bytes each. 6 leave 8 bytes, room for 2 more.
  await name.fill('🥬'.repeat(6));
  await expect(name).toHaveAccessibleDescription('2 left');
  // It goes by the last character typed.
  await name.fill(`${'中'.repeat(8)}a`);
  await expect(name).toHaveAccessibleDescription('7 left');

  await name.fill('');
  await expect(name).toHaveAccessibleDescription('');
  await expect(page.getByText(/ left$/)).toHaveCount(1);
});

test('under a field, nothing takes space until it shows a problem or a counter', async ({
  page,
}) => {
  await page.goto('./');
  const title = page.getByRole('textbox', { name: 'Title' });
  /** The space between the title field and the bottom of its section, in px. */
  const spaceBelow = async () => {
    const field = await title.boundingBox();
    const section = await page.getByRole('region', { name: 'Title' }).boundingBox();
    if (!field || !section) throw new Error('The title field or its section is missing');
    return Math.round(section.y + section.height - (field.y + field.height));
  };
  expect(await spaceBelow()).toBe(0);

  await title.fill('a'.repeat(60));
  await expect(page.getByText('20 left')).toBeVisible();
  expect(await spaceBelow()).toBeGreaterThan(0);

  await title.fill('');
  await expect(page.getByText(/ left$/)).toHaveCount(0);
  expect(await spaceBelow()).toBe(0);

  await page.getByRole('button', { name: 'Next: your availability' }).click();
  await expect(page.getByRole('region', { name: 'Title' }).getByText('Add a title.')).toBeVisible();
  expect(await spaceBelow()).toBeGreaterThan(0);

  await title.fill('Book club');
  await expect(page.getByText('Add a title.')).toHaveCount(0);
  expect(await spaceBelow()).toBe(0);
});

/** Every message the form can show for a problem. */
const problemMessages =
  /^(Add a title\.|Pick at least one date\.|End the time window after it starts\.|Add your name\.|Add a name or remove this field\.|Two people can't have the same name\.|Add at least one other person\.)$/;

/** Picks a date on the form's calendar, such as "December 20, 2026". */
async function pickDate(page: Page, date: string) {
  await page.getByRole('region', { name: 'Dates' }).getByRole('gridcell', { name: date }).click();
}

test.describe('"Next: your availability" shows every problem at once, next to its field', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-06T12:00:00-05:00'));
  });

  test('an empty form', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Next: your availability' }).click();

    const title = page.getByRole('textbox', { name: 'Title' });
    await expect(title).toHaveAccessibleDescription('Add a title.');
    await expect(title).toHaveAttribute('aria-invalid', 'true');
    await expect(
      page.getByRole('region', { name: 'Title' }).getByText('Add a title.'),
    ).toBeVisible();

    const dates = page.getByRole('region', { name: 'Dates' });
    await expect(dates.getByText('Pick at least one date.')).toBeVisible();
    await expect(dates.getByRole('grid')).toHaveAccessibleDescription(/^Pick at least one date\./);

    const people = page.getByRole('region', { name: 'People' });
    const yourName = people.getByRole('textbox', { name: 'Your name' });
    await expect(yourName).toHaveAccessibleDescription('Add your name.');
    await expect(yourName).toHaveAttribute('aria-invalid', 'true');
    const person2 = people.getByRole('textbox', { name: 'Person 2' });
    await expect(person2).toHaveAccessibleDescription('Add a name or remove this field.');
    await expect(person2).toHaveAttribute('aria-invalid', 'true');

    const times = page.getByRole('region', { name: 'Times' });
    await expect(times.getByRole('combobox', { name: 'End' })).toHaveAccessibleDescription('');
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(3);
    // Focus goes to the first problem.
    await expect(title).toBeFocused();
  });

  test('a time window that ends before it starts, or when it starts', async ({ page }) => {
    await page.goto('./');
    const start = page.getByRole('combobox', { name: 'Start' });
    const end = page.getByRole('combobox', { name: 'End' });
    const next = page.getByRole('button', { name: 'Next: your availability' });

    await start.selectOption({ label: '5:00 PM' });
    await end.selectOption({ label: '9:00 AM' });
    await next.click();
    await expect(end).toHaveAccessibleDescription('End the time window after it starts.');
    await expect(end).toHaveAttribute('aria-invalid', 'true');
    await expect(
      page.getByRole('region', { name: 'Times' }).getByText('End the time window after it starts.'),
    ).toBeVisible();

    await end.selectOption({ label: '5:00 PM' });
    await expect(end).toHaveAccessibleDescription('');
    await next.click();
    await expect(end).toHaveAccessibleDescription('End the time window after it starts.');

    await end.selectOption({ label: 'Midnight' });
    await next.click();
    await expect(end).toHaveAccessibleDescription('');
  });

  test('names that differ only in case, Unicode form or surrounding spaces', async ({ page }) => {
    await page.goto('./');
    const people = page.getByRole('region', { name: 'People' });
    const add = people.getByRole('button', { name: 'Add a person' });
    await add.click();
    await add.click();
    const acute = String.fromCodePoint(0x301);
    await people.getByRole('textbox', { name: 'Your name' }).fill('José');
    await people.getByRole('textbox', { name: 'Person 2' }).fill(`JOSE${acute}`);
    await people.getByRole('textbox', { name: 'Person 3' }).fill('Ben');
    await people.getByRole('textbox', { name: 'Person 4' }).fill('  josé ');
    await page.getByRole('button', { name: 'Next: your availability' }).click();

    const duplicate = "Two people can't have the same name.";
    await expect(people.getByRole('textbox', { name: 'Your name' })).toHaveAccessibleDescription(
      '',
    );
    await expect(people.getByRole('textbox', { name: 'Person 2' })).toHaveAccessibleDescription(
      duplicate,
    );
    await expect(people.getByRole('textbox', { name: 'Person 3' })).toHaveAccessibleDescription('');
    await expect(people.getByRole('textbox', { name: 'Person 4' })).toHaveAccessibleDescription(
      duplicate,
    );
    await expect(people.getByText(duplicate)).toHaveCount(2);
  });

  test('a roster with nobody else on it', async ({ page }) => {
    await page.goto('./');
    const people = page.getByRole('region', { name: 'People' });
    await people.getByRole('textbox', { name: 'Your name' }).fill('Ana');
    await people.getByRole('button', { name: 'Remove person 2' }).click();
    await page.getByRole('textbox', { name: 'Title' }).fill('Dinner');
    await pickDate(page, 'December 20, 2026');
    await page.getByRole('button', { name: 'Next: your availability' }).click();

    const add = people.getByRole('button', { name: 'Add a person' });
    await expect(add).toHaveAccessibleDescription('Add at least one other person.');
    await expect(people.getByText('Add at least one other person.')).toBeVisible();
    await expect(add).toBeFocused();
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
  });

  test('a message goes once its field changes', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Next: your availability' }).click();
    const title = page.getByRole('textbox', { name: 'Title' });
    const dates = page.getByRole('region', { name: 'Dates' });
    const yourName = page.getByRole('textbox', { name: 'Your name' });
    const person2 = page.getByRole('textbox', { name: 'Person 2' });
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(3);

    await title.fill('Dinner');
    await expect(title).toHaveAccessibleDescription('');
    await expect(title).not.toHaveAttribute('aria-invalid');
    await pickDate(page, 'December 20, 2026');
    await expect(dates.getByText('Pick at least one date.')).toHaveCount(0);
    await yourName.fill('Ana');
    await expect(yourName).toHaveAccessibleDescription('');
    await expect(person2).toHaveAccessibleDescription('Add a name or remove this field.');
    await person2.fill('Ben');
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
  });

  test('a valid form shows no problem', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('textbox', { name: 'Title' }).fill('Dinner');
    await pickDate(page, 'December 20, 2026');
    await page.getByRole('textbox', { name: 'Your name' }).fill('Ana');
    await page.getByRole('textbox', { name: 'Person 2' }).fill('Ben');
    await page.getByRole('button', { name: 'Next: your availability' }).click();

    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
    await expect(page.getByText(problemMessages)).toHaveCount(0);
  });
});
