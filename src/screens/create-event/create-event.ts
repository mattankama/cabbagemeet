import {
  DEFAULT_TIME_WINDOW,
  type EventValue,
  type IsoDate,
  MAX_PARTICIPANTS,
  NAME_MAX_BYTES,
  TITLE_MAX_BYTES,
  type TimeWindow,
} from '../../event/event';
import { mountMonthCalendar } from '../../month-calendar/month-calendar';
import type { Screen } from '../screen';
import { byteLimitedInput } from './byte-limited-input';
import './create-event.css';

/**
 * The create-event form as the host left it, with every field as typed. The app keeps it
 * in memory and passes it back in, so Back from the host's entry screen shows the form again.
 */
export interface CreateEventForm {
  readonly title: string;
  /** In date order. */
  readonly dates: readonly IsoDate[];
  readonly timeWindow: TimeWindow;
  /** As typed, with the host's name first. */
  readonly names: readonly string[];
}

export interface CreateEventOptions {
  /** The form to show. By default, an empty one. */
  readonly form?: CreateEventForm;
  /**
   * Called when "Next: your availability" finds nothing wrong, with the new event (every
   * participant pending, in the device's time zone) and the form as typed.
   */
  readonly onNext?: (event: EventValue, form: CreateEventForm) => void;
}

/** An empty form: no title or dates, the default time window, a blank name for the host and one other. */
const emptyForm: CreateEventForm = {
  title: '',
  dates: [],
  timeWindow: DEFAULT_TIME_WINDOW,
  names: ['', ''],
};

/** Today in the device's calendar, as `YYYY-MM-DD`. */
function localToday(): IsoDate {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** An hour on the clock in the device's time format: "9:00 AM" or "09:00"; 24 is "Midnight". */
function hourFormat(): (hour: number) => string {
  const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
  const twelveHour = clock.hourCycle === 'h11' || clock.hourCycle === 'h12';
  const format = new Intl.DateTimeFormat(undefined, {
    hour: twelveHour ? 'numeric' : '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  return (hour) => (hour === 24 ? 'Midnight' : format.format(Date.UTC(2000, 0, 1, hour)));
}

/** Builds an element with a class, attributes and children. */
function h<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attributes: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'class') node.className = value;
    else node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

/** A button's icon, drawn by an SVG path in a 24 px box. */
function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `<path d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  return svg;
}

/** A labelled section of the form, with its heading. */
function section(name: string, heading: Node | string, ...children: Node[]) {
  const headingId = `create-event-${name}-heading`;
  return h(
    'section',
    { class: 'create-event__section', 'aria-labelledby': headingId },
    h('h2', { id: headingId }, heading),
    ...children,
  );
}

/** A select of whole hours, `from` to `to`, with `selected` picked. */
function hourSelect(id: string, from: number, to: number, selected: number) {
  const format = hourFormat();
  const select = h('select', { id, class: 'create-event__select' });
  for (let hour = from; hour <= to; hour++) {
    const option = h('option', { value: String(hour) }, format(hour));
    option.selected = hour === selected;
    select.append(option);
  }
  return select;
}

/** The create-event form: a title, dates, a time window and the roster. */
export function createEventScreen(options: CreateEventOptions = {}): Screen {
  let main: HTMLElement | undefined;
  let disposeCalendar: (() => void) | undefined;
  let listening: AbortController | undefined;

  return {
    render(root) {
      const form = options.form ?? emptyForm;
      const today = localToday();
      listening = new AbortController();
      const { signal } = listening;

      /** A text field with the counter under it. */
      const textField = (id: string, value: string, maxBytes: number) => {
        const { input, counter } = byteLimitedInput(id, value, maxBytes, () => {}, signal);
        input.setAttribute('aria-describedby', counter.id);
        const below = h('div', { class: 'create-event__below' }, counter);
        return { input, below };
      };

      const title = textField('create-event-title', form.title, TITLE_MAX_BYTES);

      const calendar = h('div', { class: 'create-event__calendar' });

      const start = hourSelect('create-event-start', 0, 23, form.timeWindow.start);
      const end = hourSelect('create-event-end', 1, 24, form.timeWindow.end);

      const hostName = textField('create-event-name-0', form.names[0] ?? '', NAME_MAX_BYTES);

      // The other participants' names: a field each, with a button that removes it.
      const others = h('ul', { class: 'create-event__others', role: 'list' });
      const addPerson = h(
        'button',
        { type: 'button', class: 'create-event__add' },
        icon('M12 5v14M5 12h14'),
        'Add a person',
      );
      const otherFields: { item: HTMLElement; input: HTMLInputElement; remove: HTMLElement }[] = [];
      let nameIds = 0;
      /** Labels the fields by their place on the roster, where the host is person 1. */
      const showRoster = () => {
        otherFields.forEach(({ input, remove }, index) => {
          input.setAttribute('aria-label', `Person ${index + 2}`);
          remove.setAttribute('aria-label', `Remove person ${index + 2}`);
        });
        addPerson.disabled = 1 + otherFields.length >= MAX_PARTICIPANTS;
      };
      const addOther = (name: string) => {
        const field = textField(`create-event-name-${++nameIds}`, name, NAME_MAX_BYTES);
        field.input.placeholder = 'Name';
        const remove = h(
          'button',
          { type: 'button', class: 'create-event__remove' },
          icon('M6 6l12 12M18 6 6 18'),
        );
        const item = h(
          'li',
          { class: 'create-event__other' },
          h('div', { class: 'create-event__other-row' }, field.input, remove),
          field.below,
        );
        const other = { item, input: field.input, remove };
        remove.addEventListener(
          'click',
          () => {
            const index = otherFields.indexOf(other);
            otherFields.splice(index, 1);
            item.remove();
            showRoster();
            // Focus goes to what took the field's place.
            (otherFields[index]?.input ?? addPerson).focus();
          },
          { signal },
        );
        otherFields.push(other);
        others.append(item);
        return other;
      };
      for (const name of form.names.slice(1)) addOther(name);
      showRoster();
      addPerson.addEventListener(
        'click',
        () => {
          const other = addOther('');
          showRoster();
          other.input.focus();
        },
        { signal },
      );

      main = h(
        'main',
        { class: 'page create-event' },
        h('h1', {}, 'Create an event'),
        h(
          'form',
          { class: 'create-event__form', novalidate: '' },
          section('title', h('label', { for: title.input.id }, 'Title'), title.input, title.below),
          section('dates', 'Dates', calendar),
          section(
            'times',
            'Times',
            h(
              'div',
              { class: 'create-event__times' },
              h(
                'div',
                { class: 'create-event__field' },
                h('label', { class: 'create-event__label', for: start.id }, 'Start'),
                start,
              ),
              h(
                'div',
                { class: 'create-event__field' },
                h('label', { class: 'create-event__label', for: end.id }, 'End'),
                end,
              ),
            ),
          ),
          section(
            'people',
            'People',
            h(
              'div',
              { class: 'create-event__field' },
              h('label', { class: 'create-event__label', for: hostName.input.id }, 'Your name'),
              hostName.input,
              hostName.below,
            ),
            others,
            addPerson,
          ),
          h('button', { class: 'create-event__next', type: 'submit' }, 'Next: your availability'),
        ),
      );
      root.append(main);

      const monthCalendar = mountMonthCalendar(calendar, {
        today,
        selected: form.dates,
        onChange: () => {},
      });
      disposeCalendar = monthCalendar.dispose;
    },
    dispose() {
      listening?.abort();
      listening = undefined;
      disposeCalendar?.();
      disposeCalendar = undefined;
      main?.remove();
      main = undefined;
    },
  };
}
