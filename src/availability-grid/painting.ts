/**
 * Painting your selection on the entry grid (ADR-0009, ADR-0010): pointer drags and taps
 * through the drag state machine, with hit-testing by coordinates.
 */
import type { SlotIndex } from '../event/event';
import { createEdgeScroller } from './autoscroll';
import { createDragMachine, type DragInput } from './drag-machine';
import { type GridDom, showSelected } from './grid-dom';
import { gridKeyTarget, placeOf, slotIndexAt } from './grid-keys';
import { nearestSlot, type SlotArea, slotAt } from './hit-test';
import type { RovingFocus } from './roving-focus';

/**
 * The bottom of what shows of the page, in client coordinates. The visual viewport
 * follows the browser's toolbars and pinch-zoom; the layout viewport is the fallback.
 */
function viewportBottom() {
  const viewport = window.visualViewport;
  return viewport ? viewport.offsetTop + viewport.height : document.documentElement.clientHeight;
}

/**
 * The pointer id of a keyboard rectangle: the Pointer Events spec reserves -1 for input
 * that isn't a pointing device, so no real pointer has it.
 */
const KEYBOARD = -1;

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

export interface PaintingOptions {
  dom: GridDom;
  /** How many dates the event has. */
  dateCount: number;
  slotsPerDate: number;
  /** Your selection when painting starts. */
  selection: ReadonlySet<SlotIndex>;
  /** Called with your whole selection after each change. */
  onSelectionChange(selection: ReadonlySet<SlotIndex>): void;
  /** The dates on screen, by index. A drag and a keyboard rectangle stay on them. */
  shownDates(): { first: number; count: number };
  /** The grid's roving focus: Shift+Arrows move it as they paint. */
  focus: RovingFocus<SlotIndex>;
}

export interface Painting {
  /** Stops listening. */
  dispose(): void;
}

export function attachPainting(options: PaintingOptions): Painting {
  const { dom, dateCount, slotsPerDate, onSelectionChange, shownDates, focus } = options;
  const selection = Uint8Array.from(dom.slots, (_, slot) => (options.selection.has(slot) ? 1 : 0));
  dom.slots.forEach((cell, slot) => {
    showSelected(cell, selection[slot] === 1);
  });
  const machine = createDragMachine(selection, slotsPerDate);

  /** Feeds the machine, then shows the slots that changed and reports the selection. */
  const step = (input: DragInput) => {
    const { changed, ignored } = machine.step(input);
    for (const slot of changed) {
      const cell = dom.slots[slot];
      if (cell) showSelected(cell, selection[slot] === 1);
    }
    if (changed.length > 0) {
      const selected = new Set<SlotIndex>();
      selection.forEach((value, slot) => {
        if (value) selected.add(slot);
      });
      onSelectionChange(selected);
    }
    return !ignored;
  };

  /** Ends a keyboard rectangle, if one is running. */
  const endKeyboardRectangle = () => step({ type: 'up', pointerId: KEYBOARD });

  /**
   * Where the slots of the dates on screen are, and the part of them that shows. Sideways,
   * that's where they settle: while the dates slide to a page, a press lands on the slot
   * that comes to rest under it.
   */
  const slotArea = (): SlotArea => {
    const { first, count } = shownDates();
    const topLeft = dom.slots[first * slotsPerDate]?.getBoundingClientRect();
    const bottomRight = dom.slots[(first + count) * slotsPerDate - 1]?.getBoundingClientRect();
    const left = dom.dateWindow.getBoundingClientRect().left;
    const rect = {
      left,
      top: topLeft?.top ?? 0,
      right: left + count * (topLeft?.width ?? 0),
      bottom: bottomRight?.bottom ?? 0,
    };
    return {
      rect,
      firstDateIndex: first,
      dateCount: count,
      slotsPerDate,
      visible: {
        left: rect.left,
        right: rect.right,
        top: Math.max(0, dom.head.getBoundingClientRect().bottom),
        bottom: viewportBottom(),
      },
    };
  };

  // --- Pointer drags ----------------------------------------------------------------

  /** Where the dragging pointer is, in client coordinates. */
  let pointer = { x: 0, y: 0 };
  let frame = 0;
  let lastFrameTime: number | undefined;
  const scroller = createEdgeScroller();

  /** Paints up to the slot under the dragging pointer, hit-testing against fresh rects. */
  const paintAt = (pointerId: number, { x, y }: typeof pointer) => {
    const place = nearestSlot(slotArea(), x, y);
    if (place) step({ type: 'move', pointerId, place });
  };

  /**
   * Once a frame while a drag runs: auto-scroll, then paint from where the pointer is.
   * The moves since the last frame paint once, and a still pointer paints the slots
   * that scroll under it.
   */
  const onFrame = (time: number) => {
    const pointerId = machine.pointerId;
    if (pointerId === undefined) return;
    const dt = lastFrameTime === undefined ? 1 / 60 : Math.min(0.05, (time - lastFrameTime) / 1000);
    lastFrameTime = time;
    const { rect, visible } = slotArea();
    // There's more grid to bring into view above the header, or below the screen.
    const can = { up: rect.top < visible.top - 0.5, down: rect.bottom > visible.bottom + 0.5 };
    const dy = scroller.step(pointer.y, visible, can, dt);
    if (dy !== 0) window.scrollBy(0, dy);
    paintAt(pointerId, pointer);
    frame = requestAnimationFrame(onFrame);
  };

  const stopFrames = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    lastFrameTime = undefined;
  };

  const listening = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(
    type: K,
    listener: (event: HTMLElementEventMap[K]) => void,
    options: AddEventListenerOptions = {},
  ) => dom.body.addEventListener(type, listener, { ...options, signal: listening.signal });

  on('pointerdown', (event) => {
    // A mouse's main button, a finger or a pen tip; not a pen's eraser or barrel button.
    if (event.button !== 0) return;
    const area = slotArea();
    const place = slotAt(area, event.clientX, event.clientY);
    if (!place) return;
    const { pointerId, isPrimary } = event;
    endKeyboardRectangle();
    if (!step({ type: 'down', pointerId, isPrimary, place })) return;
    // The default isn't prevented: a mouse press, or a tap, focuses the slot the way the
    // browser does, without the focus ring, and the keys carry on from there. (Focus
    // moved by script would keep the ring after keyboard use.) Nothing else happens as
    // long as no text around the grid can be selected either: on iOS, a tap and then a
    // drag on the slots is the text-selection gesture, and it selects the nearest text
    // that can be. So the page hosting an entry grid keeps its own text unselectable.
    try {
      // Touch already has implicit capture on the slot pressed. Capturing on the slots'
      // row group keeps a mouse drag reporting outside the grid too.
      dom.body.setPointerCapture(pointerId);
    } catch {
      // A pointer the browser doesn't know, such as a scripted one.
    }
    pointer = { x: event.clientX, y: event.clientY };
    scroller.start(pointer.y, area.visible);
    stopFrames();
    frame = requestAnimationFrame(onFrame);
  });

  on('pointermove', (event) => {
    if (event.pointerId === machine.pointerId) pointer = { x: event.clientX, y: event.clientY };
  });

  on('pointerup', (event) => {
    if (event.pointerId !== machine.pointerId) return;
    paintAt(event.pointerId, { x: event.clientX, y: event.clientY });
    step({ type: 'up', pointerId: event.pointerId });
    stopFrames();
  });

  /** The drag was interrupted: keep what it painted, without trusting its last position. */
  const interrupt = (pointerId: number) => {
    if (pointerId !== machine.pointerId) return;
    step({ type: 'cancel', pointerId });
    stopFrames();
  };
  on('pointercancel', (event) => interrupt(event.pointerId));
  // Capture moving from the slot pressed to the row group fires this on the slot, and it
  // bubbles here; only the row group losing it ends the drag.
  on('lostpointercapture', (event) => {
    if (event.target === dom.body) interrupt(event.pointerId);
  });

  // --- Keys: Space toggles, Shift+Arrows paint a rectangle ----------------------------

  // Capture, so this runs before roving focus moves focus on the same keys.
  on(
    'keydown',
    (event) => {
      const modified = event.ctrlKey || event.altKey || event.metaKey;
      if (modified || event.target !== dom.slots[focus.position]) return;
      const from = placeOf(focus.position, slotsPerDate);

      if (event.key === ' ') {
        // Not the browser's scroll.
        event.preventDefault();
        if (event.repeat) return;
        if (step({ type: 'down', pointerId: KEYBOARD, isPrimary: true, place: from })) {
          endKeyboardRectangle();
        }
        return;
      }

      if (!event.shiftKey || !ARROWS.has(event.key)) return;
      event.preventDefault();
      const target = gridKeyTarget(from, event, dateCount, slotsPerDate);
      const { first, count } = shownDates();
      const to = target && {
        ...target,
        dateIndex: Math.min(first + count - 1, Math.max(first, target.dateIndex)),
      };
      if (!to || (to.dateIndex === from.dateIndex && to.slotInDate === from.slotInDate)) return;
      // The slot where Shift started is the rectangle's first slot.
      if (machine.pointerId === undefined) {
        step({ type: 'down', pointerId: KEYBOARD, isPrimary: true, place: from });
      }
      focus.moveTo(slotIndexAt(to, slotsPerDate), { focus: true });
      step({ type: 'move', pointerId: KEYBOARD, place: to });
    },
    { capture: true },
  );
  on('keyup', (event) => {
    if (event.key === 'Shift') endKeyboardRectangle();
  });
  // Shift may be released elsewhere: focus leaving the grid (or the window) ends it too.
  on('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node && dom.body.contains(event.relatedTarget))) {
      endKeyboardRectangle();
    }
  });

  return {
    dispose() {
      listening.abort();
      stopFrames();
    },
  };
}
