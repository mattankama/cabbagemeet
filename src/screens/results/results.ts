import {
  type AvailabilityGrid,
  mountAvailabilityGrid,
} from '../../availability-grid/availability-grid';
import type { EventValue } from '../../event/event';
import { bestTimeRanges, type TimeRange } from '../../results/results';
import { heatmapSlots, isolate } from '../heatmap-slots';
import { clockTime, dateName } from '../host-clock';
import type { Screen } from '../screen';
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

/**
 * Results, for a complete event link: the best time ranges, ranked, beside the read-only
 * heatmap of every response, so the host, or anyone in the group, can choose a time.
 */
export function resultsScreen(event: EventValue): Screen {
  let main: HTMLElement | undefined;
  let grid: AvailabilityGrid | undefined;

  return {
    render(root) {
      const title = element('h1', '', event.title);
      title.dir = 'auto';

      const heading = element('h2', 'results__heading', 'Best times');
      heading.id = 'results-best-times';
      const ranges = bestTimeRanges(event);
      const ranking = element('section', 'results__ranking');
      ranking.append(heading);
      if (ranges.length === 0) {
        ranking.append(element('p', 'results__none', 'Nobody is free at any of these times.'));
      } else {
        const list = element('ol', 'results__ranges');
        list.setAttribute('aria-labelledby', heading.id);
        for (const range of ranges) {
          const item = element('li');
          item.append(rangeButton(range));
          list.append(item);
        }
        ranking.append(list);
      }

      // The event is complete, so the heatmap needs no caption.
      const gridContainer = element('section', 'results__heatmap');

      const body = element('div', 'results__body');
      body.append(ranking, gridContainer);
      main = element('main', 'page results');
      main.append(title, body);
      root.append(main);

      grid = mountAvailabilityGrid(gridContainer, {
        label: "Everyone's responses",
        dates: event.dates,
        timeWindow: event.timeWindow,
        mode: 'read-only',
        slots: heatmapSlots(event),
      });
    },
    dispose() {
      grid?.dispose();
      grid = undefined;
      main?.remove();
      main = undefined;
    },
  };
}
