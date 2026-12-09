/**
 * The event: what the group is finding a time for, with its roster and every response so
 * far. Pure, with no DOM (ADR-0003). See GLOSSARY.md for the words.
 */

import { utf8Length } from './byte-limit';

export { charactersLeft, type FittedText, fitToByteLimit } from './byte-limit';
export { clockTime, dateName, hourLabel, utcDate } from './host-clock';
export { differsFromHostTimeZone } from './time-zone';

/** The most UTF-8 bytes a title may take. */
export const TITLE_MAX_BYTES = 80;

/** The most UTF-8 bytes a participant's name may take, once trimmed. */
export const NAME_MAX_BYTES = 32;

/** The fewest participants on a roster: the host and at least one other. */
export const MIN_PARTICIPANTS = 2;

/** The most participants on a roster, the host included. */
export const MAX_PARTICIPANTS = 20;

/** The most dates an event may offer. */
export const MAX_DATES = 14;

/** How long a slot lasts, in minutes. */
export const SLOT_MINUTES = 30;

/** The time window the create-event form starts with: 9:00 to 17:00. */
export const DEFAULT_TIME_WINDOW: TimeWindow = { start: 9, end: 17 };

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

/** A participant's place on the roster, counted from 0 in roster order. */
export type RosterIndex = number;

/** The host's place on the roster: always first. */
export const HOST: RosterIndex = 0;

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
  /** `not-in-order` comes only from an event link: a new event's dates are put in order. */
  | { readonly field: 'dates'; readonly kind: 'none' | 'too-many' | 'not-in-order' | 'past' }
  | {
      readonly field: 'time-window';
      readonly kind: 'not-whole-hours' | 'outside-the-day' | 'end-not-after-start';
    }
  /** `index` is the name's place on the roster: `HOST` is the host's name. */
  | {
      readonly field: 'name';
      readonly index: RosterIndex;
      /** A duplicate is reported against every copy after the first. */
      readonly kind: 'blank' | 'too-long' | 'duplicate';
    }
  | { readonly field: 'roster'; readonly kind: 'too-few' | 'too-many' };

export type CreateEventResult =
  | { readonly ok: true; readonly event: EventValue }
  | { readonly ok: false; readonly problems: readonly EventProblem[] };

/**
 * Builds a new event from the create-event form's draft, or returns every problem with it.
 * The event has the title and names trimmed, each date once and in date order, and every
 * participant pending. `today` is the host's local date: no date may come before it.
 */
export function createEvent(draft: EventDraft, today: IsoDate): CreateEventResult {
  const event: EventValue = {
    title: draft.title.trim(),
    timeZone: draft.timeZone,
    dates: [...new Set(draft.dates)].sort(),
    timeWindow: draft.timeWindow,
    participants: draft.names.map((name) => ({ name: name.trim(), response: null })),
  };
  const problems = findProblems(event, today);
  return problems.length === 0 ? { ok: true, event } : { ok: false, problems };
}

/**
 * Every problem with an event decoded from an event link. Its dates may have passed: an
 * event link keeps opening after them.
 */
export function validateEvent(event: EventValue): readonly EventProblem[] {
  return findProblems(event, undefined);
}

/** Whether each date comes after the one before it. ISO dates compare as strings in date order. */
function inDateOrder(dates: readonly IsoDate[]): boolean {
  let previous = '';
  for (const date of dates) {
    if (date <= previous) return false;
    previous = date;
  }
  return true;
}

/** Two names are the same participant when they differ only in spaces, Unicode form or case. */
function nameKey(name: string): string {
  return name.trim().normalize('NFC').toLowerCase();
}

/** Every problem with `event`, in the form's order. Dates before `today` are a problem if given. */
function findProblems(event: EventValue, today: IsoDate | undefined): EventProblem[] {
  const problems: EventProblem[] = [];
  if (event.title.trim() === '') problems.push({ field: 'title', kind: 'blank' });
  else if (utf8Length(event.title) > TITLE_MAX_BYTES) {
    problems.push({ field: 'title', kind: 'too-long' });
  }
  const { dates } = event;
  if (dates.length === 0) problems.push({ field: 'dates', kind: 'none' });
  else if (dates.length > MAX_DATES) problems.push({ field: 'dates', kind: 'too-many' });
  else if (!inDateOrder(dates)) problems.push({ field: 'dates', kind: 'not-in-order' });
  else if (today !== undefined && dates.some((date) => date < today)) {
    problems.push({ field: 'dates', kind: 'past' });
  }
  const { start, end } = event.timeWindow;
  if (!Number.isInteger(start) || !Number.isInteger(end)) {
    problems.push({ field: 'time-window', kind: 'not-whole-hours' });
  } else if (start < 0 || end > 24) {
    problems.push({ field: 'time-window', kind: 'outside-the-day' });
  } else if (end <= start) {
    problems.push({ field: 'time-window', kind: 'end-not-after-start' });
  }
  const namesSeen = new Set<string>();
  event.participants.forEach(({ name }, index) => {
    const trimmed = name.trim();
    const key = nameKey(trimmed);
    if (trimmed === '') problems.push({ field: 'name', index, kind: 'blank' });
    else if (utf8Length(trimmed) > NAME_MAX_BYTES) {
      problems.push({ field: 'name', index, kind: 'too-long' });
    } else if (namesSeen.has(key)) {
      problems.push({ field: 'name', index, kind: 'duplicate' });
    }
    namesSeen.add(key);
  });
  if (event.participants.length < MIN_PARTICIPANTS) {
    problems.push({ field: 'roster', kind: 'too-few' });
  } else if (event.participants.length > MAX_PARTICIPANTS) {
    problems.push({ field: 'roster', kind: 'too-many' });
  }
  return problems;
}

/** How many slots each date has: the time window's minutes, in `SLOT_MINUTES` each. */
export function slotsPerDate(timeWindow: TimeWindow): number {
  return ((timeWindow.end - timeWindow.start) * 60) / SLOT_MINUTES;
}

/** A slot's heat level, from 0 (nobody free) to 5 (everyone counted is free). */
export type HeatLevel = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * One slot of the heatmap. `free.length` of `free.length + cant.length` is its count, as in
 * "4 of 6 free".
 */
export interface SlotHeat {
  readonly level: HeatLevel;
  /** The counted participants free at this slot, in roster order. */
  readonly free: readonly string[];
  /** The counted participants not free at this slot, in roster order. */
  readonly cant: readonly string[];
}

export interface HeatmapOptions {
  /**
   * The roster index of a participant to leave out, so their response isn't counted: on the
   * entry screen, the heatmap counts only the other participants' responses.
   */
  readonly except?: RosterIndex;
}

/**
 * The heat of every slot of the event, indexed by `SlotIndex`. It counts the responses of
 * every participant, or all but one (`except`). Pending participants are never counted.
 */
export function heatmap(event: EventValue, { except }: HeatmapOptions = {}): readonly SlotHeat[] {
  const slotCount = event.dates.length * slotsPerDate(event.timeWindow);
  const counted = event.participants.filter(
    (participant, index): participant is Participant & { readonly response: Response } =>
      participant.response !== null && index !== except,
  );
  return Array.from({ length: slotCount }, (_, slot) => {
    const free: string[] = [];
    const cant: string[] = [];
    for (const { name, response } of counted) (response.has(slot) ? free : cant).push(name);
    return { level: heatLevel(free.length, counted.length), free, cant };
  });
}

/**
 * The band `free` out of `counted` falls in: 0 nobody, 1 under 25%, 2 under 50%,
 * 3 under 75%, 4 under 100%, 5 everyone.
 */
function heatLevel(free: number, counted: number): HeatLevel {
  if (free === 0) return 0;
  if (free === counted) return 5;
  // Compared in whole numbers, so a boundary such as 25% is never missed by rounding.
  if (4 * free < counted) return 1;
  if (4 * free < 2 * counted) return 2;
  if (4 * free < 3 * counted) return 3;
  return 4;
}

/** A participant by their place on the roster and their name. */
export interface RosterEntry {
  readonly index: RosterIndex;
  readonly name: string;
}

/** The host: the participant who created the event, always first on the roster. */
export function host(event: EventValue): Participant {
  const participant = event.participants[HOST];
  // The event rules ask for at least two participants, so only a broken event has none.
  if (participant === undefined) throw new RangeError('The event has no participants');
  return participant;
}

/** Whether the participant at `rosterIndex` is pending: on the roster, with no response yet. */
export function isPending(event: EventValue, rosterIndex: RosterIndex): boolean {
  return event.participants[rosterIndex]?.response === null;
}

/** The participants with no response yet, in roster order. */
export function pendingParticipants(event: EventValue): readonly RosterEntry[] {
  return event.participants.flatMap(({ name, response }, index) =>
    response === null ? [{ index, name }] : [],
  );
}

/** Whether every participant on the roster has a response. */
export function isComplete(event: EventValue): boolean {
  return event.participants.every(({ response }) => response !== null);
}

export type SubmitResponseResult =
  | { readonly ok: true; readonly event: EventValue }
  | { readonly ok: false; readonly reason: 'already-responded' | 'not-on-roster' };

/**
 * Returns a new event in which the participant at `rosterIndex` has `response`, which may
 * be empty. A response is locked once submitted, so a participant who already has one is
 * refused. The event passed in is left unchanged, and the response is copied.
 */
export function submitResponse(
  event: EventValue,
  rosterIndex: RosterIndex,
  response: Response,
): SubmitResponseResult {
  if (!isPending(event, rosterIndex)) {
    const onRoster = event.participants[rosterIndex] !== undefined;
    return { ok: false, reason: onRoster ? 'already-responded' : 'not-on-roster' };
  }

  const participants = event.participants.map((other, i) =>
    i === rosterIndex ? { name: other.name, response: new Set(response) } : other,
  );
  return { ok: true, event: { ...event, participants } };
}
