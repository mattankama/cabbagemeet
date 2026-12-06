// PROTOTYPE (throwaway). A fake event, seeded so every heat level shows up in quantity:
// in the first screenful, and on E's first page.
//
// 20 participants, 14 dates, 10 responses so far (the host and the next nine), and you
// answering as Noor, a pending participant. The heatmap counts only the other
// participants' responses: share of 10, banded as in docs/design-system/README.md.
//
// How the responses are made: a hand-written "how many are free" profile per date
// (PROFILE below), then each responder is free wherever the count exceeds their rank on
// that date (ranks shuffled per date). That reproduces the counts exactly and gives every
// responder contiguous blocks.
//
// ?window=0-24 tiles the 16-slot profile three times (shifted by five dates per tile), so
// the first screenful at midnight is as varied as at 9:00. It is not clock-plausible on
// purpose: the point is ring legibility on every level.

export const ROSTER = [
  "Ana", "Ben", "Chen", "Dara", "Eli", "Fatima", "Gus", "Hana", "Ivan", "Jo",
  "Kofi", "Lena", "Mateo", "Noor", "Omar", "Priya", "Quinn", "Rosa", "Sam", "Tomás",
] as const;
export const HOST = ROSTER[0];
export const YOU = "Noor";
export const RESPONDED = ROSTER.slice(0, 10);
export const TITLE = "Q1 planning offsite";
export const TIME_ZONE_LABEL = "Times in New York time (EST)";

/** 14 dates, not all consecutive: weekdays across three weeks of January 2027. */
export const DATES: Date[] = [11, 12, 13, 14, 15, 18, 19, 20, 21, 22, 25, 26, 27, 28].map(
  (d) => new Date(2027, 0, d),
);

// How many of the 10 responders are free, per date (rows) and slot (columns, 16 slots).
// Bands with 10 responses: 0 -> heat 0; 1-2 -> 1; 3-4 -> 2; 5-7 -> 3; 8-9 -> 4; 10 -> 5.
const PROFILE: number[][] = [
  [0, 1, 2, 4, 6, 8, 9, 10, 10, 10, 9, 7, 5, 3, 1, 0],
  [2, 3, 5, 7, 9, 9, 8, 6, 4, 6, 8, 10, 10, 9, 6, 3],
  [0, 0, 1, 3, 5, 8, 8, 9, 9, 8, 5, 2, 1, 0, 0, 0],
  [10, 10, 10, 9, 7, 4, 2, 1, 1, 3, 6, 8, 9, 9, 8, 5],
  [4, 6, 8, 9, 9, 9, 9, 8, 6, 3, 1, 0, 0, 2, 4, 4],
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 9, 8, 6, 3, 1],
  [6, 8, 10, 10, 10, 10, 8, 5, 2, 0, 0, 0, 3, 5, 7, 7],
  [0, 2, 4, 6, 8, 9, 9, 9, 7, 7, 9, 9, 10, 10, 6, 2],
  [9, 9, 8, 6, 3, 1, 0, 0, 1, 3, 5, 7, 9, 10, 10, 8],
  [3, 5, 7, 9, 10, 10, 10, 9, 8, 6, 4, 2, 1, 1, 0, 0],
  [0, 1, 1, 2, 2, 3, 4, 8, 9, 9, 9, 8, 4, 2, 1, 0],
  [5, 7, 9, 9, 9, 7, 5, 5, 7, 9, 10, 10, 9, 7, 5, 3],
  [2, 4, 6, 8, 9, 10, 10, 9, 8, 6, 4, 3, 3, 2, 1, 0],
  [8, 9, 9, 8, 6, 4, 2, 0, 0, 2, 4, 6, 8, 9, 9, 8],
];

export type WindowKey = "9-17" | "0-24";

export interface FakeEvent {
  startHour: number;
  endHour: number;
  rows: number; // slots per date
  cols: number; // dates
  /** Per responder, one byte per slot (col * rows + row). */
  responses: Uint8Array[];
  /** Free count per slot among the responses. */
  counts: Uint8Array;
  /** Heat level 0-5 per slot. */
  heat: Uint8Array;
  /** Your pre-selected slots. */
  initialSelection: Uint8Array;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Band a share of responses into heat 0-5 (README "Heatmap ramp"). */
export function heatLevel(free: number, responses: number): number {
  if (responses === 0 || free === 0) return 0;
  if (free === responses) return 5;
  return 1 + Math.min(3, Math.floor((free / responses) * 4));
}

export function makeEvent(windowKey: WindowKey): FakeEvent {
  const [startHour, endHour] = windowKey === "9-17" ? [9, 17] : [0, 24];
  const rows = (endHour - startHour) * 2;
  const cols = DATES.length;
  const n = RESPONDED.length;
  const rand = mulberry32(20270111);
  const responses = RESPONDED.map(() => new Uint8Array(cols * rows));

  for (let col = 0; col < cols; col++) {
    for (let tile = 0; tile * 16 < rows; tile++) {
      const profile = PROFILE[(col + tile * 5) % PROFILE.length];
      // Shuffle who ranks where on this date (and tile), so nobody is always most free.
      const rank = [...Array(n).keys()];
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [rank[i], rank[j]] = [rank[j], rank[i]];
      }
      for (let s = 0; s < 16 && tile * 16 + s < rows; s++) {
        const row = tile * 16 + s;
        for (let r = 0; r < n; r++) {
          if (profile[s] > rank[r]) responses[r][col * rows + row] = 1;
        }
      }
    }
  }

  const counts = new Uint8Array(cols * rows);
  for (const resp of responses) for (let i = 0; i < resp.length; i++) counts[i] += resp[i];
  const heat = counts.map((c) => heatLevel(c, n));

  // Yours: 1.5-hour blocks on a diagonal, so every heat level has selected slots right
  // next to unselected slots of the same level.
  const initialSelection = new Uint8Array(cols * rows);
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < rows; row++) {
      if ((row + 2 * col) % 7 < 3) initialSelection[col * rows + row] = 1;
    }
  }

  return { startHour, endHour, rows, cols, responses, counts, heat, initialSelection };
}
