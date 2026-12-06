/**
 * Roving focus: a set of cells that is one tab stop, with keys moving focus between the
 * cells (the APG grid and date-picker patterns). The availability grid uses it, and the
 * month calendar reuses it (ADR-0006). It knows nothing about dates or slots: a cell is
 * found by its position, and the caller decides where each key goes.
 */

export interface RovingFocusOptions<Position> {
  /** Holds the cells. Key presses and focus inside it are handled here. */
  container: HTMLElement;
  /**
   * The position that holds the tab stop at first. Every cell is expected to start
   * with `tabindex="-1"`; this one is given `tabindex="0"`.
   */
  initial: Position;
  /** The cell at a position. */
  cellAt(position: Position): HTMLElement;
  /** The position of an element, or `undefined` when it isn't a cell. */
  positionOf(element: Element): Position | undefined;
  /**
   * Where a key press moves focus from `from`, or `undefined` to leave the key to the
   * browser. Returning `from` itself keeps focus there and still consumes the key.
   */
  keyTarget(from: Position, event: KeyboardEvent): Position | undefined;
  /** Focuses a cell after a key press. By default, `cell.focus()`. */
  focus?(cell: HTMLElement, position: Position): void;
}

export interface RovingFocus<Position> {
  /** The position that holds the tab stop. */
  readonly position: Position;
  /** Moves the tab stop to `position`, and focuses it when `focus` is set. */
  moveTo(position: Position, options?: { focus?: boolean }): void;
  /** Stops listening. The cells keep their `tabindex`. */
  dispose(): void;
}

export function createRovingFocus<Position>(
  options: RovingFocusOptions<Position>,
): RovingFocus<Position> {
  const { container, cellAt, positionOf, keyTarget } = options;
  const focusCell = options.focus ?? ((cell: HTMLElement) => cell.focus());
  const listening = new AbortController();

  let position = options.initial;
  let cell = cellAt(position);
  cell.tabIndex = 0;

  const moveTo = (next: Position, { focus = false } = {}) => {
    const nextCell = cellAt(next);
    if (nextCell !== cell) {
      cell.tabIndex = -1;
      nextCell.tabIndex = 0;
    }
    position = next;
    cell = nextCell;
    if (focus) focusCell(nextCell, next);
  };

  container.addEventListener(
    'keydown',
    (event) => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const from = positionOf(event.target);
      if (from === undefined) return;
      const target = keyTarget(from, event);
      if (target === undefined) return;
      event.preventDefault();
      moveTo(target, { focus: true });
    },
    { signal: listening.signal },
  );

  // A click, a tap or a script can focus a cell too: the tab stop follows it.
  container.addEventListener(
    'focusin',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const focused = positionOf(event.target);
      if (focused !== undefined) moveTo(focused);
    },
    { signal: listening.signal },
  );

  return {
    get position() {
      return position;
    },
    moveTo,
    dispose() {
      listening.abort();
    },
  };
}
