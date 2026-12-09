import { afterEach, beforeEach, expect, test } from 'vitest';
import type { TabHistory } from './screen-history';
import { windowHistory } from './window-history';

// Each test pushes its own history entries before it goes back, so Back never leaves the
// test's frame: Browser Mode runs the tests in a frame that shares the page's history.

const clear = () => history.replaceState(null, '', location.pathname + location.search);

/** Resolves on the next `type` event on the window. */
const next = (type: 'popstate' | 'hashchange') =>
  new Promise((resolve) => window.addEventListener(type, resolve, { once: true }));

/** Gives any event still on its way time to come. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

let tab: TabHistory;
let moves: number;
let stop: () => void;

beforeEach(() => {
  clear();
  tab = windowHistory();
  moves = 0;
  stop = tab.onMove(() => moves++);
});

afterEach(() => {
  stop();
  clear();
});

test('reads the event link in the address and the history entry’s state', () => {
  history.replaceState({ screen: 'handoff' }, '', '#abc');

  expect(tab.current()).toEqual({ payload: 'abc', state: { screen: 'handoff' } });
});

test('pushes and replaces history entries, keeping the event link when given none', () => {
  tab.push({ screen: 'entry', rosterIndex: 2 }, 'abc');
  expect(location.hash).toBe('#abc');
  expect(history.state).toEqual({ screen: 'entry', rosterIndex: 2 });

  tab.push({ screen: 'handoff' });
  expect(tab.current()).toEqual({ payload: 'abc', state: { screen: 'handoff' } });

  tab.replace({ screen: 'event-page' }, 'xyz');
  expect(tab.current()).toEqual({ payload: 'xyz', state: { screen: 'event-page' } });
  expect(moves).toBe(0);
});

test('reports an event link opened in the tab once, though both popstate and hashchange come', async () => {
  location.hash = '#abc';
  await next('hashchange');
  await settle();

  expect(moves).toBe(1);
});

test('reports Back and Forward once each', async () => {
  tab.push({ screen: 'entry', rosterIndex: 1 });

  history.back();
  await next('popstate');
  await settle();
  expect(moves).toBe(1);

  history.forward();
  await next('popstate');
  await settle();
  expect(moves).toBe(2);
});

test('reports Back across event links once', async () => {
  tab.replace(null, 'one');
  tab.push({ screen: 'handoff' }, 'two');

  history.back();
  await next('popstate');
  await settle();

  expect(location.hash).toBe('#one');
  expect(moves).toBe(1);
});

test('goes back one entry on its own without reporting it, once the tab is there', async () => {
  tab.replace({ screen: 'event-page' }, 'one');
  tab.push({ screen: 'entry', rosterIndex: 1 });

  await tab.back();

  expect(tab.current()).toEqual({ payload: 'one', state: { screen: 'event-page' } });
  await settle();
  expect(moves).toBe(0);
});

test('goes back across event links on its own without reporting the hashchange either', async () => {
  tab.replace(null, 'one');
  tab.push({ screen: 'handoff' }, 'two');

  await tab.back();
  await settle();

  expect(location.hash).toBe('#one');
  expect(moves).toBe(0);
});

test('makes the whole event link, at the address the app is served from', () => {
  expect(tab.eventLink('abc')).toBe(`${location.origin}${location.pathname}#abc`);
});

test('stops reporting moves once asked', async () => {
  stop();

  location.hash = '#abc';
  await next('hashchange');
  await settle();

  expect(moves).toBe(0);
});
