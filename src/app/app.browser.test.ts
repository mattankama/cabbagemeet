import { afterEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { v1Fixtures } from '../event-link/fixtures-v1';
import { startApp } from './app';

const clearHash = () => history.replaceState(null, '', location.pathname + location.search);

let stop: (() => void) | undefined;
let root: HTMLElement | undefined;

afterEach(() => {
  stop?.();
  root?.remove();
  clearHash();
});

function start(): HTMLElement {
  root = document.createElement('div');
  document.body.append(root);
  stop = startApp(root);
  return root;
}

const createEventHeading = page.getByRole('heading', { level: 1, name: 'Create an event' });
const brokenLinkHeading = page.getByRole('heading', {
  level: 1,
  name: 'This link is damaged or incomplete.',
});
const truncatedLink = `#${v1Fixtures.partlyAnswered.payload.slice(0, -6)}`;

test('an empty hash shows the create-event screen', async () => {
  clearHash();
  start();

  await expect.element(createEventHeading).toBeVisible();
});

test('a new hash disposes the current screen and renders the next one', async () => {
  clearHash();
  const app = start();
  await expect.element(createEventHeading).toBeVisible();

  location.hash = truncatedLink;
  await expect.element(brokenLinkHeading).toBeVisible();
  await expect.element(createEventHeading).not.toBeInTheDocument();
  expect(app.childElementCount).toBe(1);

  location.hash = '';
  await expect.element(createEventHeading).toBeVisible();
  await expect.element(brokenLinkHeading).not.toBeInTheDocument();
  expect(app.childElementCount).toBe(1);
});

test('stopping the app disposes its screen and ignores later hash changes', async () => {
  clearHash();
  const app = start();
  await expect.element(createEventHeading).toBeVisible();

  stop?.();
  stop = undefined;
  location.hash = truncatedLink;
  await new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));

  expect(app.childElementCount).toBe(0);
});
