import { element, icon } from '../../dom/dom';
import {
  clockTime,
  createEvent,
  DEFAULT_TIME_WINDOW,
  type EventDraft,
  type EventProblem,
  type EventValue,
  HOST,
  type IsoDate,
  MAX_DATES,
  MAX_PARTICIPANTS,
  NAME_MAX_BYTES,
  TITLE_MAX_BYTES,
} from '../../event/event';
import { mountMonthCalendar } from '../../month-calendar/month-calendar';
import type { Screen } from '../screen';
import { byteLimitedInput } from './byte-limited-input';
import './create-event.css';

/**
 * The create-event form as the host left it, with every field as typed: an event draft
 * without the time zone, which comes from the device. Its dates are in date order. The app
 * keeps it in memory and passes it back in, so Back from the host's entry screen shows the
 * form again.
 */
export type CreateEventForm = Omit<EventDraft, 'timeZone'>;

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

/** A labelled section of the form, with its heading. */
function section(name: string, heading: Node | string, ...children: Node[]) {
  const headingId = `create-event-${name}-heading`;
  return element(
    'section',
    { class: 'create-event__section', 'aria-labelledby': headingId },
    element('h2', { id: headingId }, heading),
    ...children,
  );
}

/** A select of whole hours, `from` to `to`, in the device's time format, with `selected` picked. */
function hourSelect(id: string, from: number, to: number, selected: number) {
  const select = element('select', { id, class: 'create-event__select' });
  for (let hour = from; hour <= to; hour++) {
    const label = hour === 24 ? 'Midnight' : clockTime(hour * 60);
    const option = element('option', { value: String(hour) }, label);
    option.selected = hour === selected;
    select.append(option);
  }
  return select;
}

/**
 * A control's problem message: the message element under the control, which is also the
 * first part of the control's description, and a way to show or clear its text.
 */
interface ProblemMessage {
  readonly message: HTMLElement;
  show(text: string | undefined): void;
}

/**
 * A problem message for `control`, empty until a problem shows. It comes first in the
 * control's description, before anything already there, such as a counter.
 */
function problemMessage(control: HTMLElement): ProblemMessage {
  const message = element('p', { id: `${control.id}-problem`, class: 'create-event__problem' });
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
  readonly problem: ProblemMessage;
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
        // Every edit clears the problem, and may show or hide the counter.
        const clear = () => problem.show(undefined);
        const { input, counter } = byteLimitedInput(id, value, maxBytes, clear, signal);
        input.setAttribute('aria-describedby', counter.id);
        const message = problemMessage(input);
        const below = element('div', { class: 'create-event__below' }, message.message, counter);
        // What's under the field hides while its problem and its counter both do, so it
        // takes no space. The script does this rather than :has(), which Firefox has only
        // from 121, above the browser floor of 114 (ADR-0002).
        const problem: ProblemMessage = {
          message: message.message,
          show(text) {
            message.show(text);
            below.hidden = message.message.hidden && counter.hidden;
          },
        };
        problem.show(undefined);
        return { input, problem, below };
      };

      const title = textField('create-event-title', form.title, TITLE_MAX_BYTES);

      // Dates picked before today can't be offered any more.
      let dates: readonly IsoDate[] = form.dates.filter((date) => date >= today);
      const calendar = element('div', { class: 'create-event__calendar' });

      const start = hourSelect('create-event-start', 0, 23, form.timeWindow.start);
      const end = hourSelect('create-event-end', 1, 24, form.timeWindow.end);
      const timeProblem = problemMessage(end);
      for (const select of [start, end]) {
        select.addEventListener('change', () => timeProblem.show(undefined), { signal });
      }

      const hostName = textField('create-event-name-0', form.names[0] ?? '', NAME_MAX_BYTES);

      // The other participants' names: a field each, with a button that removes it.
      const others = element('ul', { class: 'create-event__others', role: 'list' });
      const addPerson = element(
        'button',
        { id: 'create-event-add-person', type: 'button', class: 'create-event__add' },
        icon('M12 5v14M5 12h14'),
        'Add a person',
      );
      const rosterProblem = problemMessage(addPerson);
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
        const remove = element(
          'button',
          { type: 'button', class: 'create-event__remove' },
          icon('M6 6l12 12M18 6 6 18'),
        );
        const item = element(
          'li',
          added
            ? { class: 'create-event__other', 'data-added': '' }
            : { class: 'create-event__other' },
          element('div', { class: 'create-event__other-row' }, field.input, remove),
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

      const formElement = element(
        'form',
        { class: 'create-event__form', novalidate: '' },
        section(
          'title',
          element('label', { for: title.input.id }, 'Title'),
          title.input,
          title.below,
        ),
        section('dates', 'Dates', calendar),
        section(
          'times',
          'Times',
          element(
            'div',
            { class: 'create-event__times' },
            element(
              'div',
              { class: 'create-event__field' },
              element('label', { class: 'create-event__label', for: start.id }, 'Start'),
              element('span', { class: 'create-event__select-box' }, start),
            ),
            element(
              'div',
              { class: 'create-event__field' },
              element('label', { class: 'create-event__label', for: end.id }, 'End'),
              element('span', { class: 'create-event__select-box' }, end),
            ),
          ),
          timeProblem.message,
        ),
        section(
          'people',
          'People',
          element(
            'div',
            { class: 'create-event__field' },
            element('label', { class: 'create-event__label', for: hostName.input.id }, 'Your name'),
            hostName.input,
            hostName.below,
          ),
          others,
          element('div', { class: 'create-event__field' }, addPerson, rosterProblem.message),
        ),
        element(
          'button',
          { class: 'create-event__next', type: 'submit' },
          'Next: your availability',
        ),
      );
      main = element(
        'main',
        { class: 'page create-event' },
        element('h1', {}, 'Create an event'),
        formElement,
      );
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

      /**
       * Shows what the form says about a problem next to its field, and returns the control
       * to fix it with.
       */
      const showProblem = (problem: EventProblem): HTMLElement | undefined => {
        switch (problem.field) {
          case 'title':
            title.problem.show(problem.kind === 'blank' ? 'Add a title.' : 'Shorten the title.');
            return title.input;
          case 'dates':
            // The calendar keeps to today onward and to the most dates, so only "none" is
            // likely.
            monthCalendar.showProblem(
              problem.kind === 'none'
                ? 'Pick at least one date.'
                : problem.kind === 'too-many'
                  ? `Pick at most ${MAX_DATES} dates.`
                  : 'Pick dates from today onward.',
            );
            // The calendar's one tab stop (APG roving tabindex).
            return calendar.querySelector<HTMLElement>('[role="grid"] [tabindex="0"]') ?? undefined;
          case 'time-window':
            // The selects offer whole hours within the day, so the end is all that can be wrong.
            timeProblem.show('End the time window after it starts.');
            return end;
          case 'name': {
            // The name fields are in roster order, the host's first.
            const field = [hostName, ...otherFields][problem.index];
            // The host's own name can't be removed.
            const blank =
              problem.index === HOST ? 'Add your name.' : 'Add a name or remove this field.';
            field?.problem.show(
              problem.kind === 'duplicate'
                ? "Two people can't have the same name."
                : problem.kind === 'too-long'
                  ? 'Shorten this name.'
                  : blank,
            );
            return field?.input;
          }
          case 'roster':
            rosterProblem.show(
              problem.kind === 'too-few'
                ? 'Add at least one other person.'
                : `Remove people until there are ${MAX_PARTICIPANTS}.`,
            );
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
