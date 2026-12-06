import { afterEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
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
const placeholderHeading = page.getByRole('heading', { level: 1, name: 'Coming soon' });

test('an empty hash shows the create-event screen', async () => {
  clearHash();
  start();

  await expect.element(createEventHeading).toBeVisible();
});

test('a new hash disposes the current screen and renders the next one', async () => {
  clearHash();
  const app = start();
  await expect.element(createEventHeading).toBeVisible();

  location.hash = '#not-an-event-link-yet';
  await expect.element(placeholderHeading).toBeVisible();
  await expect.element(createEventHeading).not.toBeInTheDocument();
  expect(app.childElementCount).toBe(1);

  location.hash = '';
  await expect.element(createEventHeading).toBeVisible();
  await expect.element(placeholderHeading).not.toBeInTheDocument();
  expect(app.childElementCount).toBe(1);
});

test('stopping the app disposes its screen and ignores later hash changes', async () => {
  clearHash();
  const app = start();
  await expect.element(createEventHeading).toBeVisible();

  stop?.();
  stop = undefined;
  location.hash = '#not-an-event-link-yet';
  await new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));

  expect(app.childElementCount).toBe(0);
});
