import { expect, test } from '@playwright/test';

test.describe('the link preview', () => {
  // A chat app's link preview reads the HTML without running scripts.
  test.use({ javaScriptEnabled: false });

  test('is fixed: CabbageMeet, its description and no image', async ({ page }) => {
    await page.goto('./#an-event-link');
    const description = "Find a time to meet: add when you're free, then pass the link on.";

    await expect(page).toHaveTitle('CabbageMeet');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', description);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'CabbageMeet',
    );
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      'content',
      description,
    );
    await expect(page.locator('meta[property="og:image"], meta[name="twitter:image"]')).toHaveCount(
      0,
    );
  });
});

test('the favicon is an SVG served with the site', async ({ page, request }) => {
  await page.goto('./');

  const href = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(href).toMatch(/^\/cabbagemeet\/.+\.svg$/);
  const icon = await request.get(href ?? '');
  expect(icon.status()).toBe(200);
  expect(icon.headers()['content-type']).toContain('image/svg+xml');
});

test('there is no service worker', async ({ page }) => {
  await page.goto('./', { waitUntil: 'networkidle' });

  const registrations = await page.evaluate(async () =>
    navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0,
  );
  expect(registrations).toBe(0);
});

test('the 404 page is dark, self-contained and links back to CabbageMeet', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.goto('404.html');

  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(22, 22, 24)'); // --color-bg
  expect(requests).toEqual([page.url()]);

  await page.getByRole('link', { name: 'Go to CabbageMeet' }).click();
  await expect(page).toHaveURL(/\/cabbagemeet\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Create an event' })).toBeVisible();
});
