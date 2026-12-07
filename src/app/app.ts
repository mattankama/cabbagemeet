import { type EventValue, isComplete, type Response, submitResponse } from '../event/event';
import { decode, encode } from '../event-link/event-link';
import { availabilityEntryScreen } from '../screens/availability-entry/availability-entry';
import { brokenLinkScreen } from '../screens/broken-link/broken-link';
import { type CreateEventForm, createEventScreen } from '../screens/create-event/create-event';
import { eventPageScreen } from '../screens/event-page/event-page';
import { handoffScreen } from '../screens/handoff/handoff';
import { resultsScreen } from '../screens/results/results';
import { createScreenChanges, type View } from './screen-changes';
import { type ScreenState, screenStateOf } from './screen-state';

/** Where the app is in the tab's history: the event link in the hash, and the screen state. */
const here = () => `${location.hash}\n${JSON.stringify(history.state)}`;

/** The host's place on the roster: first, the name the create-event form calls "Your name". */
const HOST = 0;

/** The whole event link for `payload`, at the address the app is served from. */
const eventLink = (payload: string) => `${location.origin}${location.pathname}#${payload}`;

/**
 * Mounts CabbageMeet into `root`: shows the screen for the event link in the hash and the
 * screen named in `history.state` (ADR-0011), and changes it whenever either changes.
 * Returns a function that stops the app.
 */
export function startApp(root: HTMLElement): () => void {
  const screens = createScreenChanges(root);
  let stopped = false;
  /** Counts the times the app has gone to show a view, so only the latest one shows. */
  let requests = 0;
  /** Where in the tab's history the latest view is for. */
  let shownFor: string | undefined;
  /** Set while submitting: called on the `popstate` of going back one entry, which isn't shown. */
  let onBackUnshown: (() => void) | undefined;
  /**
   * The host's new event, and the create-event form as they left it, from "Next: your
   * availability" until they submit. Kept in memory only (ADR-0001): a reload loses it.
   */
  let hostDraft: { readonly event: EventValue; readonly form: CreateEventForm } | undefined;

  /** Shows `view` at once, for where the tab's history is now, in place of any view on its way. */
  const showNow = (view: View) => {
    requests++;
    shownFor = here();
    screens.show(view);
  };

  /** Goes back one entry in the tab's history without showing its screen. */
  const goBackUnshown = () =>
    new Promise<void>((resolve) => {
      onBackUnshown = resolve;
      history.back();
    });

  /**
   * Submits `response` for the participant at `participant` and hands off the new event
   * link (ADR-0011). The app goes back one entry, to the event page or, for the host, the
   * create-event form, without showing it; replaces that entry with the event page of the
   * new event link; and pushes the handoff screen, which drops the entry screen from the
   * forward history. So Back from the handoff screen shows the new event link, and neither
   * the old one nor the create-event form is left in the tab's history.
   */
  const submit = async (event: EventValue, participant: number, response: Response) => {
    // Only from the entry screen it was given on, and only while the tab stays there.
    const entry = screenStateOf(history.state);
    if (entry?.screen !== 'entry' || entry.participant !== participant) return;
    const submitted = submitResponse(event, participant, response);
    if (!submitted.ok) return;
    const at = here();
    const payload = await encode(submitted.event);
    if (stopped || here() !== at) return;

    await goBackUnshown();
    if (stopped) return;
    const link = eventLink(payload);
    history.replaceState(null, '', link);
    // The host's event has its event link now, in place of the form's entry.
    if (event === hostDraft?.event) hostDraft = undefined;
    const state: ScreenState = { screen: 'handoff' };
    history.pushState(state, '', link);
    showNow(handoffView(submitted.event, link));
  };

  /** Pushes the entry screen for the pending participant at `participant`. The URL stays as it is. */
  const pushEntry = (event: EventValue, participant: number) => {
    const state: ScreenState = { screen: 'entry', participant };
    history.pushState(state, '');
    showNow(entryView(event, participant));
  };

  /** The entry screen, for the pending participant at `participant` on the roster. */
  const entryView = (event: EventValue, participant: number): View => ({
    screen: availabilityEntryScreen(event, participant, {
      onSubmit: (response) => void submit(event, participant, response),
    }),
    eventTitle: event.title,
  });

  /**
   * Pushes what the event link calls for, after the handoff screen of a complete event:
   * Results. The new entry names no screen, so Back returns to the handoff screen, and a
   * reload shows Results again. `link` is the whole event link, which stays as it is.
   */
  const pushSeeResults = (event: EventValue, link: string) => {
    // Only from the handoff screen, and only once.
    if (screenStateOf(history.state)?.screen !== 'handoff') return;
    history.pushState(null, '');
    showNow(linkView(event, link));
  };

  /** The handoff screen, for the event that `link` holds. */
  const handoffView = (event: EventValue, link: string): View => ({
    screen: handoffScreen(event, link, { onSeeResults: () => pushSeeResults(event, link) }),
    eventTitle: event.title,
  });

  /**
   * What an event link calls for: Results once the event is complete, else the event page.
   * `link` is the whole event link.
   */
  const linkView = (event: EventValue, link: string): View => ({
    screen: isComplete(event)
      ? resultsScreen(event, link)
      : eventPageScreen(event, { onPick: ({ index }) => pushEntry(event, index) }),
    eventTitle: event.title,
  });

  /**
   * The create-event form, as the host left it if they've been past it. "Next: your
   * availability" pushes the entry screen for the host, with no event link yet.
   */
  const createView = (): View => ({
    screen: createEventScreen({
      form: hostDraft?.form,
      onNext: (event, form) => {
        hostDraft = { event, form };
        // The form's own history entry names no screen.
        if (screenStateOf(history.state) === undefined) return pushEntry(event, HOST);
        // This one is the host's entry screen, which showed the form after a reload: it
        // shows the entry screen again in place, so Back still goes to the form's own entry.
        const state: ScreenState = { screen: 'entry', participant: HOST };
        history.replaceState(state, '');
        showNow(entryView(event, HOST));
      },
    }),
  });

  /**
   * What the event link in the hash calls for: an empty hash starts a new event, a link that
   * can't be read shows why, a complete event opens Results, and any other the event page.
   * A history entry that names a screen shows that screen for the link's event instead, if
   * it still fits the event. With no event link yet, the host's entry screen shows only while
   * its event is in memory: after a reload, it's the create-event form again, empty.
   */
  const viewFor = async (hash: string, state: ScreenState | undefined): Promise<View> => {
    const payload = hash.replace(/^#/, '');
    if (payload === '') {
      if (state?.screen === 'entry' && state.participant === HOST && hostDraft) {
        return entryView(hostDraft.event, HOST);
      }
      return createView();
    }
    const decoded = await decode(payload);
    if (!decoded.ok) return { screen: brokenLinkScreen(decoded.reason) };
    const { event } = decoded;
    if (state?.screen === 'entry' && event.participants[state.participant]?.response === null) {
      return entryView(event, state.participant);
    }
    if (state?.screen === 'handoff') return handoffView(event, eventLink(payload));
    return linkView(event, eventLink(payload));
  };

  /**
   * Shows the view for where the tab's history is now. A new hash fires both `popstate` and
   * `hashchange`, so the second finds the view already on its way and does nothing.
   */
  const showViewForHere = async () => {
    if (here() === shownFor) return;
    shownFor = here();
    const request = ++requests;
    const view = await viewFor(location.hash, screenStateOf(history.state));
    if (!stopped && request === requests) screens.show(view);
  };

  const onPopState = () => {
    const backUnshown = onBackUnshown;
    onBackUnshown = undefined;
    if (backUnshown) backUnshown();
    else void showViewForHere();
  };

  void showViewForHere();
  window.addEventListener('popstate', onPopState);
  window.addEventListener('hashchange', showViewForHere);

  return () => {
    stopped = true;
    window.removeEventListener('popstate', onPopState);
    window.removeEventListener('hashchange', showViewForHere);
    screens.stop();
  };
}
