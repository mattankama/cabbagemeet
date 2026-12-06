// PROTOTYPE (throwaway). Variant A: the grid owns touch.
//
// - Slots have touch-action: none (and nothing else does), so a finger on a slot always
//   paints and never scrolls. The page scrolls from the time gutter, the date header and
//   everything outside the grid.
// - All 14 dates sit in a sideways scroller. That pan can start only from the date header
//   or the time gutter (sticky on the left).
// - The date header is its own sticky row *outside* the slot scroller (a sideways scroller
//   is also a vertical scroll container, so a sticky header inside it would stick to the
//   scroller, not the page). Its scrollLeft is synced with the slot scroller both ways.

import { DragMachine } from "./drag-machine";
import {
  GUTTER_W,
  type GridContext,
  type GridHandle,
  barTop,
  buildDateHead,
  buildGutter,
  buildSlots,
  el,
  paint,
} from "./grid-common";
import { DATES } from "./fake-event";
import { attachPointer } from "./grid-pointer";

export function renderGridA(host: HTMLElement, ctx: GridContext, colW: number): GridHandle {
  const { ev, selection } = ctx;
  const root = el("section", "grid ga");
  root.style.setProperty("--col-w", `${colW}px`);
  root.style.setProperty("--rows", String(ev.rows));
  root.style.setProperty("--cols", String(ev.cols));

  // Sticky date header row, outside the slot scroller.
  const head = el("div", "ga-head");
  const headScroller = el("div", "ga-head-scroller");
  const headTrack = el("div", "ga-head-track");
  headTrack.append(el("div", "ga-corner"));
  for (const d of DATES) headTrack.append(buildDateHead(d, colW < 34));
  headScroller.append(headTrack);
  head.append(headScroller);

  // Slot scroller: sticky time gutter + slots.
  const scroller = el("div", "ga-scroller");
  const body = el("div", "ga-body");
  const gutter = el("div", "gutter ga-gutter");
  buildGutter(gutter, ev);
  const cells = el("div", "cells ga-cells");
  const byIndex = buildSlots(cells, ev, selection, 0, ev.cols);
  body.append(gutter, cells);
  scroller.append(body);

  root.append(head, scroller);
  host.replaceChildren(root);

  // Sync scrollLeft both ways. Only the scroller the person (or auto-scroll) is driving
  // pushes its offset, so rounding can't bounce back and kill iOS momentum.
  let driver: "head" | "body" = "body";
  const setDriver = (d: "head" | "body") => () => {
    driver = d;
  };
  const onHeadStart = setDriver("head");
  const onBodyStart = setDriver("body");
  const onHeadScroll = () => {
    if (driver === "head") scroller.scrollLeft = headScroller.scrollLeft;
  };
  const onBodyScroll = () => {
    if (driver === "body") headScroller.scrollLeft = scroller.scrollLeft;
  };
  for (const t of ["pointerdown", "touchstart", "wheel"] as const) {
    headScroller.addEventListener(t, onHeadStart, { passive: true, capture: true });
    scroller.addEventListener(t, onBodyStart, { passive: true, capture: true });
  }
  headScroller.addEventListener("scroll", onHeadScroll, { passive: true });
  scroller.addEventListener("scroll", onBodyScroll, { passive: true });

  const view = () => {
    const sr = scroller.getBoundingClientRect();
    return {
      left: sr.left + GUTTER_W,
      right: sr.left + scroller.clientWidth,
      top: Math.max(0, head.getBoundingClientRect().bottom),
      bottom: Math.min(innerHeight, barTop(ctx)),
    };
  };

  const machine = new DragMachine(selection, ev.rows, ctx.shape);
  const detach = attachPointer(
    {
      track: cells,
      cols: ev.cols,
      rows: ev.rows,
      colOffset: 0,
      horizontal: true,
      view,
      canScroll: () => {
        const c = cells.getBoundingClientRect();
        const v = view();
        const doc = document.documentElement;
        return {
          up: c.top < v.top - 0.5 && scrollY > 0,
          down: c.bottom > v.bottom + 0.5 && scrollY + innerHeight < doc.scrollHeight - 0.5,
          left: scroller.scrollLeft > 0.5,
          right: scroller.scrollLeft < scroller.scrollWidth - scroller.clientWidth - 0.5,
        };
      },
      scroll: (dx, dy) => {
        if (dy) window.scrollBy(0, dy);
        if (dx) {
          driver = "body";
          scroller.scrollLeft += dx;
        }
      },
    },
    machine,
    { shape: ctx.shape, autoscroll: ctx.autoscroll },
    {
      event: ctx.log.event,
      ignored: ctx.log.ignored,
      changed: (indices) => {
        paint(byIndex, selection, indices);
        ctx.log.changed(indices);
      },
    },
  );

  return {
    colWidth: () => colW,
    dispose: () => {
      detach();
      for (const t of ["pointerdown", "touchstart", "wheel"] as const) {
        headScroller.removeEventListener(t, onHeadStart, { capture: true });
        scroller.removeEventListener(t, onBodyStart, { capture: true });
      }
      headScroller.removeEventListener("scroll", onHeadScroll);
      scroller.removeEventListener("scroll", onBodyScroll);
      root.remove();
    },
  };
}
