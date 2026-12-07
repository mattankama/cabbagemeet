import type { RosterIndex } from '../event/event';

/**
 * The screen a history entry names in `history.state` (ADR-0011). Screens that share one
 * event link get their own history entries, told apart by this. An entry without one shows
 * the screen its event link calls for.
 */
export type ScreenState =
  /** Availability entry, for the participant at that place on the roster. */
  | { readonly screen: 'entry'; readonly rosterIndex: RosterIndex }
  /** The handoff screen, for the event link in the URL. */
  | { readonly screen: 'handoff' };

/** The screen `state` names, or `undefined` when it names none the app knows. */
export function screenStateOf(state: unknown): ScreenState | undefined {
  if (typeof state !== 'object' || state === null) return undefined;
  const { screen, rosterIndex } = state as Record<string, unknown>;
  if (screen === 'entry' && Number.isInteger(rosterIndex)) {
    return { screen, rosterIndex: rosterIndex as RosterIndex };
  }
  if (screen === 'handoff') return { screen };
  return undefined;
}
