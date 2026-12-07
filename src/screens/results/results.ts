import {
  type AvailabilityGrid,
  mountAvailabilityGrid,
} from '../../availability-grid/availability-grid';
import type { EventValue, SlotIndex } from '../../event/event';
import { bestTimeRanges, type TimeRange } from '../../results/results';
import { eventLinkField } from '../event-link-field';
import { heatmapSlots, isolate } from '../heatmap-slots';
import { clockTime, dateName } from '../host-clock';
import type { Screen } from '../screen';
import { timeZoneNote } from '../time-zone-note';
import './results.css';

/** One element, with its class and text. */
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * One time range in the ranked list: its date, its start and end, "N of M free", and who
 * can't make it, a line each. Its accessible name reads them as one sentence, the way the
 * heatmap's slots do.
 */
function rangeButton(range: TimeRange): HTMLButtonElement {
  const date = dateName(range.date);
  const start = clockTime(range.startMinutes);
  const end = clockTime(range.endMinutes);
  const count = `${range.free.length} of ${range.free.length + range.cant.length} free`;
  const cant = range.cant.length > 0 ? `can't: ${range.cant.map(isolate).join(', ')}` : '';

  const button = element('button', 'results__range');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute(
    'aria-label',
    `${date}, ${start} to ${end}, ${count}${cant ? ` · ${cant}` : ''}`,
  );
  button.append(
    element('span', 'results__date', date),
    element('span', 'results__time', `${start} – ${end}`),
    element('span', 'results__count', count),
  );
  if (cant) button.append(element('span', 'results__cant', cant));
  return button;
}

/** Every slot of a time range. */
function slotsOf({ firstSlot, lastSlot }: TimeRange): ReadonlySet<SlotIndex> {
  return new Set(Array.from({ length: lastSlot - firstSlot + 1 }, (_, n) => firstSlot + n));
}

/**
 * Highlights a time range on the heatmap while it's hovered with the mouse or has keyboard
 * focus, or after it's tapped: the heatmap outlines its slots, dims the others, and pages
 * to its date. A tap keeps the highlight until the same time range or another one is
 * tapped. The mouse wins over keyboard focus, and either over the time range tapped.
 */
function attachHighlighting(
  ranges: readonly TimeRange[],
  buttons: readonly HTMLButtonElement[],
  grid: AvailabilityGrid,
) {
  let tapped: number | undefined;
  let hovered: number | undefined;
  let focused: number | undefined;
  let shown: number | undefined;

  const show = () => {
    const next = hovered ?? focused ?? tapped;
    if (next === shown) return;
    shown = next;
    buttons.forEach((button, index) => {
      button.toggleAttribute('data-highlighted', index === shown);
    });
    const range = shown === undefined ? undefined : ranges[shown];
    grid.update({ highlight: range ? slotsOf(range) : new Set() });
    if (range) grid.showDate(range.date);
  };

  buttons.forEach((button, index) => {
    button.addEventListener('click', () => {
      tapped = tapped === index ? undefined : index;
      buttons.forEach((other, at) => {
        other.setAttribute('aria-pressed', String(at === tapped));
      });
      show();
    });
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse') return;
      hovered = index;
      show();
    });
    button.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'mouse' || hovered !== index) return;
      hovered = undefined;
      show();
    });
    // Keyboard focus only: a tap may focus the button too, and a second tap must still
    // put the highlight away.
    button.addEventListener('focus', () => {
      if (!button.matches(':focus-visible')) return;
      focused = index;
      show();
    });
    button.addEventListener('blur', () => {
      if (focused !== index) return;
      focused = undefined;
      show();
    });
  });
}

/**
 * Results, for a complete event link: the best time ranges, ranked, beside the read-only
 * heatmap of every response, so the host, or anyone in the group, can choose a time. Under
 * the ranking, the event link to send on to the group. `link` is the whole event link, as
 * the address bar shows it.
 */
export function resultsScreen(event: EventValue, link: string): Screen {
  let main: HTMLElement | undefined;
  let grid: AvailabilityGrid | undefined;

  return {
    render(root) {
      const title = element('h1', '', event.title);
      title.dir = 'auto';

      const heading = element('h2', 'results__heading', 'Best times');
      heading.id = 'results-best-times';
      const ranges = bestTimeRanges(event);
      const buttons = ranges.map(rangeButton);
      const ranking = element('section', 'results__ranking');
      ranking.append(heading);
      if (ranges.length === 0) {
        ranking.append(element('p', 'results__none', 'Nobody is free at any of these times.'));
      } else {
        const list = element('ol', 'results__ranges');
        list.setAttribute('aria-labelledby', heading.id);
        for (const button of buttons) {
          const item = element('li');
          item.append(button);
          list.append(item);
        }
        ranking.append(list);
      }
      ranking.append(eventLinkField(link, { title: event.title }));

      // The event is complete, so the heatmap needs no caption.
      const gridContainer = element('section', 'results__heatmap');

      const body = element('div', 'results__body');
      body.append(ranking, gridContainer);
      main = element('main', 'page results');
      main.append(title, ...timeZoneNote(event), body);
      root.append(main);

      grid = mountAvailabilityGrid(gridContainer, {
        label: "Everyone's responses",
        dates: event.dates,
        timeWindow: event.timeWindow,
        mode: 'read-only',
        slots: heatmapSlots(event),
      });
      attachHighlighting(ranges, buttons, grid);
    },
    dispose() {
      grid?.dispose();
      grid = undefined;
      main?.remove();
      main = undefined;
    },
  };
}
