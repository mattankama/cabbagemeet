// PROTOTYPE (throwaway). The drag state machine for the availability grid.
// Plain TypeScript, no DOM: the shape is meant to carry over to src/availability-grid/
// (ADR-0003), the code is not.
//
// Selection is one byte per slot, indexed col * rows + row (col = date index across the
// whole event, row = slot index within the time window).
//
// Rules it encodes (decided in step 3):
// - The first slot pressed decides add or remove.
// - rect: every slot between the first slot and the pointer is painted; slots that leave
//   the rectangle go back to how they were before the drag.
// - free: only the slots on the pointer's path are painted.
// - Painting is live and final: `cancel` keeps what was painted, exactly like `up`.
// - Only the pointer that started the drag counts; non-primary pointers are ignored.

export type DragShape = "rect" | "free";

export interface Cell {
  col: number;
  row: number;
}

export type DragInput =
  | { type: "down"; pointerId: number; isPrimary: boolean; cell: Cell }
  | { type: "move"; pointerId: number; path: Cell[] } // last element = current cell
  | { type: "up"; pointerId: number }
  | { type: "cancel"; pointerId: number };

export interface DragStep {
  /** Slot indices whose selection changed in this step. */
  changed: number[];
  /** The input was ignored (another pointer, non-primary pointer, or no drag). */
  ignored: boolean;
}

type State =
  | { kind: "idle" }
  | {
      kind: "dragging";
      pointerId: number;
      value: 0 | 1;
      anchor: Cell;
      current: Cell;
      snapshot: Uint8Array; // selection at drag start, for rect restore
    };

export class DragMachine {
  private state: State = { kind: "idle" };

  constructor(
    private readonly selection: Uint8Array,
    private readonly rows: number,
    private readonly shape: DragShape,
  ) {}

  get dragging(): boolean {
    return this.state.kind === "dragging";
  }

  get activePointerId(): number | null {
    return this.state.kind === "dragging" ? this.state.pointerId : null;
  }

  step(input: DragInput): DragStep {
    const s = this.state;
    switch (input.type) {
      case "down": {
        if (s.kind === "dragging" || !input.isPrimary) return ignored();
        const i = this.index(input.cell);
        const value: 0 | 1 = this.selection[i] ? 0 : 1;
        this.state = {
          kind: "dragging",
          pointerId: input.pointerId,
          value,
          anchor: input.cell,
          current: input.cell,
          snapshot: this.selection.slice(),
        };
        this.selection[i] = value;
        return { changed: [i], ignored: false };
      }
      case "move": {
        if (s.kind !== "dragging" || input.pointerId !== s.pointerId) return ignored();
        if (input.path.length === 0) return { changed: [], ignored: false };
        return this.shape === "rect" ? this.rectTo(s, input.path[input.path.length - 1]) : this.paint(s, input.path);
      }
      case "up":
      case "cancel": {
        if (s.kind !== "dragging" || input.pointerId !== s.pointerId) return ignored();
        this.state = { kind: "idle" };
        return { changed: [], ignored: false };
      }
    }
  }

  private index(c: Cell): number {
    return c.col * this.rows + c.row;
  }

  private rectTo(s: Extract<State, { kind: "dragging" }>, to: Cell): DragStep {
    const old = bounds(s.anchor, s.current);
    const next = bounds(s.anchor, to);
    s.current = to;
    const changed: number[] = [];
    const c0 = Math.min(old.c0, next.c0);
    const c1 = Math.max(old.c1, next.c1);
    const r0 = Math.min(old.r0, next.r0);
    const r1 = Math.max(old.r1, next.r1);
    for (let col = c0; col <= c1; col++) {
      for (let row = r0; row <= r1; row++) {
        const i = col * this.rows + row;
        const inside = col >= next.c0 && col <= next.c1 && row >= next.r0 && row <= next.r1;
        const want = inside ? s.value : s.snapshot[i];
        if (this.selection[i] !== want) {
          this.selection[i] = want;
          changed.push(i);
        }
      }
    }
    return { changed, ignored: false };
  }

  private paint(s: Extract<State, { kind: "dragging" }>, path: Cell[]): DragStep {
    const changed: number[] = [];
    for (const c of path) {
      const i = this.index(c);
      if (this.selection[i] !== s.value) {
        this.selection[i] = s.value;
        changed.push(i);
      }
    }
    s.current = path[path.length - 1];
    return { changed, ignored: false };
  }
}

function bounds(a: Cell, b: Cell) {
  return {
    c0: Math.min(a.col, b.col),
    c1: Math.max(a.col, b.col),
    r0: Math.min(a.row, b.row),
    r1: Math.max(a.row, b.row),
  };
}

function ignored(): DragStep {
  return { changed: [], ignored: true };
}
