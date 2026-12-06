/**
 * The event: what the group is finding a time for, with its roster and every response so
 * far. Pure, with no DOM (ADR-0003). See GLOSSARY.md for the words.
 */

import { utf8Length } from './byte-limit';

export { type FittedText, fitToByteLimit } from './byte-limit';

/** The most UTF-8 bytes a title may take. */
export const TITLE_MAX_BYTES = 80;

/** The most UTF-8 bytes a participant's name may take, once trimmed. */
export const NAME_MAX_BYTES = 32;

/** A calendar date in the host's calendar, as `YYYY-MM-DD`. */
export type IsoDate = string;

/** The start and end hour every one of the event's dates shares. `end` may be 24 (midnight). */
export interface TimeWindow {
  readonly start: number;
  readonly end: number;
}

/**
 * A slot's place in the event: `dateIndex * slotsPerDate + slotInDate`, where `dateIndex`
 * counts the event's dates in order and `slotInDate` counts 30-minute slots from the start
 * of the time window.
 */
export type SlotIndex = number;

/** The slots one participant marked free. It may be empty. */
export type Response = ReadonlySet<SlotIndex>;

/** A participant on the roster, with their response, or `null` while they're pending. */
export interface Participant {
  readonly name: string;
  readonly response: Response | null;
}

/**
 * The event value. Named so it doesn't hide the DOM's `Event` in modules that import it.
 * The roster is `participants` in order, with the host first.
 */
export interface EventValue {
  readonly title: string;
  /** The host's time zone, by its IANA name. */
  readonly timeZone: string;
  /** In date order. */
  readonly dates: readonly IsoDate[];
  readonly timeWindow: TimeWindow;
  readonly participants: readonly Participant[];
}

/** What the create-event form hands over: the fields as typed and picked. */
export interface EventDraft {
  readonly title: string;
  readonly timeZone: string;
  /** In any order. */
  readonly dates: readonly IsoDate[];
  readonly timeWindow: TimeWindow;
  /** As typed, with the host's name first. */
  readonly names: readonly string[];
}

/** Something wrong with one field of an event, for the form to show next to that field. */
export type EventProblem =
  | { readonly field: 'title'; readonly kind: 'blank' | 'too-long' }
  /** `index` is the name's place on the roster: 0 is the host's name. */
  | {
      readonly field: 'name';
      readonly index: number;
      /** A duplicate is reported against every copy after the first. */
      readonly kind: 'blank' | 'too-long' | 'duplicate';
    };

export type CreateEventResult =
  | { readonly ok: true; readonly event: EventValue }
  | { readonly ok: false; readonly problems: readonly EventProblem[] };

/**
 * Builds a new event from the create-event form's draft, with every participant pending,
 * or returns every problem with it. `today` is the host's local date.
 */
export function createEvent(draft: EventDraft, today: IsoDate): CreateEventResult {
  void today;
  const event: EventValue = {
    title: draft.title.trim(),
    timeZone: draft.timeZone,
    dates: [...draft.dates].sort(),
    timeWindow: draft.timeWindow,
    participants: draft.names.map((name) => ({ name: name.trim(), response: null })),
  };
  const problems = findProblems(event);
  return problems.length === 0 ? { ok: true, event } : { ok: false, problems };
}

/** Two names are the same participant when they differ only in spaces, Unicode form or case. */
function nameKey(name: string): string {
  return name.trim().normalize('NFC').toLowerCase();
}

function findProblems(event: EventValue): EventProblem[] {
  const problems: EventProblem[] = [];
  if (event.title.trim() === '') problems.push({ field: 'title', kind: 'blank' });
  else if (utf8Length(event.title) > TITLE_MAX_BYTES) {
    problems.push({ field: 'title', kind: 'too-long' });
  }
  const namesSeen = new Set<string>();
  event.participants.forEach(({ name }, index) => {
    const trimmed = name.trim();
    if (trimmed === '') problems.push({ field: 'name', index, kind: 'blank' });
    else if (utf8Length(trimmed) > NAME_MAX_BYTES) {
      problems.push({ field: 'name', index, kind: 'too-long' });
    } else if (namesSeen.has(nameKey(trimmed))) {
      problems.push({ field: 'name', index, kind: 'duplicate' });
    }
    namesSeen.add(nameKey(trimmed));
  });
  return problems;
}
