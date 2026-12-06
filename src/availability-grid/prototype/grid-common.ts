// PROTOTYPE (throwaway). Pieces both grid variants share: labels, slots, painting.

import type { DragShape } from "./drag-machine";
import { DATES, type FakeEvent } from "./fake-event";
import type { PointerLog } from "./grid-pointer";

export interface GridContext {
  ev: FakeEvent;
  selection: Uint8Array;
  shape: DragShape;
  autoscroll: boolean;
  log: PointerLog;
  /** The floating prototype bar, so auto-scroll treats its top as the visible bottom. */
  bar(): HTMLElement | null;
}

export interface GridHandle {
  dispose(): void;
  /** Rendered column width in px, for the readout. */
  colWidth(): number;
  /** E only: "page 1/3". */
  pageInfo?(): string;
}

export const GUTTER_W = 44; // px, matches --gutter-w in styles.css

const hourFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric" });
const dayFmt = new Intl.DateTimeFormat(undefined, { day: "numeric" });
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const weekdayNarrow = new Intl.DateTimeFormat(undefined, { weekday: "narrow" });

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Hour labels, one per hour, each spanning two 30-minute rows. */
export function buildGutter(gutter: HTMLElement, ev: FakeEvent): void {
  for (let h = ev.startHour; h < ev.endHour; h++) {
    gutter.append(el("div", "time", hourFmt.format(new Date(2027, 0, 1, h))));
  }
}

export function buildDateHead(date: Date, narrow: boolean): HTMLElement {
  const d = el("div", "date");
  d.append(
    el("span", "date-wd", (narrow ? weekdayNarrow : weekdayShort).format(date)),
    el("span", "date-day", dayFmt.format(date)),
  );
  return d;
}

export function rangeLabel(from: number, to: number): string {
  const f = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
  return f.formatRange ? f.formatRange(DATES[from], DATES[to]) : `${f.format(DATES[from])} – ${f.format(DATES[to])}`;
}

/** Slots for columns [colStart, colStart + count), column-major, appended to `cells`.
 *  Returns the slot elements indexed by event-wide slot index (sparse outside the range). */
export function buildSlots(
  cells: HTMLElement,
  ev: FakeEvent,
  selection: Uint8Array,
  colStart: number,
  count: number,
): HTMLElement[] {
  const byIndex: HTMLElement[] = [];
  const frag = document.createDocumentFragment();
  for (let col = colStart; col < colStart + count; col++) {
    for (let row = 0; row < ev.rows; row++) {
      const i = col * ev.rows + row;
      const s = el("div", "slot");
      s.dataset.heat = String(ev.heat[i]);
      if (selection[i]) s.dataset.sel = "";
      byIndex[i] = s;
      frag.append(s);
    }
  }
  cells.append(frag);
  return byIndex;
}

export function paint(byIndex: HTMLElement[], selection: Uint8Array, indices: number[]): void {
  for (const i of indices) {
    const s = byIndex[i];
    if (!s) continue;
    if (selection[i]) s.dataset.sel = "";
    else delete s.dataset.sel;
  }
}

export function barTop(ctx: GridContext): number {
  const b = ctx.bar();
  return b ? b.getBoundingClientRect().top : innerHeight;
}
