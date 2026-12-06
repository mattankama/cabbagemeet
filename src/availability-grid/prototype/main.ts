// PROTOTYPE (throwaway, never merged; lives only on prototype/availability-grid).
//
// Question: how should the drag-to-select availability grid feel on phones?
// Two touch models (?variant=A|E) x two drag shapes (?drag=rect|free), at the default and
// the longest time window (?window=9-17|0-24), with edge auto-scroll on or off
// (?autoscroll=on|off), on a mock entry screen with one combined grid: heat fill from the
// other participants' responses, your selection as the 2px inset ring.
//
// Verdict so far (ADR-0009): E (pages only when the dates don't fit at 44 px), rectangle,
// vertical auto-scroll, combined grid with a white ring on every heat level.
//
// Run: npm run prototype (vite --host), then open the Network URL on a phone.

import "./styles.css";
import { Bar, type Params, readParams } from "./bar";
import { makeEvent, RESPONDED, ROSTER, TIME_ZONE_LABEL, TITLE, type FakeEvent, YOU } from "./fake-event";
import { renderGridA } from "./grid-a";
import { type GridContext, type GridHandle, el } from "./grid-common";
import { renderGridE } from "./grid-e";

// --- In-memory state (no persistence: a reload resets your selection) -------------------

const events: Partial<Record<Params["window"], FakeEvent>> = {};
const selections: Partial<Record<Params["window"], Uint8Array>> = {};
function eventFor(w: Params["window"]) {
  const ev = (events[w] ??= makeEvent(w));
  const sel = (selections[w] ??= ev.initialSelection.slice());
  return { ev, sel };
}

let params = readParams();
let grid: GridHandle | null = null;
let lastEvent = "none";
let cancels = 0;
let ignoredPointers = 0;

// --- Mock entry screen ----------------------------------------------------------------

function swatch(heat: number, selected = false) {
  const s = el("i", "slot swatch");
  s.dataset.heat = String(heat);
  if (selected) s.dataset.sel = "";
  return s;
}

function buildScreen(): HTMLElement {
  const main = el("main", "screen");

  const head = el("header", "screen-head");
  const as = el("p", "as");
  as.append("Answering as ", el("strong", undefined, YOU));
  head.append(el("p", "eyebrow", "CabbageMeet"), el("h1", "title", TITLE), as);

  const hint = el("p", "hint", "Drag over the times you’re free. Tap a slot to switch it on or off.");

  const meta = el("div", "meta");
  meta.append(
    el("span", undefined, `${RESPONDED.length} of ${ROSTER.length} have responded`),
    el("span", undefined, TIME_ZONE_LABEL),
  );

  const legend = el("div", "legend");
  const ramp = el("span", "legend-ramp");
  ramp.append(el("span", "legend-end", "None free"));
  for (let h = 0; h <= 5; h++) ramp.append(swatch(h));
  ramp.append(el("span", "legend-end", "All"));
  const you = el("span", "legend-you");
  you.append(swatch(2, true), swatch(5, true), el("span", "legend-end", "You"));
  legend.append(ramp, you);

  const gridHost = el("div", "grid-host");

  const submit = el("div", "submit");
  const btn = el("button", "btn-primary", "Submit");
  btn.type = "button"; // does nothing: the prototype has no event link
  submit.append(btn, el("p", "note", "You can’t change your response after you submit."));

  main.append(head, hint, meta, legend, gridHost, submit);
  return main;
}

// --- Grid + readout ---------------------------------------------------------------------

let readoutQueued = false;
function queueReadout() {
  if (readoutQueued) return;
  readoutQueued = true;
  requestAnimationFrame(() => {
    readoutQueued = false;
    const { sel } = eventFor(params.window);
    let n = 0;
    for (const v of sel) n += v;
    const colW = grid ? grid.colWidth() : 0;
    const page = grid?.pageInfo ? ` · ${grid.pageInfo()}` : "";
    // Line 0 shows even when the bar is collapsed (its toggle shows the switches).
    bar.setReadout([
      `${n}/${sel.length} selected · col ${Math.round(colW * 10) / 10}px · last ${lastEvent} · cancel ${cancels} · ignored ${ignoredPointers}`,
      `row 24px${page} · viewport ${innerWidth}×${innerHeight}`,
    ]);
  });
}

function renderGrid() {
  grid?.dispose();
  const { ev, sel } = eventFor(params.window);
  const ctx: GridContext = {
    ev,
    selection: sel,
    shape: params.drag,
    autoscroll: params.autoscroll === "on",
    bar: () => bar.root,
    log: {
      event: (type) => {
        lastEvent = type;
        if (type === "pointercancel") cancels++;
        queueReadout();
      },
      ignored: () => {
        ignoredPointers++;
        queueReadout();
      },
      changed: () => queueReadout(),
    },
  };
  const host = document.querySelector<HTMLElement>(".grid-host")!;
  grid = params.variant === "A" ? renderGridA(host, ctx, Number(params.col)) : renderGridE(host, ctx, Number(params.per), renderGrid);
  queueReadout();
}

document.querySelector("#app")!.replaceChildren(buildScreen());
const bar = new Bar(params, (p) => {
  params = p;
  renderGrid();
});
renderGrid();
addEventListener("resize", queueReadout);
// Prototype skill rule: the switcher never shows in a production build.
bar.root.hidden = !import.meta.env.DEV;
