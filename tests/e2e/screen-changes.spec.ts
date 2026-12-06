import { expect, type Page, test } from '@playwright/test';
import { v1Fixtures } from '../../src/event-link/fixtures-v1';

const { partlyAnswered, emptyResponse, complete, worstCase } = v1Fixtures;

/** Opens another link in the same tab, as pasting it into the address bar does. */
async function openInSameTab(page: Page, payload: string) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, payload);
}

const mainHeading = (page: Page) => page.getByRole('heading', { level: 1 });

test('a second event link opened in the same tab switches to that event', async ({ page }) => {
  await page.goto(`./#${partlyAnswered.payload}`);
  await expect(mainHeading(page)).toHaveText('Team lunch');

  await openInSameTab(page, emptyResponse.payload);

  await expect(mainHeading(page)).toHaveText('Coffee');
  const names = page.getByRole('list', { name: 'Pick your name' }).getByRole('button');
  await expect(names).toHaveText(['Chloé']);
  await expect(page.getByText('2 of 3 have responded', { exact: true })).toBeVisible();
  await expect(page.getByText('Team lunch')).toHaveCount(0);
});

test('when links change quickly, the latest one shows, however long the others take to read', async ({
  page,
}) => {
  // A slow phone: decompressing a link takes 400ms.
  await page.addInitScript(() => {
    const Native = DecompressionStream;
    globalThis.DecompressionStream = class {
      readonly writable: WritableStream<BufferSource>;
      readonly readable: ReadableStream<Uint8Array<ArrayBuffer>>;
      constructor(format: CompressionFormat) {
        const native = new Native(format);
        this.writable = native.writable;
        this.readable = native.readable.pipeThrough(
          new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
            transform: (chunk, controller) =>
              new Promise((resolve) => setTimeout(() => resolve(controller.enqueue(chunk)), 400)),
          }),
        );
      }
    };
  });
  await page.goto(`./#${partlyAnswered.payload}`);
  await expect(mainHeading(page)).toHaveText('Team lunch');

  // The worst-case link is compressed, so it takes longer to read than the next one.
  await page.evaluate(
    async ([slow, fast]) => {
      location.hash = slow;
      await new Promise((resolve) =>
        window.addEventListener('hashchange', resolve, { once: true }),
      );
      location.hash = fast;
    },
    [worstCase.payload, emptyResponse.payload] as const,
  );

  await expect(mainHeading(page)).toHaveText('Coffee');
  await page.waitForTimeout(800);
  await expect(mainHeading(page)).toHaveText('Coffee');
});

test('on every screen change, focus moves to the main heading and the document title follows', async ({
  page,
}) => {
  await page.goto(`./#${partlyAnswered.payload}`);
  await expect(page).toHaveTitle('Team lunch · CabbageMeet');

  await openInSameTab(page, emptyResponse.payload);
  await expect(mainHeading(page)).toHaveText('Coffee');
  await expect(mainHeading(page)).toBeFocused();
  await expect(page).toHaveTitle('Coffee · CabbageMeet');

  await openInSameTab(page, partlyAnswered.payload.slice(0, -6));
  await expect(mainHeading(page)).toHaveText('This link is damaged or incomplete.');
  await expect(mainHeading(page)).toBeFocused();
  await expect(page).toHaveTitle('CabbageMeet');

  await openInSameTab(page, complete.payload);
  await expect(mainHeading(page)).toHaveText('Book club');
  await expect(mainHeading(page)).toBeFocused();
  await expect(page).toHaveTitle('Book club · CabbageMeet');

  await openInSameTab(page, '');
  await expect(mainHeading(page)).toHaveText('Create an event');
  await expect(mainHeading(page)).toBeFocused();
  await expect(page).toHaveTitle('CabbageMeet');
});

/**
 * Opens another link in the same tab and watches every animation in the document, frame
 * by frame, until the new screen has been up for a moment. Each is "<what> <duration>ms".
 */
async function animationsWhileOpening(page: Page, payload: string): Promise<string[]> {
  return page.evaluate(async (hash) => {
    const seen = new Set<string>();
    let watching = true;
    const watch = () => {
      for (const animation of document.getAnimations()) {
        const effect = animation.effect as KeyframeEffect | null;
        const what = effect?.pseudoElement ?? effect?.target?.nodeName ?? '?';
        seen.add(`${what} ${Number(effect?.getComputedTiming().duration ?? 0)}ms`);
      }
      if (watching) requestAnimationFrame(watch);
    };
    watch();
    location.hash = hash;
    await new Promise((resolve) => setTimeout(resolve, 800));
    watching = false;
    return [...seen];
  }, payload);
}

test('a screen change plays a View Transition timed by the motion tokens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`./#${partlyAnswered.payload}`);
  await expect(mainHeading(page)).toHaveText('Team lunch');

  const animations = await animationsWhileOpening(page, emptyResponse.payload);

  await expect(mainHeading(page)).toHaveText('Coffee');
  // --motion-slow is 320ms.
  expect(animations).toContain('::view-transition-old(root) 320ms');
  expect(animations).toContain('::view-transition-new(root) 320ms');
});

test('under reduced motion, a screen change is instant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`./#${partlyAnswered.payload}`);
  await expect(mainHeading(page)).toHaveText('Team lunch');

  const animations = await animationsWhileOpening(page, emptyResponse.payload);

  await expect(mainHeading(page)).toHaveText('Coffee');
  expect(animations).toEqual([]);
});
