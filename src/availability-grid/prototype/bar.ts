// PROTOTYPE (throwaway). The floating switcher and state readout (prototype skill, UI
// branch). Every switch writes its URL search param, so a setup is shareable and survives
// a reload. ←/→ cycle the touch-model variant. Collapsible; collapsed by default on phones.
// It is deliberately loud yellow so it never reads as part of the design.

import { el } from "./grid-common";

export interface Params {
  variant: "A" | "E";
  drag: "rect" | "free";
  window: "9-17" | "0-24";
  autoscroll: "on" | "off";
  col: "24" | "36" | "48"; // A only: column width in px
  per: "3" | "4" | "5"; // E only: dates per page
}

const OPTIONS: { [K in keyof Params]: Params[K][] } = {
  variant: ["A", "E"],
  drag: ["rect", "free"],
  window: ["9-17", "0-24"],
  autoscroll: ["on", "off"],
  col: ["24", "36", "48"],
  per: ["3", "4", "5"],
};

const DEFAULTS: Params = { variant: "E", drag: "rect", window: "9-17", autoscroll: "on", col: "36", per: "5" };

const LABELS: { [K in keyof Params]: string } = {
  variant: "Touch",
  drag: "Drag",
  window: "Window",
  autoscroll: "Auto-scroll",
  col: "Col px",
  per: "Per page",
};

export function readParams(): Params {
  const q = new URLSearchParams(location.search);
  const out = { ...DEFAULTS };
  for (const k of Object.keys(OPTIONS) as (keyof Params)[]) {
    const v = q.get(k);
    if (v && (OPTIONS[k] as string[]).includes(v)) (out as Record<string, string>)[k] = v;
  }
  return out;
}

export function writeParams(p: Params): void {
  const q = new URLSearchParams();
  for (const k of Object.keys(OPTIONS) as (keyof Params)[]) {
    if (k === "col" && p.variant !== "A") continue;
    if (k === "per" && p.variant !== "E") continue;
    q.set(k, p[k]);
  }
  history.replaceState(null, "", `?${q}`);
}

export function summary(p: Params): string {
  const shape = p.variant === "A" ? `col ${p.col}` : `${p.per}/page`;
  return `${p.variant} · ${p.drag} · ${p.window.replace("-", "–")} · auto ${p.autoscroll} · ${shape}`;
}

export class Bar {
  readonly root = el("div", "proto-bar");
  private readonly controls = el("div", "proto-controls");
  private readonly readout = el("output", "proto-readout");
  private readonly toggle = el("button", "proto-toggle");
  private open = innerWidth >= 600;

  constructor(
    private params: Params,
    private readonly onChange: (p: Params) => void,
  ) {
    this.toggle.type = "button";
    this.toggle.addEventListener("click", () => {
      this.open = !this.open;
      this.render();
    });
    this.root.append(this.toggle, this.controls, this.readout);
    document.body.append(this.root);

    addEventListener("keydown", (e) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, select") || t.isContentEditable)) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      this.set("variant", this.params.variant === "A" ? "E" : "A");
    });

    // Keep the page padded so the bar never covers grid rows or the time gutter.
    new ResizeObserver(() => {
      document.documentElement.style.setProperty("--bar-space", `${this.root.offsetHeight + 24}px`);
    }).observe(this.root);

    this.render();
  }

  private lines: string[] = [];

  /** Line 0 always shows (even collapsed); the rest only when open. */
  setReadout(lines: string[]): void {
    this.lines = lines;
    this.readout.textContent = (this.open ? lines : lines.slice(0, 1)).join("\n");
  }

  private set<K extends keyof Params>(k: K, v: Params[K]): void {
    if (this.params[k] === v) return;
    this.params = { ...this.params, [k]: v };
    writeParams(this.params);
    this.render();
    this.onChange(this.params);
  }

  private render(): void {
    this.root.toggleAttribute("data-open", this.open);
    this.toggle.textContent = this.open ? "▾ prototype" : `▴ ${summary(this.params)}`;
    this.controls.replaceChildren();
    this.setReadout(this.lines);
    if (!this.open) return;
    for (const k of Object.keys(OPTIONS) as (keyof Params)[]) {
      if (k === "col" && this.params.variant !== "A") continue;
      if (k === "per" && this.params.variant !== "E") continue;
      const seg = el("div", "proto-seg");
      seg.append(el("span", "proto-seg-label", LABELS[k]));
      for (const v of OPTIONS[k]) {
        const b = el("button", undefined, v.replace("-", "–"));
        b.type = "button";
        b.setAttribute("aria-pressed", String(this.params[k] === v));
        b.addEventListener("click", () => this.set(k, v as never));
        seg.append(b);
      }
      this.controls.append(seg);
    }
  }
}
