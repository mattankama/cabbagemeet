/**
 * The drag state machine (ADR-0009, ADR-0010): how a pointer drag, a tap or a keyboard
 * rectangle paints your selection. No DOM: the caller hit-tests and passes in places.
 *
 * - The first slot pressed decides add or remove.
 * - A drag paints a rectangle: every slot between the first slot and the current one.
 *   Slots that leave the rectangle go back to how they were before the drag.
 * - A tap (down, then up with no move) toggles one slot.
 * - Painting is live and final: `cancel` keeps what was painted, exactly like `up`.
 * - Only the pointer that started the drag counts. A `down` from a non-primary pointer,
 *   or any input from another pointer, is ignored.
 */
import type { SlotIndex } from '../event/event';
import { type Place, slotIndexAt } from './grid-keys';

/** Your selection: one entry per slot, indexed by `SlotIndex`, 1 when selected. */
export type Selection = Uint8Array;

export type DragInput =
  | { type: 'down'; pointerId: number; isPrimary: boolean; place: Place }
  | { type: 'move'; pointerId: number; place: Place }
  | { type: 'up'; pointerId: number }
  | { type: 'cancel'; pointerId: number };

export interface DragStep {
  /** The slots whose selection changed in this step. */
  changed: SlotIndex[];
  /** The input was ignored: another pointer, a non-primary pointer, or no drag. */
  ignored: boolean;
}

type State =
  | { kind: 'idle' }
  | {
      kind: 'dragging';
      pointerId: number;
      value: 0 | 1;
      anchor: Place;
      current: Place;
      /** The selection at drag start: slots leaving the rectangle go back to it. */
      snapshot: Selection;
    };

export interface DragMachine {
  /** The pointer that's painting, if a drag is running. */
  readonly pointerId: number | undefined;
  step(input: DragInput): DragStep;
}

/** A machine that paints `selection` in place, for a grid of `slotsPerDate` slots a date. */
export function createDragMachine(selection: Selection, slotsPerDate: number): DragMachine {
  let state: State = { kind: 'idle' };
  const indexOf = (place: Place) => slotIndexAt(place, slotsPerDate);
  const ignored = (): DragStep => ({ changed: [], ignored: true });

  /** Moves the rectangle's far corner to `to`, repainting only the slots that change. */
  const rectangleTo = (drag: Extract<State, { kind: 'dragging' }>, to: Place): DragStep => {
    const before = bounds(drag.anchor, drag.current);
    const after = bounds(drag.anchor, to);
    drag.current = to;
    const changed: SlotIndex[] = [];
    // Every slot in either rectangle: those in the new one take the drag's value, the
    // others go back to their state before the drag.
    const either = bounds(
      {
        dateIndex: Math.min(before.date0, after.date0),
        slotInDate: Math.min(before.slot0, after.slot0),
      },
      {
        dateIndex: Math.max(before.date1, after.date1),
        slotInDate: Math.max(before.slot1, after.slot1),
      },
    );
    for (let dateIndex = either.date0; dateIndex <= either.date1; dateIndex++) {
      for (let slotInDate = either.slot0; slotInDate <= either.slot1; slotInDate++) {
        const index = indexOf({ dateIndex, slotInDate });
        const inside =
          dateIndex >= after.date0 &&
          dateIndex <= after.date1 &&
          slotInDate >= after.slot0 &&
          slotInDate <= after.slot1;
        const value = inside ? drag.value : (drag.snapshot[index] ?? 0);
        if (selection[index] !== value) {
          selection[index] = value;
          changed.push(index);
        }
      }
    }
    return { changed, ignored: false };
  };

  return {
    get pointerId() {
      return state.kind === 'dragging' ? state.pointerId : undefined;
    },
    step(input) {
      switch (input.type) {
        case 'down': {
          if (state.kind === 'dragging' || !input.isPrimary) return ignored();
          const index = indexOf(input.place);
          const value = selection[index] ? 0 : 1;
          state = {
            kind: 'dragging',
            pointerId: input.pointerId,
            value,
            anchor: input.place,
            current: input.place,
            snapshot: selection.slice(),
          };
          selection[index] = value;
          return { changed: [index], ignored: false };
        }
        case 'move':
          if (state.kind !== 'dragging' || input.pointerId !== state.pointerId) return ignored();
          return rectangleTo(state, input.place);
        case 'up':
        case 'cancel':
          if (state.kind !== 'dragging' || input.pointerId !== state.pointerId) return ignored();
          state = { kind: 'idle' };
          return { changed: [], ignored: false };
      }
    },
  };
}

/** The rectangle with corners `a` and `b`: its first and last date index and slot in the date. */
function bounds(a: Place, b: Place) {
  return {
    date0: Math.min(a.dateIndex, b.dateIndex),
    date1: Math.max(a.dateIndex, b.dateIndex),
    slot0: Math.min(a.slotInDate, b.slotInDate),
    slot1: Math.max(a.slotInDate, b.slotInDate),
  };
}
