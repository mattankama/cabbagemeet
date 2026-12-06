// PROTOTYPE (throwaway). Hit-testing by coordinate math, no DOM.
//
// Touch has implicit pointer capture (research §3.6), so event.target stays on the first
// slot for the whole drag. Instead, the caller reads fresh rects (every pointermove and
// every auto-scroll frame, because content moves under a still finger) and passes them in.
//
// "Content" coordinates are pixels from the top-left of the slot area, so they stay put
// while the page or the sideways scroller moves.

import type { Cell } from "./drag-machine";

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Geometry {
  /** Client rect of the slot area: col 0 / row 0 is its top-left corner. */
  cells: Rect;
  cols: number;
  rows: number;
  /** Event-wide date index of this surface's first column (E pages). */
  colOffset: number;
  /** Client rect where slots are actually visible: clipped by the sideways scroller,
   *  the sticky time gutter and date header, the floating bar and the viewport. */
  visible: Rect;
}

export function toContent(g: Geometry, clientX: number, clientY: number): Point {
  return { x: clientX - g.cells.left, y: clientY - g.cells.top };
}

function pitch(g: Geometry) {
  return {
    colW: (g.cells.right - g.cells.left) / g.cols,
    rowH: (g.cells.bottom - g.cells.top) / g.rows,
  };
}

/** The visible part of the slot area, in content coordinates, or null if none shows. */
function visibleContent(g: Geometry): Rect | null {
  const left = Math.max(g.visible.left, g.cells.left) - g.cells.left;
  const right = Math.min(g.visible.right, g.cells.right) - g.cells.left;
  const top = Math.max(g.visible.top, g.cells.top) - g.cells.top;
  const bottom = Math.min(g.visible.bottom, g.cells.bottom) - g.cells.top;
  if (right - left < 1 || bottom - top < 1) return null;
  return { left, top, right, bottom };
}

function cellOf(g: Geometry, p: Point): Cell {
  const { colW, rowH } = pitch(g);
  const col = Math.min(g.cols - 1, Math.max(0, Math.floor(p.x / colW)));
  const row = Math.min(g.rows - 1, Math.max(0, Math.floor(p.y / rowH)));
  return { col: col + g.colOffset, row };
}

function inside(r: Rect, p: Point): boolean {
  return p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom;
}

/** The slot under a pointerdown, if it lands on a visible slot. */
export function hitCell(g: Geometry, clientX: number, clientY: number): Cell | null {
  const v = visibleContent(g);
  const p = toContent(g, clientX, clientY);
  return v && inside(v, p) ? cellOf(g, p) : null;
}

/** rect: the pointer clamped into the visible slots, so dragging past an edge
 *  reaches the last visible row or column instead of stopping. */
export function cellClamped(g: Geometry, p: Point): Cell | null {
  const v = visibleContent(g);
  if (!v) return null;
  const x = Math.min(v.right - 0.5, Math.max(v.left, p.x));
  const y = Math.min(v.bottom - 0.5, Math.max(v.top, p.y));
  return cellOf(g, { x, y });
}

/** free: every visible slot the segment from -> to passes over, in order.
 *  Interpolates between pointer samples so a fast flick leaves no gaps. Parts of the
 *  segment outside the visible slots paint nothing. */
export function cellsAlong(g: Geometry, from: Point, to: Point): Cell[] {
  const v = visibleContent(g);
  if (!v) return [];
  const { colW, rowH } = pitch(g);
  const stepPx = Math.max(1, Math.min(colW, rowH) / 4);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / stepPx));
  const out: Cell[] = [];
  let lastKey = -1;
  for (let i = 0; i <= steps; i++) {
    const p = { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps };
    if (!inside(v, p)) continue;
    const c = cellOf(g, p);
    const key = c.col * 100_000 + c.row;
    if (key !== lastKey) {
      out.push(c);
      lastKey = key;
    }
  }
  return out;
}
