import { element, icon } from '../dom/dom';
import { differsFromHostTimeZone, type EventValue, host } from '../event/event';
import './time-zone-note.css';

/** The device's time zone, by its IANA name. */
function deviceTimeZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * A time zone by its generic name in the device locale, such as "Eastern Time", or by its
 * IANA name where `Intl` has no name for it (a doctored event link can name a zone `Intl`
 * doesn't know, which makes it throw).
 */
function timeZoneName(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat(undefined, {
      timeZone,
      timeZoneName: 'longGeneric',
    }).formatToParts();
    return parts.find(({ type }) => type === 'timeZoneName')?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

/**
 * The time-zone note, for a screen to put above its grid: "These times are in Eastern Time,
 * Ana's time zone, not yours.", as a caution notice. It's there only when the device's
 * time zone differs from the host's (`differsFromHostTimeZone`); otherwise the list is empty
 * and the screen shows no time-zone label at all. The times themselves are never converted.
 */
export function timeZoneNote(event: EventValue): readonly HTMLElement[] {
  if (!differsFromHostTimeZone(event, deviceTimeZone())) return [];

  const text = element(
    'p',
    {},
    `These times are in ${timeZoneName(event.timeZone)}, `,
    element('bdi', {}, host(event).name),
    "'s time zone, not yours.",
  );
  // A clock face, in the caution colour: what the note is about at a glance.
  const clock = icon('M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2', 'time-zone-note__icon');
  return [element('div', { class: 'time-zone-note', role: 'note' }, clock, text)];
}
