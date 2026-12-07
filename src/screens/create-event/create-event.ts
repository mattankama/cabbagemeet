import {
  createEvent,
  DEFAULT_TIME_WINDOW,
  type EventProblem,
  type EventValue,
  HOST,
  type IsoDate,
  MAX_DATES,
  MAX_PARTICIPANTS,
  NAME_MAX_BYTES,
  TITLE_MAX_BYTES,
  type TimeWindow,
} from '../../event/event';
import { mountMonthCalendar } from '../../month-calendar/month-calendar';
import { clockTime } from '../host-clock';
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

/** An empty form: no title or dates, the default time window, and blank names for the host and one other. */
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

/** What the form says about a problem, next to its field. */
function problemMessage(problem: EventProblem): string {
  switch (problem.field) {
    case 'title':
      return problem.kind === 'blank' ? 'Add a title.' : 'Shorten the title.';
    case 'dates':
      // The calendar keeps to today onward and to the most dates, so only "none" is likely.
      if (problem.kind === 'none') return 'Pick at least one date.';
      if (problem.kind === 'too-many') return `Pick at most ${MAX_DATES} dates.`;
      return 'Pick dates from today onward.';
    case 'time-window':
      // The selects offer whole hours within the day, so the end is all that can be wrong.
      return 'End the time window after it starts.';
    case 'name':
      if (problem.kind === 'duplicate') return "Two people can't have the same name.";
      if (problem.kind === 'too-long') return 'Shorten this name.';
      // The host's own name can't be removed.
      return problem.index === HOST ? 'Add your name.' : 'Add a name or remove this field.';
    case 'roster':
      return problem.kind === 'too-few'
        ? 'Add at least one other person.'
        : `Remove people until there are ${MAX_PARTICIPANTS}.`;
  }
}

/** Builds an element with attributes and children. `class` sets its class. */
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

/** A select of whole hours, `from` to `to`, in the device's time format, with `selected` picked. */
function hourSelect(id: string, from: number, to: number, selected: number) {
  const select = h('select', { id, class: 'create-event__select' });
  for (let hour = from; hour <= to; hour++) {
    const label = hour === 24 ? 'Midnight' : clockTime(hour * 60);
    const option = h('option', { value: String(hour) }, label);
    option.selected = hour === selected;
    select.append(option);
  }
  return select;
}

/** Where a problem shows: a message under a control, and the control's description. */
interface ProblemSlot {
  readonly message: HTMLElement;
  show(text: string | undefined): void;
}

/**
 * A message for `control`, empty until a problem shows. It comes first in the control's
 * description, before anything already there, such as a counter.
 */
function problemSlot(control: HTMLElement): ProblemSlot {
  const message = h('p', { id: `${control.id}-problem`, class: 'create-event__problem' });
  message.hidden = true;
  const describedBy = [message.id, control.getAttribute('aria-describedby')];
  control.setAttribute('aria-describedby', describedBy.filter(Boolean).join(' '));
  const invalidable = !(control instanceof HTMLButtonElement);
  return {
    message,
    show(text) {
      message.textContent = text ?? '';
      message.hidden = text === undefined;
      if (!invalidable) return;
      if (text === undefined) control.removeAttribute('aria-invalid');
      else control.setAttribute('aria-invalid', 'true');
    },
  };
}

/** A name field on the roster: its input and where its problems show. */
interface NameField {
  readonly input: HTMLInputElement;
  readonly problem: ProblemSlot;
}

/**
 * The create-event form: a title, dates, a time window and the roster. "Next: your
 * availability" shows every problem next to its field, or, when there are none, hands the
 * new event to `onNext`.
 */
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

      /** A text field, with its problem and counter under it. A change clears its problem. */
      const textField = (id: string, value: string, maxBytes: number) => {
        let problem: ProblemSlot | undefined;
        const clear = () => problem?.show(undefined);
        const { input, counter } = byteLimitedInput(id, value, maxBytes, clear, signal);
        input.setAttribute('aria-describedby', counter.id);
        problem = problemSlot(input);
        const below = h('div', { class: 'create-event__below' }, problem.message, counter);
        return { input, problem, below };
      };

      const title = textField('create-event-title', form.title, TITLE_MAX_BYTES);

      // Dates picked before today can't be offered any more.
      let dates: readonly IsoDate[] = form.dates.filter((date) => date >= today);
      const calendar = h('div', { class: 'create-event__calendar' });

      const start = hourSelect('create-event-start', 0, 23, form.timeWindow.start);
      const end = hourSelect('create-event-end', 1, 24, form.timeWindow.end);
      const timeProblem = problemSlot(end);
      for (const select of [start, end]) {
        select.addEventListener('change', () => timeProblem.show(undefined), { signal });
      }

      const hostName = textField('create-event-name-0', form.names[0] ?? '', NAME_MAX_BYTES);

      // The other participants' names: a field each, with a button that removes it.
      const others = h('ul', { class: 'create-event__others', role: 'list' });
      const addPerson = h(
        'button',
        { id: 'create-event-add-person', type: 'button', class: 'create-event__add' },
        icon('M12 5v14M5 12h14'),
        'Add a person',
      );
      const rosterProblem = problemSlot(addPerson);
      const otherFields: (NameField & { readonly remove: HTMLElement })[] = [];
      let nameIds = 0;
      /** Labels the fields by their place on the roster, where the host is person 1. */
      const showRoster = () => {
        otherFields.forEach(({ input, remove }, index) => {
          input.setAttribute('aria-label', `Person ${index + 2}`);
          remove.setAttribute('aria-label', `Remove person ${index + 2}`);
        });
        addPerson.disabled = 1 + otherFields.length >= MAX_PARTICIPANTS;
      };
      /** Adds a name field. One the host adds fades in; one the form starts with doesn't. */
      const addOther = (name: string, added = false) => {
        const field = textField(`create-event-name-${++nameIds}`, name, NAME_MAX_BYTES);
        field.input.placeholder = 'Name';
        const remove = h(
          'button',
          { type: 'button', class: 'create-event__remove' },
          icon('M6 6l12 12M18 6 6 18'),
        );
        const item = h(
          'li',
          added
            ? { class: 'create-event__other', 'data-added': '' }
            : { class: 'create-event__other' },
          h('div', { class: 'create-event__other-row' }, field.input, remove),
          field.below,
        );
        const other = { input: field.input, problem: field.problem, remove };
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
          const other = addOther('', true);
          showRoster();
          rosterProblem.show(undefined);
          other.input.focus();
        },
        { signal },
      );

      const formElement = h(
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
              h('span', { class: 'create-event__select-box' }, start),
            ),
            h(
              'div',
              { class: 'create-event__field' },
              h('label', { class: 'create-event__label', for: end.id }, 'End'),
              h('span', { class: 'create-event__select-box' }, end),
            ),
          ),
          timeProblem.message,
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
          h('div', { class: 'create-event__field' }, addPerson, rosterProblem.message),
        ),
        h('button', { class: 'create-event__next', type: 'submit' }, 'Next: your availability'),
      );
      main = h('main', { class: 'page create-event' }, h('h1', {}, 'Create an event'), formElement);
      root.append(main);

      const monthCalendar = mountMonthCalendar(calendar, {
        today,
        selected: dates,
        onChange: (selected) => {
          dates = selected;
          monthCalendar.showProblem(undefined);
        },
      });
      disposeCalendar = monthCalendar.dispose;

      /** The form as typed. */
      const typed = (): CreateEventForm => ({
        title: title.input.value,
        dates,
        timeWindow: { start: Number(start.value), end: Number(end.value) },
        names: [hostName, ...otherFields].map(({ input }) => input.value),
      });

      /** Shows a problem next to its field, and returns the control to fix it with. */
      const showProblem = (problem: EventProblem): HTMLElement | undefined => {
        const message = problemMessage(problem);
        switch (problem.field) {
          case 'title':
            title.problem.show(message);
            return title.input;
          case 'dates':
            monthCalendar.showProblem(message);
            // The calendar's one tab stop (APG roving tabindex).
            return calendar.querySelector<HTMLElement>('[role="grid"] [tabindex="0"]') ?? undefined;
          case 'time-window':
            timeProblem.show(message);
            return end;
          case 'name': {
            // The name fields are in roster order, the host's first.
            const field = [hostName, ...otherFields][problem.index];
            field?.problem.show(message);
            return field?.input;
          }
          case 'roster':
            rosterProblem.show(message);
            return addPerson;
        }
      };

      formElement.addEventListener(
        'submit',
        (event) => {
          event.preventDefault();
          const typedForm = typed();
          const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
          const result = createEvent({ ...typedForm, timeZone }, localToday());

          for (const field of [title, hostName, ...otherFields]) field.problem.show(undefined);
          monthCalendar.showProblem(undefined);
          timeProblem.show(undefined);
          rosterProblem.show(undefined);
          if (result.ok) {
            options.onNext?.(result.event, typedForm);
            return;
          }
          // The problems come in the form's order: focus goes to the first one's field.
          const controls = result.problems.map(showProblem);
          controls.find((control) => control !== undefined)?.focus();
        },
        { signal },
      );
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
