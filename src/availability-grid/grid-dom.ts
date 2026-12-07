/**
 * The grid's DOM, following the APG grid pattern: a sticky header row with a
 * `columnheader` per date, then a `row` per time, each with a `rowheader` and a
 * `gridcell` per slot. Every slot starts with `tabindex="-1"`; roving focus picks the
 * one tab stop.
 *
 * In every row, the cells of the dates sit in a strip, inside a window onto the dates
 * on screen, beside the row's header. Paging slides every strip by one shared offset,
 * while the row headers (the corner and the time gutter) stay put.
 */
import { slotsPerDate } from '../event/event';
import type { AvailabilityGridInput, GridSlot } from './availability-grid';

const SLOT_MINUTES = 30;

/**
 * Dates and times are calendar values, never converted between time zones: each is a
 * UTC instant, formatted in UTC.
 */
export function utcDate(isoDate: string): Date {
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

const utcTime = (minutes: number) => new Date(Date.UTC(2000, 0, 1, 0, minutes));

/**
 * The grid's date and time formats, in the device locale. The gutter follows the
 * locale's clock: "9 AM" where it uses 12-hour time, "09:00" where it doesn't.
 */
function deviceFormats() {
  const formatter = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' });
    return (date: Date) => format.format(date);
  };
  const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
  const twelveHour = clock.hourCycle === 'h11' || clock.hourCycle === 'h12';
  const clockTime: Intl.DateTimeFormatOptions = twelveHour
    ? { hour: 'numeric', minute: '2-digit' }
    : { hour: '2-digit', minute: '2-digit' };
  return {
    /** "Tuesday, December 8": a date header's accessible name. */
    date: formatter({ weekday: 'long', month: 'long', day: 'numeric' }),
    weekday: formatter({ weekday: 'short' }),
    day: formatter({ day: 'numeric' }),
    /** "9:30 AM" or "09:30": a time header's accessible name. */
    time: formatter(clockTime),
    /** "9 AM" or "09:00": the gutter's label on the hour. */
    hour: formatter(twelveHour ? { hour: 'numeric' } : clockTime),
  };
}

function element(
  tag: 'div' | 'span',
  className: string,
  attributes: Record<string, string> = {},
  text = '',
) {
  const node = document.createElement(tag);
  node.className = className;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.textContent = text;
  return node;
}

/** Shows whether a slot is in your selection (entry grid only). */
export function showSelected(cell: HTMLElement, selected: boolean) {
  cell.setAttribute('aria-selected', String(selected));
}

/** Shows a slot's heat level and accessible name on its cell. */
export function showSlot(cell: HTMLElement, slot: GridSlot | undefined) {
  cell.dataset.heat = String(slot?.heat ?? 0);
  cell.setAttribute('aria-label', slot?.label ?? '');
}

/**
 * Shows whether a slot is highlighted, and where it sits in its run of highlighted slots:
 * the run's outline goes down the sides of each of its slots, and across the top of the
 * first and the bottom of the last.
 */
export function showHighlighted(
  cell: HTMLElement,
  run: { first: boolean; last: boolean } | undefined,
) {
  if (run === undefined) delete cell.dataset.highlight;
  else if (run.first && run.last) cell.dataset.highlight = 'only';
  else cell.dataset.highlight = run.first ? 'first' : run.last ? 'last' : 'middle';
}

export interface GridDom {
  /** The grid's own element, the one mounted into the container. */
  root: HTMLElement;
  /** The empty header above the time gutter, as wide as the gutter. */
  corner: HTMLElement;
  /**
   * The header row's window onto the dates on screen. It stays put while the dates
   * slide: its left edge is where the first date on screen settles.
   */
  dateWindow: HTMLElement;
  /** The element with `role="grid"`. */
  grid: HTMLElement;
  /** The sticky header row group. */
  head: HTMLElement;
  /** The row group that holds the slots. */
  body: HTMLElement;
  /** The slot cells, indexed `date * slotsPerDate + slot` like the input's slots. */
  slots: HTMLElement[];
}

export function buildGridDom(input: AvailabilityGridInput): GridDom {
  const format = deviceFormats();
  const root = element('div', 'availability-grid', { 'data-mode': input.mode });
  root.style.setProperty('--ag-dates', String(input.dates.length));
  const grid = element('div', 'availability-grid__grid', {
    role: 'grid',
    'aria-label': input.label,
    // A read-only grid selects nothing; on the entry grid, you select any number of slots.
    ...(input.mode === 'read-only'
      ? { 'aria-readonly': 'true' }
      : { 'aria-multiselectable': 'true' }),
  });

  // The corner above the time gutter is an empty header, so each date header sits in
  // the same column as its slots.
  const headerRow = element('div', 'availability-grid__row', { role: 'row' });
  const corner = element('div', 'availability-grid__corner', { role: 'columnheader' });
  headerRow.append(corner);
  const { window: dateWindow, strip: dateStrip } = addDates(headerRow);
  for (const isoDate of input.dates) {
    const date = utcDate(isoDate);
    const header = element('div', 'availability-grid__date', {
      role: 'columnheader',
      'aria-label': format.date(date),
    });
    header.append(
      element('span', 'availability-grid__weekday', {}, format.weekday(date)),
      element('span', 'availability-grid__day', {}, format.day(date)),
    );
    dateStrip.append(header);
  }
  const head = element('div', 'availability-grid__head', { role: 'rowgroup' });
  head.append(headerRow);

  const body = element('div', 'availability-grid__body', { role: 'rowgroup' });
  const perDate = slotsPerDate(input.timeWindow);
  const slots: HTMLElement[] = [];
  for (let slot = 0; slot < perDate; slot++) {
    const minutes = input.timeWindow.start * 60 + slot * SLOT_MINUTES;
    const time = utcTime(minutes);
    // The gutter is labelled on the hour; every row header has the full time as its name.
    const label = minutes % 60 === 0 ? format.hour(time) : '';
    const row = element('div', 'availability-grid__row', { role: 'row' });
    row.append(
      element(
        'div',
        'availability-grid__time',
        { role: 'rowheader', 'aria-label': format.time(time) },
        label,
      ),
    );
    const { strip } = addDates(row);
    input.dates.forEach((_, date) => {
      const index = date * perDate + slot;
      const cell = element('div', 'availability-grid__slot', { role: 'gridcell', tabindex: '-1' });
      showSlot(cell, input.slots[index]);
      slots[index] = cell;
      strip.append(cell);
    });
    body.append(row);
  }

  grid.append(head, body);
  root.append(grid);
  return { root, corner, dateWindow, grid, head, body, slots };
}

/**
 * Adds a row's window onto the dates on screen, and the strip that holds a cell per
 * date inside it. Neither has a role, so the cells still belong to the row.
 */
function addDates(row: HTMLElement) {
  const window = element('div', 'availability-grid__dates');
  const strip = element('div', 'availability-grid__strip');
  window.append(strip);
  row.append(window);
  return { window, strip };
}
