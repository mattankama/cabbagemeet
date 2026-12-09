import type { HistoryEntry, TabHistory } from './screen-history';

/**
 * The tab's history, held in memory: the history seam's second adapter, which tests drive
 * in place of the browser's (ADR-0007). It keeps `TabHistory`'s contract, and lets a test
 * play the person: pressing Back and Forward, or opening an event link in the tab.
 */
export interface MemoryHistory extends TabHistory {
  /** Every entry in the tab's history, oldest first. */
  readonly entries: readonly HistoryEntry[];
  /** The place of the current entry in `entries`. */
  readonly index: number;
  /** The person presses Back. */
  pressBack(): void;
  /** The person presses Forward. */
  pressForward(): void;
  /** The person opens the event link for `payload` in this tab: a new entry with no state. */
  open(payload: string): void;
}

/** A tab's history in memory, with one entry: the event link for `payload`, with no state. */
export function memoryHistory(payload = ''): MemoryHistory {
  let entries: HistoryEntry[] = [{ payload, state: null }];
  let index = 0;
  const listeners = new Set<() => void>();

  const current = (): HistoryEntry => {
    const entry = entries[index];
    if (entry === undefined) throw new RangeError(`No history entry at ${index}`);
    return entry;
  };
  // The browser copies each state it keeps, so a later change to the object doesn't reach it.
  const entry = (state: unknown, payload: string | undefined): HistoryEntry => ({
    payload: payload ?? current().payload,
    state: structuredClone(state),
  });
  const moveTo = (to: number) => {
    if (to < 0 || to >= entries.length) return;
    index = to;
    for (const listener of listeners) listener();
  };

  return {
    get entries() {
      return entries;
    },
    get index() {
      return index;
    },
    current,
    push(state, payload) {
      entries = [...entries.slice(0, index + 1), entry(state, payload)];
      index++;
    },
    replace(state, payload) {
      entries = entries.map((old, i) => (i === index ? entry(state, payload) : old));
    },
    back() {
      // As in the browser, the tab is there only once the `popstate` has come, later.
      return new Promise((resolve) => {
        setTimeout(() => {
          index = Math.max(0, index - 1);
          resolve();
        });
      });
    },
    onMove(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    eventLink: (payload) => `https://cabbagemeet.test/cabbagemeet/#${payload}`,
    pressBack: () => moveTo(index - 1),
    pressForward: () => moveTo(index + 1),
    open(payload) {
      entries = [...entries.slice(0, index + 1), { payload, state: null }];
      moveTo(index + 1);
    },
  };
}
