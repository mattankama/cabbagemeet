// PROTOTYPE (throwaway). Edge auto-scroll during a drag, no DOM.
//
// While the slots own touch, nothing scrolls mid-drag. With ?autoscroll=on, the pointer
// coming within ZONE px of a visible edge scrolls that way (page vertically; in A also
// the sideways scroller). The caller runs it from a requestAnimationFrame loop, applies
// the returned velocity, then hit-tests the last pointer position against fresh rects.
//
// Arming: an edge only scrolls once the pointer has been outside that edge's zone during
// this drag, or is past the edge (over the gutter, the header, the bar, off-grid). So a
// drag that *starts* in the first visible column, or right under the sticky header, does
// not scroll away from under the finger.

import type { Point, Rect } from "./hit-test";

export const ZONE = 40; // px
const MIN_SPEED = 150; // px/s at the inner edge of the zone
const MAX_SPEED = 900; // px/s at the visible edge
const PAST_EDGE_BOOST = 1.6; // up to this x MAX_SPEED when the pointer is well past the edge

export interface CanScroll {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

type Edge = keyof CanScroll;

export class EdgeScroller {
  private armed: Record<Edge, boolean> = { up: false, down: false, left: false, right: false };
  private carry = { x: 0, y: 0 };

  reset(): void {
    this.armed = { up: false, down: false, left: false, right: false };
    this.carry = { x: 0, y: 0 };
  }

  /** Whole-pixel scroll deltas for this frame. dt in seconds. */
  step(p: Point, view: Rect, can: CanScroll, dt: number, horizontal: boolean): { dx: number; dy: number } {
    const dist: Record<Edge, number> = {
      up: p.y - view.top,
      down: view.bottom - p.y,
      left: p.x - view.left,
      right: view.right - p.x,
    };
    for (const e of Object.keys(dist) as Edge[]) {
      if (dist[e] > ZONE) this.armed[e] = true;
    }
    const speed = (e: Edge): number => {
      if (!can[e]) return 0;
      const d = dist[e];
      if (d < 0) return MAX_SPEED * (1 + (PAST_EDGE_BOOST - 1) * Math.min(1, -d / ZONE));
      if (d > ZONE || !this.armed[e]) return 0;
      const depth = (ZONE - d) / ZONE;
      return MIN_SPEED + (MAX_SPEED - MIN_SPEED) * depth * depth;
    };
    const vy = speed("down") - speed("up");
    const vx = horizontal ? speed("right") - speed("left") : 0;
    // Browsers round scroll offsets, so carry the fractions between frames.
    this.carry.x += vx * dt;
    this.carry.y += vy * dt;
    const dx = Math.trunc(this.carry.x);
    const dy = Math.trunc(this.carry.y);
    this.carry.x -= dx;
    this.carry.y -= dy;
    return { dx, dy };
  }
}
