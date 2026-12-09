/**
 * The screen history (ADR-0011): which screen the tab shows, from the event link in its
 * address and the screen its history entry names, and every move from one screen to the
 * next. It reaches the tab's history only through `TabHistory`, the history seam, so it runs
 * in Node against an in-memory history as well as in the browser.
 */

import {
  type EventValue,
  HOST,
  isComplete,
  isPending,
  type Response,
  type RosterIndex,
  type SubmitResponseResult,
  submitResponse,
} from '../event/event';
import { type DecodeResult, decode, encode } from '../event-link/event-link';
import { type ScreenState, screenStateOf } from './screen-state';

/** One entry in the tab's history: the event link's payload (empty for none) and its state. */
export interface HistoryEntry {
  readonly payload: string;
  readonly state: unknown;
}

/** The tab's history and address, as the screen history sees them: the history seam. */
export interface TabHistory {
  /** The entry the tab is on. */
  current(): HistoryEntry;
  /**
   * Adds an entry after the current one and goes to it, dropping any forward entries. With
   * no `payload`, the new entry keeps the current entry's event link.
   */
  push(state: unknown, payload?: string): void;
  /** Replaces the current entry. With no `payload`, it keeps the current entry's event link. */
  replace(state: unknown, payload?: string): void;
  /** Goes back one entry, and resolves once the tab is there. It isn't reported to `onMove`. */
  back(): Promise<void>;
  /**
   * Calls `listener` once each time the tab moves to another entry on its own: Back, Forward,
   * or an event link opened in the tab. Returns a function that stops the calls.
   */
  onMove(listener: () => void): () => void;
  /** The whole event link for `payload`, at the address the app is served from. */
  eventLink(payload: string): string;
}

/** Why an event link can't be read. */
export type BrokenLinkReason = Extract<DecodeResult, { ok: false }>['reason'];

/** Whether a submitted response was handed off, or why not. */
export type SubmitResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      /**
       * `moved-away`: the tab has left the entry screen, or is leaving it with an earlier
       * submit. `unencodable`: an event link can't hold the response. Otherwise, why the
       * event refuses it.
       */
      readonly reason:
        | 'moved-away'
        | 'unencodable'
        | Extract<SubmitResponseResult, { ok: false }>['reason'];
    };

/**
 * A screen to show, with the moves that only it can make. A move does nothing once the tab
 * is no longer on that screen: another screen has replaced it, or the tab is on its way to
 * another one.
 */
export type ScreenValue<Form> =
  | {
      readonly screen: 'create';
      /** The create-event form as the host left it, if they've been past it. */
      readonly form: Form | undefined;
      /**
       * Takes the host's new event, and the form as they filled it in, to the host's entry
       * screen, still with no event link. Until they submit, Back returns to the form with
       * its fields kept.
       */
      next(event: EventValue, form: Form): void;
    }
  | {
      readonly screen: 'event-page';
      readonly event: EventValue;
      /** Picks the pending participant at `rosterIndex`: their entry screen goes after this one. */
      pick(rosterIndex: RosterIndex): void;
    }
  | {
      readonly screen: 'entry';
      readonly event: EventValue;
      readonly rosterIndex: RosterIndex;
      /**
       * Submits `response` and hands off the new event link (ADR-0011). The tab goes back one
       * entry without showing it, replaces it with the new event link's own screen, and
       * pushes the handoff screen, so Back can never reach the old event link. Never rejects.
       */
      submit(response: Response): Promise<SubmitResult>;
    }
  | {
      readonly screen: 'handoff';
      readonly event: EventValue;
      /** The whole event link to hand off. */
      readonly link: string;
      /** Shows what the event link calls for after the handoff screen: Results, once complete. */
      seeResults(): void;
    }
  | {
      readonly screen: 'results';
      readonly event: EventValue;
      /** The whole event link, to send back to the host. */
      readonly link: string;
    }
  | { readonly screen: 'broken-link'; readonly reason: BrokenLinkReason };

/** The screen value named `S`. */
type ScreenNamed<Form, S extends ScreenValue<Form>['screen']> = Extract<
  ScreenValue<Form>,
  { screen: S }
>;

const refused = (reason: Extract<SubmitResult, { ok: false }>['reason']): SubmitResult => ({
  ok: false,
  reason,
});

/**
 * Starts the screen history on `tab`: calls `show` with the screen for where the tab is,
 * and again after each move, whether a screen made it or the tab moved on its own. `Form` is
 * the create-event form, which the screen history keeps for the host without reading it.
 * Returns a function that stops it: nothing shows after that, and no move does anything.
 */
export function startScreenHistory<Form>(
  tab: TabHistory,
  show: (screen: ScreenValue<Form>) => void,
): () => void {
  let stopped = false;
  /** Counts the times a screen has been asked for, so only the latest one shows. */
  let requests = 0;
  /** The screen showing, while the tab is on it: the only one whose moves do anything. */
  let current: ScreenValue<Form> | undefined;
  /**
   * The host's new event, and the create-event form as they left it, from the form's Next
   * until they submit. Kept in memory only (ADR-0001): a reload loses it.
   */
  let hostDraft: { readonly event: EventValue; readonly form: Form } | undefined;

  /** Shows `screen` at once, for where the tab is now, in place of any screen on its way. */
  const showNow = (screen: ScreenValue<Form>) => {
    requests++;
    current = screen;
    show(screen);
  };

  /** The history entry for an event link's own screen: Results or the event page. */
  const linkState = (event: EventValue): ScreenState => ({
    screen: isComplete(event) ? 'results' : 'event-page',
  });

  /** The entry screen, for the pending participant at `rosterIndex`. */
  const entryScreen = (event: EventValue, rosterIndex: RosterIndex) => {
    const screen: ScreenNamed<Form, 'entry'> = {
      screen: 'entry',
      event,
      rosterIndex,
      async submit(response) {
        if (current !== screen) return refused('moved-away');
        const submitted = submitResponse(event, rosterIndex, response);
        if (!submitted.ok) return refused(submitted.reason);
        // The entry screen is on its way out: it makes no other move while this one lasts.
        current = undefined;
        const at = requests;
        let payload: string;
        try {
          payload = await encode(submitted.event);
        } catch {
          if (!stopped && requests === at) current = screen;
          return refused('unencodable');
        }
        if (stopped || requests !== at) return refused('moved-away');

        await tab.back();
        if (stopped) return refused('moved-away');
        tab.replace(linkState(submitted.event), payload);
        // The host's event has its event link now, in place of the form's history entry.
        if (event === hostDraft?.event) hostDraft = undefined;
        const state: ScreenState = { screen: 'handoff' };
        tab.push(state, payload);
        showNow(handoffScreen(submitted.event, payload));
        return { ok: true };
      },
    };
    return screen;
  };

  /** The handoff screen, for the event that the event link for `payload` holds. */
  const handoffScreen = (event: EventValue, payload: string) => {
    const screen: ScreenNamed<Form, 'handoff'> = {
      screen: 'handoff',
      event,
      link: tab.eventLink(payload),
      seeResults() {
        if (current !== screen) return;
        tab.push(linkState(event));
        showNow(linkScreen(event, payload));
      },
    };
    return screen;
  };

  /** The event page, for the event that the event link holds. */
  const eventPage = (event: EventValue) => {
    const screen: ScreenNamed<Form, 'event-page'> = {
      screen: 'event-page',
      event,
      pick(rosterIndex) {
        if (current !== screen) return;
        // The URL stays as it is: the entry screen is named in the history entry alone.
        const state: ScreenState = { screen: 'entry', rosterIndex };
        tab.push(state);
        showNow(entryScreen(event, rosterIndex));
      },
    };
    return screen;
  };

  /** What an event link calls for: Results once the event is complete, else the event page. */
  const linkScreen = (event: EventValue, payload: string): ScreenValue<Form> =>
    isComplete(event)
      ? { screen: 'results', event, link: tab.eventLink(payload) }
      : eventPage(event);

  /** The create-event form, as the host left it if they've been past it. */
  const createScreen = () => {
    const screen: ScreenNamed<Form, 'create'> = {
      screen: 'create',
      form: hostDraft?.form,
      next(event, form) {
        if (current !== screen) return;
        hostDraft = { event, form };
        const state: ScreenState = { screen: 'entry', rosterIndex: HOST };
        if (screenStateOf(tab.current().state)?.screen === 'entry') {
          // The host's entry screen showed the form after a reload: it shows the entry
          // screen again in place, so Back still goes to the form's own history entry.
          tab.replace(state);
        } else {
          // The form's own history entry is named, and the host's entry screen goes after it.
          const named: ScreenState = { screen: 'create' };
          tab.replace(named);
          tab.push(state);
        }
        showNow(entryScreen(event, HOST));
      },
    };
    return screen;
  };

  /**
   * The screen for where the tab is. An empty event link starts a new event; a link that
   * can't be read shows why. A history entry that names the entry screen or the handoff
   * screen shows that screen, if it still fits the link's event; any other shows what the
   * link calls for. With no event link yet, the host's entry screen shows only while its
   * event is kept: after a reload, it's the create-event form again, empty.
   */
  const screenForHere = async (): Promise<ScreenValue<Form>> => {
    const { payload, state: entryState } = tab.current();
    const state = screenStateOf(entryState);
    if (payload === '') {
      if (state?.screen === 'entry' && state.rosterIndex === HOST && hostDraft) {
        return entryScreen(hostDraft.event, HOST);
      }
      return createScreen();
    }
    const decoded = await decode(payload);
    if (!decoded.ok) return { screen: 'broken-link', reason: decoded.reason };
    const { event } = decoded;
    if (state?.screen === 'entry' && isPending(event, state.rosterIndex)) {
      return entryScreen(event, state.rosterIndex);
    }
    if (state?.screen === 'handoff') return handoffScreen(event, payload);
    return linkScreen(event, payload);
  };

  /** Shows the screen for where the tab is now, unless another is asked for meanwhile. */
  const showForHere = async () => {
    current = undefined;
    const request = ++requests;
    const screen = await screenForHere();
    if (!stopped && request === requests) showNow(screen);
  };

  void showForHere();
  const stopMoves = tab.onMove(() => void showForHere());
  return () => {
    stopped = true;
    current = undefined;
    stopMoves();
  };
}
