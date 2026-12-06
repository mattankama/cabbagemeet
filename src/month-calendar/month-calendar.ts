/**
 * The month calendar (ADR-0006): an inline month grid where the host picks the event's
 * dates, following the APG date-picker grid. Framework-free (ADR-0003): it imports
 * nothing from `screens/` or `app/`.
 */
import { createRovingFocus } from '../availability-grid/roving-focus';
import { type IsoDate, MAX_DATES } from '../event/event';
import {
  addDays,
  addMonths,
  daysIn,
  firstOf,
  type IsoMonth,
  monthOf,
  utcDate,
  weekdayOf,
} from './calendar-dates';
import { calendarKeyTarget } from './calendar-keys';
import './month-calendar.css';

export interface MonthCalendarInput {
  /** Today in the host's calendar. Earlier dates can't be picked. */
  today: IsoDate;
  /** The dates already picked, in any order. Any before today are left out. */
  selected: readonly IsoDate[];
  /** The most dates that can be picked. By default, `MAX_DATES` (14). */
  max?: number;
  /** Called with every new selection, in date order. */
  onChange(selected: readonly IsoDate[]): void;
}

/** A mounted calendar. */
export interface MonthCalendar {
  /**
   * Shows a problem with the selection next to the calendar, such as "Pick at least one
   * date.", or clears it when `undefined`. The grid's description includes it.
   */
  showProblem(message: string | undefined): void;
  /** Removes the calendar's DOM and listeners. */
  dispose(): void;
}

/** The first day of the week in the device locale: 0 for Sunday to 6 for Saturday. */
function firstDayOfWeek(): number {
  type WeekInfo = { firstDay: number };
  const locale = new Intl.Locale(
    new Intl.DateTimeFormat().resolvedOptions().locale,
  ) as Intl.Locale & {
    getWeekInfo?(): WeekInfo;
    weekInfo?: WeekInfo;
  };
  // Intl's firstDay counts from 1 for Monday to 7 for Sunday. Week info is newer than
  // the browser floor in places (ADR-0002); without it, weeks start on Monday (ISO 8601).
  const info = locale.getWeekInfo?.() ?? locale.weekInfo;
  return (info?.firstDay ?? 1) % 7;
}

/** The calendar's formats, in the device locale. */
function deviceFormats() {
  const formatter = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' });
    return (date: IsoDate) => format.format(utcDate(date));
  };
  return {
    month: formatter({ month: 'long', year: 'numeric' }),
    date: formatter({ dateStyle: 'full' }),
    day: formatter({ day: 'numeric' }),
    weekday: formatter({ weekday: 'long' }),
    weekdayShort: formatter({ weekday: 'short' }),
  };
}

function element<Tag extends 'div' | 'span' | 'button'>(
  tag: Tag,
  className: string,
  attributes: Record<string, string> = {},
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  node.className = className;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

/** A month button's chevron, drawn by an SVG path in a 24 px box. */
const chevron = (path: string) =>
  `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** Numbers each mounted calendar, so its element ids are unique on the page. */
let mounted = 0;

/** Mounts a calendar into `container`. */
export function mountMonthCalendar(
  container: HTMLElement,
  input: MonthCalendarInput,
): MonthCalendar {
  const format = deviceFormats();
  const weekStart = firstDayOfWeek();
  const id = `month-calendar-${++mounted}`;

  const root = element('div', 'month-calendar');
  // Live, as in the APG date picker, so a month shown by its buttons is announced.
  const monthLabel = element('div', 'month-calendar__month', {
    id: `${id}-month`,
    'aria-live': 'polite',
  });
  const previous = element('button', 'month-calendar__previous', {
    type: 'button',
    'aria-label': 'Previous month',
  });
  previous.innerHTML = chevron('M15 6l-6 6 6 6');
  const next = element('button', 'month-calendar__next', {
    type: 'button',
    'aria-label': 'Next month',
  });
  next.innerHTML = chevron('M9 6l6 6-6 6');
  const bar = element('div', 'month-calendar__bar');
  bar.append(monthLabel, previous, next);
  const grid = element('div', 'month-calendar__grid', {
    role: 'grid',
    'aria-multiselectable': 'true',
    'aria-labelledby': monthLabel.id,
  });

  // The weekday headers, from the locale's first day of the week. 4 January 2026 is a Sunday.
  const headerRow = element('div', 'month-calendar__row', { role: 'row' });
  for (let column = 0; column < 7; column++) {
    const sample = addDays('2026-01-04', (weekStart + column) % 7);
    const header = element('div', 'month-calendar__weekday', {
      role: 'columnheader',
      'aria-label': format.weekday(sample),
    });
    header.textContent = format.weekdayShort(sample);
    headerRow.append(header);
  }
  const head = element('div', 'month-calendar__head', { role: 'rowgroup' });
  head.append(headerRow);
  const body = element('div', 'month-calendar__body', { role: 'rowgroup' });
  grid.append(head, body);
  // Live, so picking or removing a date announces how many are picked.
  const count = element('div', 'month-calendar__count', {
    id: `${id}-count`,
    'aria-live': 'polite',
  });
  const problem = element('div', 'month-calendar__problem', { id: `${id}-problem` });
  problem.hidden = true;
  grid.setAttribute('aria-describedby', count.id);
  root.append(bar, grid, count, problem);
  container.append(root);

  const max = input.max ?? MAX_DATES;
  const { today } = input;
  // A date picked before today could never be removed, so it's left out.
  const selected = new Set(input.selected.filter((date) => date >= today));
  /** The cells of the month on show, by date. */
  let cells = new Map<IsoDate, HTMLElement>();
  const dateOf = new Map<EventTarget, IsoDate>();

  /** Whether a date can be picked or removed: never before today, nor past the maximum. */
  const canToggle = (date: IsoDate) => date >= today && (selected.has(date) || selected.size < max);

  /** Shows each date's state on its cell, and the count. */
  const paint = () => {
    for (const [date, cell] of cells) {
      cell.setAttribute('aria-selected', String(selected.has(date)));
      if (canToggle(date)) cell.removeAttribute('aria-disabled');
      else cell.setAttribute('aria-disabled', 'true');
    }
    count.textContent = `${selected.size} of ${max}`;
  };

  const toggle = (date: IsoDate) => {
    if (!canToggle(date)) return;
    if (selected.has(date)) selected.delete(date);
    else selected.add(date);
    paint();
    input.onChange([...selected].sort());
  };

  const firstMonth = monthOf(today);
  let shown: IsoMonth | undefined;

  /**
   * Shows a month: a row per week, with empty cells before the 1st and after the last
   * day. Today and later dates can take focus; earlier dates can't.
   */
  const showMonth = (month: IsoMonth) => {
    shown = month;
    monthLabel.textContent = format.month(firstOf(month));
    // aria-disabled rather than disabled, so the button keeps focus once it gets to the current month.
    if (month > firstMonth) previous.removeAttribute('aria-disabled');
    else previous.setAttribute('aria-disabled', 'true');
    const leading = (weekdayOf(firstOf(month)) - weekStart + 7) % 7;
    const days = daysIn(month);
    const rows: HTMLElement[] = [];
    cells = new Map();
    dateOf.clear();
    for (let start = -leading; start < days; start += 7) {
      const row = element('div', 'month-calendar__row', { role: 'row' });
      for (let offset = start; offset < start + 7; offset++) {
        if (offset < 0 || offset >= days) {
          row.append(element('div', 'month-calendar__blank', { role: 'gridcell' }));
          continue;
        }
        const date = addDays(firstOf(month), offset);
        const cell = element('div', 'month-calendar__day', {
          role: 'gridcell',
          'aria-label': format.date(date),
        });
        cell.textContent = format.day(date);
        if (date === today) cell.setAttribute('aria-current', 'date');
        if (date >= today) cell.tabIndex = -1;
        cells.set(date, cell);
        dateOf.set(cell, date);
        row.append(cell);
      }
      rows.push(row);
    }
    body.replaceChildren(...rows);
    paint();
  };

  /** A date's cell, showing its month first if it isn't on show. */
  const cellAt = (date: IsoDate) => {
    if (monthOf(date) !== shown) showMonth(monthOf(date));
    return cells.get(date) as HTMLElement;
  };

  /** Focus never goes before today: a move that would take it there stops at today. */
  const notBeforeToday = (date: IsoDate) => {
    if (date < today) return today;
    return date;
  };

  // Keyboard: one tab stop, through the grid's shared roving-focus model.
  const [firstPicked] = [...selected].sort();
  const focus = createRovingFocus<IsoDate>({
    container: grid,
    initial: firstPicked ?? today,
    cellAt,
    positionOf: (cell) => dateOf.get(cell),
    keyTarget: (from, event) => {
      const target = calendarKeyTarget(from, event, weekStart);
      return target && notBeforeToday(target);
    },
  });

  /** Shows the month `months` away, with the tab stop on the same day. */
  const pageMonths = (months: number) => {
    focus.moveTo(notBeforeToday(addMonths(focus.position, months)));
  };

  const listening = new AbortController();
  previous.addEventListener(
    'click',
    () => {
      if (shown !== undefined && shown > firstMonth) pageMonths(-1);
    },
    { signal: listening.signal },
  );
  next.addEventListener('click', () => pageMonths(1), { signal: listening.signal });
  body.addEventListener(
    'click',
    (event) => {
      const date = event.target ? dateOf.get(event.target) : undefined;
      if (date !== undefined) toggle(date);
    },
    { signal: listening.signal },
  );
  body.addEventListener(
    'keydown',
    (event) => {
      const date = event.target ? dateOf.get(event.target) : undefined;
      if (date === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== ' ' && event.key !== 'Enter') return;
      // Space would scroll the page.
      event.preventDefault();
      toggle(date);
    },
    { signal: listening.signal },
  );

  return {
    showProblem(message) {
      problem.textContent = message ?? '';
      problem.hidden = message === undefined;
      grid.setAttribute(
        'aria-describedby',
        message === undefined ? count.id : `${problem.id} ${count.id}`,
      );
    },
    dispose() {
      listening.abort();
      focus.dispose();
      root.remove();
    },
  };
}
