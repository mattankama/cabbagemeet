import '../../styles/index.css';
import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { Response } from '../../event/event';
import { v1Fixtures } from '../../event-link/fixtures-v1';
import type { Screen } from '../screen';
import { availabilityEntryScreen } from './availability-entry';

// Submit hands the response over once. Only a submit that couldn't finish lets the
// participant submit again (#33): the app refuses one when the tab has moved, for instance.

let container: HTMLElement | undefined;
let screen: Screen | undefined;

afterEach(() => {
  screen?.dispose();
  screen = undefined;
  container?.remove();
  container = undefined;
});

/** Chloé's entry screen on the someResponses fixture, handing each submit to `onSubmit`. */
function render(onSubmit: (response: Response) => Promise<{ readonly ok: boolean }>) {
  container = document.createElement('div');
  document.body.append(container);
  screen = availabilityEntryScreen(v1Fixtures.someResponses.event, 2, { onSubmit });
  screen.render(container);
}

/** Presses Submit and, with no times marked, Submit anyway. */
async function submit() {
  await userEvent.click(page.getByRole('button', { name: 'Submit', exact: true }));
  await userEvent.click(page.getByRole('button', { name: 'Submit anyway' }));
}

test('hands the response over once, even if Submit is pressed again on the way', async () => {
  const calls: Response[] = [];
  render((response) => {
    calls.push(response);
    return new Promise(() => {});
  });

  await submit();
  await submit();

  expect(calls).toEqual([new Set()]);
});

test('lets the participant submit again when a submit couldn’t finish', async () => {
  let calls = 0;
  render(async () => ({ ok: ++calls > 1 }));

  await submit();
  await expect.poll(() => calls).toBe(1);
  await submit();

  await expect.poll(() => calls).toBe(2);
});

test('does nothing more once a submit has finished', async () => {
  let calls = 0;
  render(async () => {
    calls++;
    return { ok: true };
  });

  await submit();
  await expect.poll(() => calls).toBe(1);
  await submit();

  expect(calls).toBe(1);
});
