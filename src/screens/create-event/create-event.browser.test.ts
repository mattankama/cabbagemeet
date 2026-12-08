import '../../styles/index.css';
import { afterEach, describe, expect, test } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import type { Screen } from '../screen';
import { type CreateEventOptions, createEventScreen } from './create-event';

// The roster's fade (ADR-0006): a name field the host adds fades in over --motion-base,
// in Chromium, Firefox and WebKit. iOS Safari is checked in the Simulator (#27).

declare module 'vitest/browser' {
  interface BrowserCommands {
    /** Turns the page's reduced-motion preference on or off (vite.config.ts). */
    emulateReducedMotion: (reduce: boolean) => Promise<void>;
  }
}

let container: HTMLElement | undefined;
let screen: Screen | undefined;

afterEach(async () => {
  screen?.dispose();
  screen = undefined;
  container?.remove();
  container = undefined;
  await commands.emulateReducedMotion(false);
});

function render(options: CreateEventOptions = {}) {
  container = document.createElement('div');
  document.body.append(container);
  screen = createEventScreen(options);
  screen.render(container);
}

/** --motion-base, in milliseconds, as the page computes it. */
function motionBase(): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--motion-base');
  const match = /^\s*([\d.]+)(ms|s)\s*$/.exec(value);
  if (!match) throw new Error(`--motion-base is not a time: "${value}"`);
  return Number(match[1]) * (match[2] === 's' ? 1000 : 1);
}

/** A name field's roster item, found by the field's label ("Person 2"). */
function rosterItem(name: string): HTMLElement {
  const item = page.getByRole('textbox', { name }).element().closest('li');
  if (!item) throw new Error(`${name} has no roster item`);
  return item;
}

/** The opacity transitions running on `item`. */
const opacityTransitions = (item: Element) =>
  item
    .getAnimations()
    .filter(
      (animation): animation is CSSTransition =>
        animation instanceof CSSTransition && animation.transitionProperty === 'opacity',
    );

/** How a roster item looks at the moment it is added, before the next frame. */
interface AddedItem {
  readonly item: HTMLElement;
  readonly opacity: number;
  readonly transitions: readonly CSSTransition[];
  readonly inputFocused: boolean;
}

/** Clicks "Add a person" and reports the item it adds, read as soon as it is added. */
async function addPerson(): Promise<AddedItem> {
  const screenRoot = container;
  if (!screenRoot) throw new Error('No screen is rendered');
  const added = new Promise<AddedItem>((resolve) => {
    const observer = new MutationObserver((records) => {
      const item = records
        .flatMap((record) => [...record.addedNodes])
        .find((node) => node instanceof HTMLLIElement);
      if (!item) return;
      observer.disconnect();
      resolve({
        item,
        opacity: Number(getComputedStyle(item).opacity),
        transitions: opacityTransitions(item),
        inputFocused: document.activeElement === item.querySelector('input'),
      });
    });
    observer.observe(screenRoot, { childList: true, subtree: true });
  });
  await userEvent.click(page.getByRole('button', { name: 'Add a person' }));
  return added;
}

describe('a name field the host adds', () => {
  test('fades in over --motion-base, with its input focused', async () => {
    render();

    const added = await addPerson();

    expect(added.inputFocused).toBe(true);
    expect(added.opacity).toBe(0);
    expect(added.transitions).toHaveLength(1);
    const [fade] = added.transitions;
    expect(motionBase()).toBeGreaterThan(0);
    expect(fade?.effect?.getComputedTiming().duration).toBe(motionBase());
    await fade?.finished;
    expect(getComputedStyle(added.item).opacity).toBe('1');
    await expect.element(page.getByRole('textbox', { name: 'Person 3' })).toHaveFocus();
  });

  test('appears at once under reduced motion', async () => {
    await commands.emulateReducedMotion(true);
    expect(matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true);
    render();

    const added = await addPerson();

    expect(added.inputFocused).toBe(true);
    expect(added.transitions).toHaveLength(0);
    expect(added.opacity).toBe(1);
  });
});

test('the name fields the form starts with, as after Back, appear without a fade', async () => {
  render({
    form: {
      title: '',
      dates: [],
      timeWindow: { start: 9, end: 17 },
      names: ['Ana', 'Ben', 'Chloé'],
    },
  });

  for (const item of [rosterItem('Person 2'), rosterItem('Person 3')]) {
    expect(opacityTransitions(item)).toHaveLength(0);
    expect(getComputedStyle(item).opacity).toBe('1');
  }
});
