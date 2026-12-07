import {
  type AvailabilityGrid,
  mountAvailabilityGrid,
} from '../../availability-grid/availability-grid';
import type { EventValue, Response, RosterIndex, SlotIndex } from '../../event/event';
import { heatmapSlots } from '../heatmap-slots';
import type { Screen } from '../screen';
import { timeZoneNote } from '../time-zone-note';
import './availability-entry.css';

/** One element, with its class and text. */
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** "2 of 3 others have responded", counting everyone on the roster but `rosterIndex`. */
function othersCaption(event: EventValue, rosterIndex: RosterIndex): string {
  const others = event.participants.filter((_, index) => index !== rosterIndex);
  const responded = others.filter(({ response }) => response !== null).length;
  return responded === 0
    ? 'No one else has responded yet.'
    : `${responded} of ${others.length} others have responded`;
}

/** A button with its class and label. */
function button(className: string, label: string) {
  const node = element('button', className, label);
  node.type = 'button';
  return node;
}

export interface AvailabilityEntryOptions {
  /** Called once, with the slots marked, when the participant submits their response. */
  readonly onSubmit?: (response: Response) => void;
}

/**
 * The availability entry screen, for the pending participant at `rosterIndex` on the
 * roster: they mark the slots when they're free on the combined grid, over the heatmap of
 * the other participants' responses, then submit. A response with no slots marked is
 * submitted only once they've said so.
 */
export function availabilityEntryScreen(
  event: EventValue,
  rosterIndex: RosterIndex,
  { onSubmit }: AvailabilityEntryOptions = {},
): Screen {
  let main: HTMLElement | undefined;
  let grid: AvailabilityGrid | undefined;
  let selection: ReadonlySet<SlotIndex> = new Set();
  let submitted = false;

  const submit = () => {
    if (submitted) return;
    submitted = true;
    onSubmit?.(selection);
  };

  /** "Submit anyway?" A `<dialog>` that closes with the button's value as its return value. */
  const confirmEmpty = () => {
    const dialog = element('dialog', 'availability-entry__confirm');
    const question = element(
      'p',
      'availability-entry__question',
      "You haven't marked any times. Submit anyway?",
    );
    question.id = 'availability-entry-question';
    dialog.setAttribute('aria-labelledby', question.id);
    const actions = element('form', 'availability-entry__actions');
    actions.method = 'dialog';
    const submitAnyway = element('button', 'availability-entry__secondary', 'Submit anyway');
    submitAnyway.value = 'submit';
    // Keeping on is the safe choice, so it has focus when the dialog opens.
    const keepEditing = element('button', 'availability-entry__primary', 'Keep editing');
    keepEditing.value = 'keep-editing';
    keepEditing.autofocus = true;
    actions.append(submitAnyway, keepEditing);
    dialog.append(question, actions);
    dialog.addEventListener('close', () => {
      if (dialog.returnValue === 'submit') submit();
    });
    return dialog;
  };

  return {
    render(root) {
      const name = event.participants[rosterIndex]?.name ?? '';

      const title = element('h1', '', event.title);
      title.dir = 'auto';

      const answeringAs = element('p', 'availability-entry__as', 'Answering as ');
      const who = element('bdi', 'availability-entry__name', name);
      answeringAs.append(who);

      const caption = element(
        'p',
        'availability-entry__caption',
        othersCaption(event, rosterIndex),
      );
      const gridContainer = element('div', 'availability-entry__grid');

      const note = element(
        'p',
        'availability-entry__note',
        "You can't change your response after you submit.",
      );
      note.id = 'availability-entry-note';
      const submitButton = button('availability-entry__primary', 'Submit');
      submitButton.setAttribute('aria-describedby', note.id);
      const dialog = confirmEmpty();
      submitButton.addEventListener('click', () => {
        if (selection.size > 0) return submit();
        dialog.returnValue = '';
        dialog.showModal();
      });
      const submitting = element('div', 'availability-entry__submit');
      submitting.append(submitButton, note, dialog);

      main = element('main', 'page availability-entry');
      main.append(title, answeringAs, ...timeZoneNote(event), caption, gridContainer, submitting);
      root.append(main);

      grid = mountAvailabilityGrid(gridContainer, {
        label: 'Your availability',
        dates: event.dates,
        timeWindow: event.timeWindow,
        mode: 'entry',
        slots: heatmapSlots(event, { except: rosterIndex }),
        selection,
        onSelectionChange(changed) {
          selection = changed;
        },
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
