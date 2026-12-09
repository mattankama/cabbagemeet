import { describe, expect, test } from 'vitest';
import type { EventValue, Response, RosterIndex } from '../event/event';
import { decode } from '../event-link/event-link';
import { v1Fixtures } from '../event-link/fixtures-v1';
import { type MemoryHistory, memoryHistory } from './memory-history';
import { type ScreenValue, startScreenHistory } from './screen-history';

/** The create-event form, as a test hands it over: the screen history never reads it. */
interface Form {
  readonly title: string;
}

type Shown = ScreenValue<Form>;

/** The screen history started on `tab`, with the screens it shows, in order. */
function start(tab: MemoryHistory) {
  const queue: Shown[] = [];
  const waiting: ((screen: Shown) => void)[] = [];
  const stop = startScreenHistory<Form>(tab, (screen) => {
    const waiter = waiting.shift();
    if (waiter) waiter(screen);
    else queue.push(screen);
  });
  return {
    stop,
    /** Checks that no other screen shows, after giving any decode on its way time to finish. */
    async showsNothingMore() {
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(queue.map(({ screen }) => screen)).toEqual([]);
    },
    /** The next screen shown, waiting for it if it hasn't been yet. */
    next(): Promise<Shown> {
      const screen = queue.shift();
      return screen ? Promise.resolve(screen) : new Promise((resolve) => waiting.push(resolve));
    },
  };
}

/** `event` with `response` for the participant at `rosterIndex`, as a test expects it. */
function withResponse(event: EventValue, rosterIndex: RosterIndex, response: Response): EventValue {
  return {
    ...event,
    participants: event.participants.map((participant, i) =>
      i === rosterIndex ? { name: participant.name, response } : participant,
    ),
  };
}

/** The payload of `link`, an event link. */
const payloadOf = (link: string) => link.slice(link.indexOf('#') + 1);

/** `shown`, checked to be the screen named `screen`. */
function as<S extends Shown['screen']>(shown: Shown, screen: S): Extract<Shown, { screen: S }> {
  expect(shown.screen).toBe(screen);
  return shown as Extract<Shown, { screen: S }>;
}

describe('opening the site', () => {
  test('with no event link shows an empty create-event form', async () => {
    const app = start(memoryHistory());

    const create = as(await app.next(), 'create');
    expect(create.form).toBeUndefined();
  });

  test('with an event link shows its event page while participants are pending', async () => {
    const { payload, event } = v1Fixtures.someResponses;
    const app = start(memoryHistory(payload));

    const page = as(await app.next(), 'event-page');
    expect(page.event).toEqual(event);
  });

  test('with a complete event’s link shows Results, with the whole event link', async () => {
    const { payload, event } = v1Fixtures.complete;
    const app = start(memoryHistory(payload));

    const results = as(await app.next(), 'results');
    expect(results.event).toEqual(event);
    expect(results.link).toBe(`https://cabbagemeet.test/cabbagemeet/#${payload}`);
  });

  test.each([
    ['cut short', v1Fixtures.someResponses.payload.slice(0, -6), 'damaged'],
    ['from a newer version', `C${v1Fixtures.someResponses.payload.slice(1)}`, 'newer-version'],
  ] as const)('with an event link %s shows why it can’t be read', async (_, payload, reason) => {
    const app = start(memoryHistory(payload));

    expect(as(await app.next(), 'broken-link').reason).toBe(reason);
  });
});

describe('picking a name on the event page', () => {
  test('pushes the entry screen for that participant, at the same event link', async () => {
    const { payload, event } = v1Fixtures.someResponses;
    const tab = memoryHistory(payload);
    const app = start(tab);

    as(await app.next(), 'event-page').pick(2);

    const entry = as(await app.next(), 'entry');
    expect(entry.event).toEqual(event);
    expect(entry.rosterIndex).toBe(2);
    expect(tab.entries).toEqual([
      { payload, state: null },
      { payload, state: { screen: 'entry', rosterIndex: 2 } },
    ]);
  });

  test('and then Back returns to the event page', async () => {
    const { payload } = v1Fixtures.someResponses;
    const tab = memoryHistory(payload);
    const app = start(tab);
    as(await app.next(), 'event-page').pick(2);
    as(await app.next(), 'entry');

    tab.pressBack();

    as(await app.next(), 'event-page');
    expect(tab.index).toBe(0);
  });
});

describe('submitting a response', () => {
  /** The entry screen for Chloé, who is pending on the someResponses fixture. */
  async function chloesEntry() {
    const tab = memoryHistory(v1Fixtures.someResponses.payload);
    const app = start(tab);
    as(await app.next(), 'event-page').pick(2);
    return { tab, app, entry: as(await app.next(), 'entry') };
  }

  test('hands off the new event link, which holds the response', async () => {
    const { app, entry } = await chloesEntry();

    expect(await entry.submit(new Set([0, 1]))).toEqual({ ok: true });

    const handoff = as(await app.next(), 'handoff');
    const expected = withResponse(v1Fixtures.someResponses.event, 2, new Set([0, 1]));
    expect(handoff.event).toEqual(expected);
    expect(await decode(payloadOf(handoff.link))).toEqual({ ok: true, event: expected });
  });

  test('replaces the old event link in the tab’s history, so Back can’t reach it', async () => {
    const { tab, app, entry } = await chloesEntry();

    await entry.submit(new Set([0, 1]));
    const payload = payloadOf(as(await app.next(), 'handoff').link);

    expect(tab.entries).toEqual([
      { payload, state: { screen: 'event-page' } },
      { payload, state: { screen: 'handoff' } },
    ]);
    expect(tab.index).toBe(1);
  });

  test('and then Back from the handoff screen shows the event page with the response', async () => {
    const { tab, app, entry } = await chloesEntry();
    await entry.submit(new Set([0, 1]));
    as(await app.next(), 'handoff');

    tab.pressBack();

    const page = as(await app.next(), 'event-page');
    expect(page.event).toEqual(withResponse(v1Fixtures.someResponses.event, 2, new Set([0, 1])));
  });
});

describe('the last response', () => {
  /** The handoff screen after Chloé's response, the last one on the emptyResponse fixture. */
  async function lastHandoff() {
    const tab = memoryHistory(v1Fixtures.emptyResponse.payload);
    const app = start(tab);
    as(await app.next(), 'event-page').pick(2);
    await as(await app.next(), 'entry').submit(new Set([0]));
    return { tab, app, handoff: as(await app.next(), 'handoff') };
  }

  test('makes Results what the new event link calls for, so Back shows Results', async () => {
    const { tab, app, handoff } = await lastHandoff();
    const payload = payloadOf(handoff.link);
    expect(tab.entries[0]).toEqual({ payload, state: { screen: 'results' } });

    tab.pressBack();

    const results = as(await app.next(), 'results');
    expect(results.event).toEqual(handoff.event);
    expect(results.link).toBe(handoff.link);
  });

  test('offers See results, which shows Results after the handoff screen', async () => {
    const { tab, app, handoff } = await lastHandoff();

    handoff.seeResults();

    expect(as(await app.next(), 'results').link).toBe(handoff.link);
    expect(tab.entries.map(({ state }) => state)).toEqual([
      { screen: 'results' },
      { screen: 'handoff' },
      { screen: 'results' },
    ]);
  });

  test('and then Back from Results returns to the handoff screen', async () => {
    const { tab, app, handoff } = await lastHandoff();
    handoff.seeResults();
    as(await app.next(), 'results');

    tab.pressBack();

    expect(as(await app.next(), 'handoff').link).toBe(handoff.link);
  });
});

describe('the host’s first event link', () => {
  // Every participant is pending, the host too, as on a new event.
  const { event } = v1Fixtures.noResponsesYet;
  const form: Form = { title: 'Board games' };

  test('the form’s Next pushes the host’s entry screen, with no event link yet', async () => {
    const tab = memoryHistory();
    const app = start(tab);

    as(await app.next(), 'create').next(event, form);

    const entry = as(await app.next(), 'entry');
    expect(entry.event).toBe(event);
    expect(entry.rosterIndex).toBe(0);
    expect(tab.entries).toEqual([
      { payload: '', state: { screen: 'create' } },
      { payload: '', state: { screen: 'entry', rosterIndex: 0 } },
    ]);
  });

  test('Back from the host’s entry screen shows the form as they left it', async () => {
    const tab = memoryHistory();
    const app = start(tab);
    as(await app.next(), 'create').next(event, form);
    as(await app.next(), 'entry');

    tab.pressBack();

    expect(as(await app.next(), 'create').form).toBe(form);
  });

  test('and Forward shows the host’s entry screen again', async () => {
    const tab = memoryHistory();
    const app = start(tab);
    as(await app.next(), 'create').next(event, form);
    as(await app.next(), 'entry');
    tab.pressBack();
    as(await app.next(), 'create');

    tab.pressForward();

    expect(as(await app.next(), 'entry').event).toBe(event);
  });

  test('the host’s submit leaves no create-event form in the tab’s history', async () => {
    const tab = memoryHistory();
    const app = start(tab);
    as(await app.next(), 'create').next(event, form);

    await as(await app.next(), 'entry').submit(new Set([0]));

    const payload = payloadOf(as(await app.next(), 'handoff').link);
    expect(tab.entries).toEqual([
      { payload, state: { screen: 'event-page' } },
      { payload, state: { screen: 'handoff' } },
    ]);
  });

  test('once submitted, the form is no longer kept', async () => {
    const tab = memoryHistory();
    const app = start(tab);
    as(await app.next(), 'create').next(event, form);
    await as(await app.next(), 'entry').submit(new Set([0]));
    as(await app.next(), 'handoff');

    tab.open('');

    expect(as(await app.next(), 'create').form).toBeUndefined();
  });
});

describe('a reload', () => {
  /** A tab on the event link for `payload`, on a history entry that names `state`. */
  function tabOn(payload: string, state: unknown): MemoryHistory {
    const tab = memoryHistory(payload);
    tab.replace(state);
    return tab;
  }

  test('on the entry screen shows it again, for the same participant', async () => {
    const { payload, event } = v1Fixtures.someResponses;
    const app = start(tabOn(payload, { screen: 'entry', rosterIndex: 3 }));

    const entry = as(await app.next(), 'entry');
    expect(entry.event).toEqual(event);
    expect(entry.rosterIndex).toBe(3);
  });

  test.each([
    ['who has responded', 0],
    ['who isn’t on the roster', 9],
  ])('on an entry screen for someone %s shows the event page', async (_, rosterIndex) => {
    const app = start(tabOn(v1Fixtures.someResponses.payload, { screen: 'entry', rosterIndex }));

    as(await app.next(), 'event-page');
  });

  test('on the handoff screen shows it again', async () => {
    const { payload, event } = v1Fixtures.someResponses;
    const app = start(tabOn(payload, { screen: 'handoff' }));

    expect(as(await app.next(), 'handoff').event).toEqual(event);
  });

  test.each([
    ['the event page', { screen: 'event-page' }, 'event-page'],
    ['a screen the app doesn’t know', { screen: 'settings' }, 'event-page'],
    ['no screen', null, 'event-page'],
  ] as const)('on %s shows what the event link calls for', async (_, state, screen) => {
    const app = start(tabOn(v1Fixtures.someResponses.payload, state));

    as(await app.next(), screen);
  });

  test('on the host’s entry screen shows the form again, empty', async () => {
    const tab = memoryHistory();
    const first = start(tab);
    as(await first.next(), 'create').next(v1Fixtures.noResponsesYet.event, { title: 'Games' });
    as(await first.next(), 'entry');
    first.stop();

    const app = start(tab);

    expect(as(await app.next(), 'create').form).toBeUndefined();
  });

  test('then the form’s Next shows the host’s entry screen in place of the form', async () => {
    const tab = memoryHistory();
    const first = start(tab);
    as(await first.next(), 'create').next(v1Fixtures.noResponsesYet.event, { title: 'Games' });
    as(await first.next(), 'entry');
    first.stop();
    const app = start(tab);

    as(await app.next(), 'create').next(v1Fixtures.noResponsesYet.event, { title: 'Games' });

    as(await app.next(), 'entry');
    // Back still goes to the form's own history entry.
    expect(tab.entries).toEqual([
      { payload: '', state: { screen: 'create' } },
      { payload: '', state: { screen: 'entry', rosterIndex: 0 } },
    ]);
    expect(tab.index).toBe(1);
  });
});

describe('a submit that can’t finish', () => {
  async function chloesEntry() {
    const tab = memoryHistory(v1Fixtures.someResponses.payload);
    const app = start(tab);
    as(await app.next(), 'event-page').pick(2);
    return { tab, app, entry: as(await app.next(), 'entry') };
  }

  test('is refused once the tab has left the entry screen, and changes nothing', async () => {
    const { tab, app, entry } = await chloesEntry();
    tab.pressBack();
    as(await app.next(), 'event-page');
    const before = tab.entries;

    expect(await entry.submit(new Set([0]))).toEqual({ ok: false, reason: 'moved-away' });

    expect(tab.entries).toEqual(before);
    expect(tab.index).toBe(0);
    await app.showsNothingMore();
  });

  test('is refused when the tab moves while the response is encoded', async () => {
    const { tab, app, entry } = await chloesEntry();
    const before = tab.entries;

    const submitting = entry.submit(new Set([0]));
    tab.pressBack();

    expect(await submitting).toEqual({ ok: false, reason: 'moved-away' });
    as(await app.next(), 'event-page');
    expect(tab.entries).toEqual(before);
    await app.showsNothingMore();
  });

  test('is refused when the event link can’t hold the response, and Submit works again', async () => {
    const { tab, app, entry } = await chloesEntry();
    const before = tab.entries;

    expect(await entry.submit(new Set([999]))).toEqual({ ok: false, reason: 'unencodable' });
    expect(tab.entries).toEqual(before);

    expect(await entry.submit(new Set([0]))).toEqual({ ok: true });
    as(await app.next(), 'handoff');
  });

  test('is refused while an earlier submit from the same screen is under way', async () => {
    const { app, entry } = await chloesEntry();

    const first = entry.submit(new Set([0]));
    const second = entry.submit(new Set([1]));

    expect(await second).toEqual({ ok: false, reason: 'moved-away' });
    expect(await first).toEqual({ ok: true });
    expect(as(await app.next(), 'handoff').event.participants[2]?.response).toEqual(new Set([0]));
    await app.showsNothingMore();
  });
});

describe('a screen that has been replaced', () => {
  test('can’t pick a name', async () => {
    const tab = memoryHistory(v1Fixtures.someResponses.payload);
    const app = start(tab);
    const page = as(await app.next(), 'event-page');
    page.pick(2);
    as(await app.next(), 'entry');
    tab.pressBack();
    as(await app.next(), 'event-page');

    page.pick(3);

    expect(tab.entries).toHaveLength(2);
    expect(tab.index).toBe(0);
    await app.showsNothingMore();
  });

  test('can’t show Results twice', async () => {
    const tab = memoryHistory(v1Fixtures.complete.payload);
    tab.replace({ screen: 'handoff' });
    const app = start(tab);
    const handoff = as(await app.next(), 'handoff');

    handoff.seeResults();
    handoff.seeResults();

    as(await app.next(), 'results');
    expect(tab.entries).toHaveLength(2);
    await app.showsNothingMore();
  });

  test('can’t take the host to their entry screen twice', async () => {
    const tab = memoryHistory();
    const app = start(tab);
    const create = as(await app.next(), 'create');

    create.next(v1Fixtures.noResponsesYet.event, { title: 'Games' });
    create.next(v1Fixtures.noResponsesYet.event, { title: 'Games' });

    as(await app.next(), 'entry');
    expect(tab.entries).toHaveLength(2);
    await app.showsNothingMore();
  });
});

describe('moves in quick succession', () => {
  test('show only the screen for the latest', async () => {
    const tab = memoryHistory();
    const app = start(tab);
    as(await app.next(), 'create');

    tab.open(v1Fixtures.someResponses.payload);
    tab.open(v1Fixtures.complete.payload);

    as(await app.next(), 'results');
    await app.showsNothingMore();
  });
});

describe('stopping the screen history', () => {
  test('shows nothing more, even a screen on its way', async () => {
    const app = start(memoryHistory(v1Fixtures.someResponses.payload));

    app.stop();

    await app.showsNothingMore();
  });

  test('ignores later moves, and the moves of the screen that was showing', async () => {
    const tab = memoryHistory(v1Fixtures.someResponses.payload);
    const app = start(tab);
    const page = as(await app.next(), 'event-page');
    app.stop();

    tab.open(v1Fixtures.complete.payload);
    page.pick(2);

    expect(tab.entries.map(({ state }) => state)).toEqual([null, null]);
    await app.showsNothingMore();
  });
});
