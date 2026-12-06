// PROTOTYPE (throwaway). Wires pointer events on a slot area to the drag machine,
// hit-testing and edge auto-scroll. Shared by variants A and E; each variant supplies a
// Surface that knows its own layout and scrolling.

import { type CanScroll, EdgeScroller } from "./autoscroll";
import type { DragMachine, DragShape } from "./drag-machine";
import { type Geometry, type Point, type Rect, cellClamped, cellsAlong, hitCell, toContent } from "./hit-test";

export interface Surface {
  /** The slot area. Receives the pointer events; its rect is the hit-test origin. */
  track: HTMLElement;
  cols: number;
  rows: number;
  colOffset: number;
  /** Fresh client rect where slots are actually visible. */
  view(): Rect;
  canScroll(): CanScroll;
  /** Apply whole-pixel auto-scroll deltas (page vertically; A also sideways). */
  scroll(dx: number, dy: number): void;
  horizontal: boolean;
}

export interface PointerLog {
  event(type: string): void;
  ignored(): void;
  changed(indices: number[]): void;
}

export function attachPointer(
  surface: Surface,
  machine: DragMachine,
  opts: { shape: DragShape; autoscroll: boolean },
  log: PointerLog,
): () => void {
  const { track } = surface;
  const edge = new EdgeScroller();
  let last: Point = { x: 0, y: 0 }; // client coords of the dragging pointer
  let prevContent: Point = { x: 0, y: 0 };
  let raf = 0;
  let lastT = 0;

  const geometry = (): Geometry => ({
    cells: track.getBoundingClientRect(),
    cols: surface.cols,
    rows: surface.rows,
    colOffset: surface.colOffset,
    visible: surface.view(),
  });

  const process = (pointerId: number, x: number, y: number) => {
    const g = geometry();
    const p = toContent(g, x, y);
    let path;
    if (opts.shape === "rect") {
      const c = cellClamped(g, p);
      path = c ? [c] : [];
    } else {
      path = cellsAlong(g, prevContent, p);
    }
    prevContent = p;
    const r = machine.step({ type: "move", pointerId, path });
    if (r.changed.length) log.changed(r.changed);
  };

  const frame = (t: number) => {
    const id = machine.activePointerId;
    if (id === null) return;
    const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 1 / 60;
    lastT = t;
    if (opts.autoscroll) {
      const { dx, dy } = edge.step(last, surface.view(), surface.canScroll(), dt, surface.horizontal);
      if (dx || dy) surface.scroll(dx, dy);
    }
    // Every frame, not only on pointermove: the content may have moved under a still finger.
    process(id, last.x, last.y);
    raf = requestAnimationFrame(frame);
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    lastT = 0;
  };

  const onDown = (e: PointerEvent) => {
    log.event(e.type);
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const g = geometry();
    const cell = hitCell(g, e.clientX, e.clientY);
    if (!cell) return;
    const r = machine.step({ type: "down", pointerId: e.pointerId, isPrimary: e.isPrimary, cell });
    if (r.ignored) {
      log.ignored();
      return;
    }
    e.preventDefault(); // no mouse text selection or focus shuffle
    try {
      // Touch already has implicit capture on the slot; move it to the slot area so a
      // mouse drag keeps reporting outside the grid too. Throws for synthetic pointers.
      track.setPointerCapture(e.pointerId);
    } catch {}
    last = { x: e.clientX, y: e.clientY };
    prevContent = toContent(g, e.clientX, e.clientY);
    edge.reset();
    log.changed(r.changed);
    stop();
    raf = requestAnimationFrame(frame);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== machine.activePointerId) return;
    log.event(e.type);
    last = { x: e.clientX, y: e.clientY };
  };

  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== machine.activePointerId) {
      if (machine.dragging) log.event(`${e.type} (ignored)`);
      return;
    }
    log.event(e.type);
    process(e.pointerId, e.clientX, e.clientY);
    machine.step({ type: "up", pointerId: e.pointerId });
    stop();
  };

  const onCancel = (e: PointerEvent) => {
    log.event(e.type);
    if (e.pointerId !== machine.activePointerId) return;
    // Interrupted: keep what was painted, don't process the (possibly stale) position.
    machine.step({ type: "cancel", pointerId: e.pointerId });
    stop();
  };

  const onLost = (e: PointerEvent) => {
    // Moving capture from the slot to the track fires this on the slot; ignore that one.
    if (e.target !== track || e.pointerId !== machine.activePointerId) return;
    log.event(e.type);
    machine.step({ type: "cancel", pointerId: e.pointerId });
    stop();
  };

  const onContextMenu = (e: Event) => e.preventDefault(); // Android long-press

  track.addEventListener("pointerdown", onDown);
  track.addEventListener("pointermove", onMove);
  track.addEventListener("pointerup", onUp);
  track.addEventListener("pointercancel", onCancel);
  track.addEventListener("lostpointercapture", onLost);
  track.addEventListener("contextmenu", onContextMenu);

  return () => {
    stop();
    track.removeEventListener("pointerdown", onDown);
    track.removeEventListener("pointermove", onMove);
    track.removeEventListener("pointerup", onUp);
    track.removeEventListener("pointercancel", onCancel);
    track.removeEventListener("lostpointercapture", onLost);
    track.removeEventListener("contextmenu", onContextMenu);
  };
}
