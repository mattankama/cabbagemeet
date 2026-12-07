import type { RosterIndex } from '../event/event';

/**
 * The screen a history entry names in `history.state` (ADR-0011). Every entry the app
 * writes names one, so screens that share one event link get their own entries, told
 * apart by this. An entry the browser made, with no state, shows the screen its event link
 * calls for.
 */
export type ScreenState =
  /** The create-event form, with no event link yet. */
  | { readonly screen: 'create' }
  /** The event page, for the event link in the URL. */
  | { readonly screen: 'event-page' }
  /** Availability entry, for the participant at that place on the roster. */
  | { readonly screen: 'entry'; readonly rosterIndex: RosterIndex }
  /** The handoff screen, for the event link in the URL. */
  | { readonly screen: 'handoff' }
  /** Results, for the complete event link in the URL. */
  | { readonly screen: 'results' };

/** The screens a history entry names with nothing more than their name. */
const NAMED_ONLY: readonly Exclude<ScreenState, { screen: 'entry' }>['screen'][] = [
  'create',
  'event-page',
  'handoff',
  'results',
];

/** The screen `state` names, or `undefined` when it names none the app knows. */
export function screenStateOf(state: unknown): ScreenState | undefined {
  if (typeof state !== 'object' || state === null) return undefined;
  const { screen, rosterIndex } = state as Record<string, unknown>;
  if (screen === 'entry' && Number.isInteger(rosterIndex)) {
    return { screen, rosterIndex: rosterIndex as RosterIndex };
  }
  const named = NAMED_ONLY.find((name) => name === screen);
  return named === undefined ? undefined : { screen: named };
}
