import {
  type AvailabilityGrid,
  mountAvailabilityGrid,
} from '../../availability-grid/availability-grid';
import { element } from '../../dom/dom';
import type { EventValue, Response, RosterIndex, SlotIndex } from '../../event/event';
import { heatmapSlots } from '../heatmap-slots';
import type { Screen } from '../screen';
import { timeZoneNote } from '../time-zone-note';
import './availability-entry.css';

/** "2 of 3 others have responded", counting everyone on the roster but `rosterIndex`. */
function othersCaption(event: EventValue, rosterIndex: RosterIndex): string {
  const others = event.participants.filter((_, index) => index !== rosterIndex);
  const responded = others.filter(({ response }) => response !== null).length;
  return responded === 0
    ? 'No one else has responded yet.'
    : `${responded} of ${others.length} others have responded`;
}

export interface AvailabilityEntryOptions {
  /**
   * Called with the slots marked when the participant submits their response. It resolves
   * to whether the submit finished: until one that didn't, Submit does nothing more.
   */
  readonly onSubmit?: (response: Response) => Promise<{ readonly ok: boolean }>;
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

  const submit = async () => {
    if (submitted || !onSubmit) return;
    submitted = true;
    const { ok } = await onSubmit(selection);
    // A submit that couldn't finish lets the participant submit again.
    if (!ok) submitted = false;
  };

  /** "Submit anyway?" A `<dialog>` that closes with the button's value as its return value. */
  const confirmEmpty = () => {
    const dialog = element('dialog', { class: 'availability-entry__confirm' });
    const question = element(
      'p',
      { class: 'availability-entry__question' },
      "You haven't marked any times. Submit anyway?",
    );
    question.id = 'availability-entry-question';
    dialog.setAttribute('aria-labelledby', question.id);
    const actions = element('form', { class: 'availability-entry__actions' });
    actions.method = 'dialog';
    const submitAnyway = element(
      'button',
      { class: 'availability-entry__secondary' },
      'Submit anyway',
    );
    submitAnyway.value = 'submit';
    // Keeping on is the safe choice, so it has focus when the dialog opens.
    const keepEditing = element('button', { class: 'availability-entry__primary' }, 'Keep editing');
    keepEditing.value = 'keep-editing';
    keepEditing.autofocus = true;
    actions.append(submitAnyway, keepEditing);
    dialog.append(question, actions);
    dialog.addEventListener('close', () => {
      if (dialog.returnValue === 'submit') void submit();
    });
    return dialog;
  };

  return {
    render(root) {
      const name = event.participants[rosterIndex]?.name ?? '';

      const title = element('h1', {}, event.title);
      title.dir = 'auto';

      const answeringAs = element('p', { class: 'availability-entry__as' }, 'Answering as ');
      const who = element('bdi', { class: 'availability-entry__name' }, name);
      answeringAs.append(who);

      const caption = element(
        'p',
        { class: 'availability-entry__caption' },
        othersCaption(event, rosterIndex),
      );
      const gridContainer = element('div', { class: 'availability-entry__grid' });

      const note = element(
        'p',
        { class: 'availability-entry__note' },
        "You can't change your response after you submit.",
      );
      note.id = 'availability-entry-note';
      const submitButton = element(
        'button',
        { class: 'availability-entry__primary', type: 'button' },
        'Submit',
      );
      submitButton.setAttribute('aria-describedby', note.id);
      const dialog = confirmEmpty();
      submitButton.addEventListener('click', () => {
        if (selection.size > 0) return void submit();
        dialog.returnValue = '';
        dialog.showModal();
      });
      const submitting = element('div', { class: 'availability-entry__submit' });
      submitting.append(submitButton, note, dialog);

      main = element('main', { class: 'page availability-entry' });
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
