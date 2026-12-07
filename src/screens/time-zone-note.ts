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

/** A clock face, in the caution colour: what the note is about at a glance. */
function clockIcon(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'time-zone-note__icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML =
    '<path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
  return svg;
}

/**
 * The time-zone note, for a screen to put above its grid: "These times are in Eastern Time,
 * Ana's time zone, not yours.", as a caution notice. It's there only when the device's
 * time zone differs from the host's (`differsFromHostTimeZone`); otherwise the list is empty
 * and the screen shows no time-zone label at all. The times themselves are never converted.
 */
export function timeZoneNote(event: EventValue): readonly HTMLElement[] {
  if (!differsFromHostTimeZone(event, deviceTimeZone())) return [];

  const hostName = document.createElement('bdi');
  hostName.textContent = host(event).name;
  const text = document.createElement('p');
  text.append(
    `These times are in ${timeZoneName(event.timeZone)}, `,
    hostName,
    "'s time zone, not yours.",
  );
  const note = document.createElement('div');
  note.className = 'time-zone-note';
  note.setAttribute('role', 'note');
  note.append(clockIcon(), text);
  return [note];
}
