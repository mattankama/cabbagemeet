// PROTOTYPE (throwaway). Variant E: pages of dates when they don't fit, combined with A.
//
// - Slots own touch exactly as in A (touch-action: none on slots only).
// - When every date fits at MIN_COL px or wider, all dates show at once and nothing pages.
//   Otherwise the grid pages, `per` dates at a time. Nothing ever scrolls sideways.
// - Paging: swipe on the sticky header block (never on the slots: a swipe there paints).
//   The date strip (header dates and slot columns together) follows the finger, then
//   snaps to a page; the time gutter stays put. The discreet arrows play the same slide.
//   Scripted with pointer events + one CSS transition on transform (instant under reduced
//   motion, because the motion tokens go to 0ms).
// - The header block has touch-action: pan-y (plus pinch-zoom where supported), so a
//   vertical pan on it still scrolls the page and a sideways swipe reaches our handler.
// - A drag stays on its page; auto-scroll is vertical only.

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
  rangeLabel,
} from "./grid-common";
import { DATES } from "./fake-event";
import { attachPointer } from "./grid-pointer";

const MIN_COL = 44; // px: below this, page instead of showing every date
const SWIPE_START = 8; // px before a header press counts as a swipe (or a vertical pan)
const SNAP_DISTANCE = 0.3; // share of a page width that pages on release
const FLICK_SPEED = 0.35; // px/ms: a quick flick pages even if short
const EDGE_RESISTANCE = 0.3; // how far the strip follows past the first/last page

let page = 0; // survives re-renders (switching drag shape, auto-scroll, ...)

function chevron(direction: "left" | "right"): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", direction === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7");
  svg.append(path);
  return svg;
}

export function renderGridE(
  host: HTMLElement,
  ctx: GridContext,
  perParam: number,
  onLayoutChange: () => void,
): GridHandle {
  const { ev, selection } = ctx;
  const fitsAll = (host.clientWidth - GUTTER_W) / ev.cols >= MIN_COL;
  const per = fitsAll ? ev.cols : perParam;
  const pages = Math.ceil(ev.cols / per);
  page = Math.min(page, pages - 1);

  const root = el("section", "grid ge");
  root.style.setProperty("--rows", String(ev.rows));
  root.style.setProperty("--cols", String(ev.cols));

  // Sticky header block: page nav (only when paging) + the date strip.
  const head = el("div", "ge-head");
  const prev = el("button", "ge-arrow");
  const next = el("button", "ge-arrow");
  const rangeDates = el("span", "ge-range-dates");
  const rangePage = el("span", "ge-range-page");
  if (pages > 1) {
    const nav = el("div", "ge-nav");
    prev.type = next.type = "button";
    prev.setAttribute("aria-label", "Previous dates");
    next.setAttribute("aria-label", "Next dates");
    prev.append(chevron("left"));
    next.append(chevron("right"));
    const label = el("div", "ge-range");
    label.append(rangeDates, rangePage);
    nav.append(prev, label, next);
    head.append(nav);
  }
  const dates = el("div", "ge-dates");
  const headClip = el("div", "ge-clip");
  const headStrip = el("div", "ge-strip");
  for (const d of DATES) headStrip.append(buildDateHead(d, false));
  headClip.append(headStrip);
  dates.append(el("div", "ge-corner"), headClip);
  head.append(dates);

  // Body: time gutter (fixed) + clipped slot strip holding every date.
  const body = el("div", "ge-body");
  const gutter = el("div", "gutter ge-gutter");
  buildGutter(gutter, ev);
  const bodyClip = el("div", "ge-clip");
  const cells = el("div", "cells ge-cells");
  const byIndex = buildSlots(cells, ev, selection, 0, ev.cols);
  bodyClip.append(cells);
  body.append(gutter, bodyClip);

  root.append(head, body);
  host.replaceChildren(root);

  // --- Layout and paging ----------------------------------------------------------------

  let pageW = 0; // px: width of one page (the clip)
  let colW = 0;

  const place = (x: number, animate: boolean) => {
    for (const s of [headStrip, cells]) {
      s.toggleAttribute("data-anim", animate);
      s.style.transform = `translate3d(${x}px, 0, 0)`;
    }
  };

  const updateNav = () => {
    if (pages < 2) return;
    const from = page * per;
    const to = Math.min(ev.cols, from + per) - 1;
    rangeDates.textContent = rangeLabel(from, to);
    rangePage.textContent = `${page + 1} of ${pages}`;
    prev.disabled = page === 0;
    next.disabled = page === pages - 1;
  };

  const measure = () => {
    pageW = bodyClip.clientWidth;
    colW = pageW / per;
    root.style.setProperty("--col-w", `${colW}px`);
    place(-page * pageW, false);
  };

  const goTo = (p: number) => {
    page = Math.min(pages - 1, Math.max(0, p));
    updateNav();
    place(-page * pageW, true);
    ctx.log.event(`page ${page + 1}`);
  };

  updateNav();
  measure();

  prev.addEventListener("click", () => goTo(page - 1));
  next.addEventListener("click", () => goTo(page + 1));

  // Re-measure on resize; re-render if the fit-all/paging decision flips.
  const ro = new ResizeObserver(() => {
    const nowFits = (host.clientWidth - GUTTER_W) / ev.cols >= MIN_COL;
    if (nowFits !== fitsAll) onLayoutChange();
    else measure();
  });
  ro.observe(host);

  // --- Finger-following swipe on the header ------------------------------------------------

  type Swipe = {
    id: number;
    x0: number;
    y0: number;
    state: "pending" | "swiping";
    samples: { x: number; t: number }[];
  };
  let swipe: Swipe | null = null;

  const resist = (dx: number) => {
    const pastStart = page === 0 && dx > 0;
    const pastEnd = page === pages - 1 && dx < 0;
    return pastStart || pastEnd ? dx * EDGE_RESISTANCE : dx;
  };

  const onDown = (e: PointerEvent) => {
    if (pages < 2 || !e.isPrimary || swipe) return;
    if ((e.target as Element).closest("button")) return; // the arrows click, they don't swipe
    if (e.pointerType === "mouse" && e.button !== 0) return;
    swipe = { id: e.pointerId, x0: e.clientX, y0: e.clientY, state: "pending", samples: [{ x: e.clientX, t: e.timeStamp }] };
  };

  const onMove = (e: PointerEvent) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x0;
    const dy = e.clientY - swipe.y0;
    if (swipe.state === "pending") {
      if (Math.abs(dx) < SWIPE_START && Math.abs(dy) < SWIPE_START) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        swipe = null; // vertical: the browser scrolls the page
        return;
      }
      swipe.state = "swiping";
      try {
        head.setPointerCapture(e.pointerId);
      } catch {}
    }
    swipe.samples.push({ x: e.clientX, t: e.timeStamp });
    while (swipe.samples.length > 2 && e.timeStamp - swipe.samples[0].t > 100) swipe.samples.shift();
    place(-page * pageW + resist(dx), false);
  };

  const onUp = (e: PointerEvent) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const s = swipe;
    swipe = null;
    if (s.state !== "swiping") return;
    const dx = e.clientX - s.x0;
    const first = s.samples[0];
    const dt = Math.max(1, e.timeStamp - first.t);
    const v = (e.clientX - first.x) / dt; // px/ms over the last ~100 ms
    let target = page;
    if (dx <= -pageW * SNAP_DISTANCE || (v <= -FLICK_SPEED && dx < -10)) target = page + 1;
    else if (dx >= pageW * SNAP_DISTANCE || (v >= FLICK_SPEED && dx > 10)) target = page - 1;
    goTo(target);
  };

  const onCancel = (e: PointerEvent) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const wasSwiping = swipe.state === "swiping";
    swipe = null;
    if (wasSwiping) goTo(page); // snap back
  };

  head.addEventListener("pointerdown", onDown);
  head.addEventListener("pointermove", onMove);
  head.addEventListener("pointerup", onUp);
  head.addEventListener("pointercancel", onCancel);

  // --- Drag on the slots ----------------------------------------------------------------

  const view = () => {
    const c = bodyClip.getBoundingClientRect();
    return {
      left: c.left,
      right: c.right,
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
      horizontal: false,
      view, // clipped to the current page, so a drag stays on its page
      canScroll: () => {
        const c = cells.getBoundingClientRect();
        const v = view();
        const doc = document.documentElement;
        return {
          up: c.top < v.top - 0.5 && scrollY > 0,
          down: c.bottom > v.bottom + 0.5 && scrollY + innerHeight < doc.scrollHeight - 0.5,
          left: false,
          right: false,
        };
      },
      scroll: (_dx, dy) => {
        if (dy) window.scrollBy(0, dy);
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
    pageInfo: () => (pages > 1 ? `page ${page + 1}/${pages}` : "all dates fit"),
    dispose: () => {
      detach();
      ro.disconnect();
      root.remove();
    },
  };
}
