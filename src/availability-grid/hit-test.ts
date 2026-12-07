/**
 * Hit-testing by coordinates (ADR-0009), with no DOM: the caller reads fresh rects on
 * every pointer move and every auto-scroll frame and passes them in. Touch has implicit
 * pointer capture, so the event's target stays on the first slot pressed, and the
 * content moves under a still finger while the page auto-scrolls.
 */
import type { Place } from './grid-keys';

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The slots a drag can reach, in client coordinates. */
export interface SlotArea {
  /**
   * The slots of the dates on screen: the first date's first slot is its top-left
   * corner. Slots sit on a uniform pitch, the gap between tiles drawn inside it.
   */
  rect: Rect;
  /** The index of the first date on screen, and how many dates are on screen. */
  firstDateIndex: number;
  dateCount: number;
  slotsPerDate: number;
  /** Where slots can be seen: below the sticky header and inside the viewport. */
  visible: Rect;
}

/** The part of the slots that can be seen, relative to `rect`'s top-left, if any. */
function visiblePart(area: SlotArea): Rect | undefined {
  const { rect, visible } = area;
  const left = Math.max(visible.left, rect.left) - rect.left;
  const right = Math.min(visible.right, rect.right) - rect.left;
  const top = Math.max(visible.top, rect.top) - rect.top;
  const bottom = Math.min(visible.bottom, rect.bottom) - rect.top;
  return right - left >= 1 && bottom - top >= 1 ? { left, top, right, bottom } : undefined;
}

/** The slot at a point relative to `rect`'s top-left, which must be inside it. */
function placeAt(area: SlotArea, x: number, y: number): Place {
  const width = (area.rect.right - area.rect.left) / area.dateCount;
  const height = (area.rect.bottom - area.rect.top) / area.slotsPerDate;
  return {
    dateIndex:
      area.firstDateIndex + Math.min(area.dateCount - 1, Math.max(0, Math.floor(x / width))),
    slotInDate: Math.min(area.slotsPerDate - 1, Math.max(0, Math.floor(y / height))),
  };
}

/** The slot a press lands on, or `undefined` unless it lands on a slot that can be seen. */
export function slotAt(area: SlotArea, clientX: number, clientY: number): Place | undefined {
  const part = visiblePart(area);
  const x = clientX - area.rect.left;
  const y = clientY - area.rect.top;
  if (!part || x < part.left || x >= part.right || y < part.top || y >= part.bottom) {
    return undefined;
  }
  return placeAt(area, x, y);
}

/**
 * The slot a dragging pointer is over, with the pointer held inside the slots that can
 * be seen: dragging past an edge reaches the last slot that shows there.
 */
export function nearestSlot(area: SlotArea, clientX: number, clientY: number): Place | undefined {
  const part = visiblePart(area);
  if (!part) return undefined;
  const x = Math.min(part.right - 0.5, Math.max(part.left, clientX - area.rect.left));
  const y = Math.min(part.bottom - 0.5, Math.max(part.top, clientY - area.rect.top));
  return placeAt(area, x, y);
}
