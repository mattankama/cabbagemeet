import { expect, test } from '@playwright/test';

test('loading CabbageMeet makes no request outside its own origin', async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? '').origin;
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  // Record a request to anywhere else, but never let it leave the machine.
  await page.route(
    (url) => url.origin !== origin,
    (route) => route.abort(),
  );

  await page.goto('./', { waitUntil: 'networkidle' });

  expect(requests.some((url) => url.startsWith(`${origin}/cabbagemeet/assets/`))).toBe(true);
  expect(
    requests.filter((url) => !url.startsWith('data:') && new URL(url).origin !== origin),
  ).toEqual([]);
});
