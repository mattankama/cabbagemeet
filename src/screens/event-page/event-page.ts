import {
  type AvailabilityGrid,
  mountAvailabilityGrid,
} from '../../availability-grid/availability-grid';
import { element } from '../../dom/dom';
import { type EventValue, pendingParticipants, type RosterEntry } from '../../event/event';
import { heatmapSlots } from '../heatmap-slots';
import type { Screen } from '../screen';
import { timeZoneNote } from '../time-zone-note';
import './event-page.css';

export interface EventPageOptions {
  /** Called when a pending participant picks their name. */
  readonly onPick?: (participant: RosterEntry) => void;
}

/**
 * The event page, for an event link that isn't complete: the title, the time-zone note
 * when it applies, the pending participants' names to pick from, and the read-only heatmap
 * of every response so far.
 * Pending participants count as unknown, not busy.
 */
export function eventPageScreen(event: EventValue, { onPick }: EventPageOptions = {}): Screen {
  let main: HTMLElement | undefined;
  let grid: AvailabilityGrid | undefined;

  return {
    render(root) {
      const pending = pendingParticipants(event);
      const roster = event.participants.length;

      const title = element('h1', {}, event.title);
      title.dir = 'auto';

      const prompt = element('h2', { class: 'event-page__prompt' }, 'Pick your name');
      prompt.id = 'event-page-prompt';
      const names = element('ul', { class: 'event-page__names' });
      names.setAttribute('aria-labelledby', prompt.id);
      for (const participant of pending) {
        const button = element('button', { class: 'event-page__name' }, participant.name);
        button.type = 'button';
        button.dir = 'auto';
        button.addEventListener('click', () => onPick?.(participant));
        const item = element('li');
        item.append(button);
        names.append(item);
      }
      const picker = element('section', { class: 'event-page__section' });
      picker.append(prompt, names);

      const caption = element(
        'p',
        { class: 'event-page__caption' },
        `${roster - pending.length} of ${roster} have responded`,
      );
      const gridContainer = element('div');
      const heatmap = element('section', { class: 'event-page__section' });
      heatmap.append(caption, gridContainer);

      main = element('main', { class: 'page event-page' });
      // The time-zone note, when it applies, comes right after the title: before the names,
      // so it's read before anyone picks theirs.
      main.append(title, ...timeZoneNote(event), picker, heatmap);
      root.append(main);

      grid = mountAvailabilityGrid(gridContainer, {
        label: 'Responses so far',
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
