import { expect, test } from '@playwright/test';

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
