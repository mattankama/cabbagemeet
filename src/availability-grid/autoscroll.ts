/**
 * Auto-scroll during a drag (ADR-0009), vertical only, with no DOM. The caller runs it
 * once a frame, scrolls the page by what it returns, then hit-tests the pointer again:
 * the slots move under a still finger.
 *
 * - The page scrolls while the pointer is within `ZONE` px of the visible bottom edge,
 *   or of the top edge just under the sticky header.
 * - It speeds up from `MIN_SPEED` to `MAX_SPEED` towards the edge, and goes faster past it.
 * - An edge scrolls only once the pointer has left its zone during the drag, or has gone
 *   past the edge, so a drag that starts near an edge doesn't scroll away from under
 *   the finger.
 *
 * These are starting values to tune.
 */

/** px */
const ZONE = 40;
/** px/s at the inner edge of the zone. */
const MIN_SPEED = 150;
/** px/s at the edge itself. */
const MAX_SPEED = 900;
/** Up to this many times `MAX_SPEED`, once the pointer is a zone's depth past the edge. */
const PAST_EDGE_BOOST = 1.6;

/** Where the slots show on screen, in client coordinates. */
export interface View {
  top: number;
  bottom: number;
}

/** Whether there's more grid to bring into view each way. */
export interface CanScroll {
  up: boolean;
  down: boolean;
}

export interface EdgeScroller {
  /** Starts a drag with the pointer at `y`. */
  start(y: number, view: View): void;
  /** How far to scroll this frame, in whole px (down is positive). `dt` is in seconds. */
  step(y: number, view: View, can: CanScroll, dt: number): number;
}

export function createEdgeScroller(): EdgeScroller {
  let armed = { up: false, down: false };
  /** Browsers round scroll offsets, so the fractions carry over between frames. */
  let carry = 0;

  /** How far the pointer is inside each edge: negative past it. */
  const distances = (y: number, view: View) => ({ up: y - view.top, down: view.bottom - y });
  const arm = (y: number, view: View) => {
    const distance = distances(y, view);
    armed = { up: armed.up || distance.up > ZONE, down: armed.down || distance.down > ZONE };
  };
  const speed = (distance: number, armedEdge: boolean, can: boolean) => {
    if (!can) return 0;
    if (distance < 0)
      return MAX_SPEED * (1 + (PAST_EDGE_BOOST - 1) * Math.min(1, -distance / ZONE));
    if (distance > ZONE || !armedEdge) return 0;
    const depth = (ZONE - distance) / ZONE;
    return MIN_SPEED + (MAX_SPEED - MIN_SPEED) * depth * depth;
  };

  return {
    start(y, view) {
      armed = { up: false, down: false };
      carry = 0;
      arm(y, view);
    },
    step(y, view, can, dt) {
      arm(y, view);
      const distance = distances(y, view);
      const velocity =
        speed(distance.down, armed.down, can.down) - speed(distance.up, armed.up, can.up);
      carry += velocity * dt;
      const dy = Math.trunc(carry);
      carry -= dy;
      return dy;
    },
  };
}
