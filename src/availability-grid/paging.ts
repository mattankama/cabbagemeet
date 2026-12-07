/**
 * Paging the grid's dates (ADR-0009, ADR-0010).
 *
 * - Every date shows when each column can be at least `MIN_COLUMN` px wide; otherwise
 *   the grid shows `PAGE_SIZE` dates at a time. The rule is checked again whenever the
 *   grid's width changes.
 * - The pager above the date headers holds the arrows and the range label ("Tue, Dec 1 –
 *   Sat, Dec 5", then "1 of 3"), a polite live region.
 * - A sideways swipe moves the dates with the finger. On release, past `SNAP_DISTANCE`
 *   of a page or faster than `FLICK_SPEED`, it turns the page; otherwise it springs back.
 *   The first and last pages resist being pulled further.
 * - A page turn slides every row's strip of dates by one shared offset (`--ag-page`, plus
 *   `--ag-drag` while a finger pulls), with one CSS transition on `transform`. Reduced
 *   motion makes it instant.
 */
import type { IsoDate } from '../event/event';
import { type GridDom, utcDate } from './grid-dom';

/** px: below this, the dates page instead of all showing at once. */
const MIN_COLUMN = 44;
/** Dates on a page when they don't all fit. */
const PAGE_SIZE = 5;

/** How far a press may move, in px, and still be a tap rather than a scroll or a swipe. */
export const TAP_SLOP = 8;
/** The share of a page's width that a released swipe must pass to turn the page. */
const SNAP_DISTANCE = 0.3;
/** px/ms: a flick at least this fast turns the page, however short. */
const FLICK_SPEED = 0.35;
/** ms: a swipe's speed is measured over this long before its release. */
const FLICK_WINDOW = 100;
/** How far the dates follow a finger that pulls past the first or last page. */
const EDGE_RESISTANCE = 0.3;

const SVG = 'http://www.w3.org/2000/svg';

/** An arrow button's chevron, drawn in a 24 px box. */
function chevron(path: string) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const line = document.createElementNS(SVG, 'path');
  line.setAttribute('d', path);
  svg.append(line);
  return svg;
}

function arrow(className: string, label: string, path: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `availability-grid__arrow ${className}`;
  button.setAttribute('aria-label', label);
  button.append(chevron(path));
  return button;
}

function span(className: string) {
  const node = document.createElement('span');
  node.className = className;
  return node;
}

/** "Tue, Dec 1 – Sat, Dec 5": the first and last date on a page, in the device locale. */
function rangeFormat() {
  const format = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return (from: IsoDate, to: IsoDate) => format.formatRange(utcDate(from), utcDate(to));
}

export interface PagingOptions {
  dom: GridDom;
  /** The event's dates, in date order. */
  dates: readonly IsoDate[];
  /**
   * Where a sideways swipe pages: on the entry grid, only on the sticky header block,
   * since a swipe on the slots paints; on a read-only grid, anywhere on it.
   */
  swipeOnSlots: boolean;
  /** The date to keep on screen when the layout changes: the tab stop's. */
  keepInView(): number;
  /** The dates on screen changed. */
  onPageChange(): void;
  /** The dates started moving: following a swipe, or sliding to a page. */
  onMove(): void;
  /** The dates came to rest. */
  onSettle(): void;
}

export interface Paging {
  /** The dates on screen, by index. */
  shownDates(): { first: number; count: number };
  /** Whether the dates are moving: following a swipe, or sliding to a page. */
  readonly moving: boolean;
  /** Slides to the page with a date, by index, unless it's on screen already. */
  showDate(date: number): void;
  /** Stops listening, and takes the pager away. */
  dispose(): void;
}

export function attachPaging(options: PagingOptions): Paging {
  const { dom, dates } = options;
  const formatRange = rangeFormat();

  // The arrows and the range label sit above the date headers, in the sticky header
  // block, but outside the grid: a grid holds only rows. The label is a polite live
  // region, so a page turn is announced.
  const pager = document.createElement('div');
  pager.className = 'availability-grid__pager';
  const previous = arrow('availability-grid__previous', 'Previous dates', 'M15 6l-6 6 6 6');
  const next = arrow('availability-grid__next', 'Next dates', 'M9 6l6 6-6 6');
  const label = document.createElement('div');
  label.className = 'availability-grid__range';
  label.setAttribute('aria-live', 'polite');
  const rangeDates = span('availability-grid__range-dates');
  const rangePage = span('availability-grid__range-page');
  label.append(rangeDates, rangePage);
  pager.append(previous, label, next);
  dom.grid.before(pager);
  /** Every row's strip slides the same way; the header's tells when a slide ends. */
  const headerStrip = dom.dateWindow.firstElementChild;

  /** Dates on screen at once: every date, or a page of them. */
  let columns = 0;
  let page = 0;
  const pages = () => Math.ceil(dates.length / columns);
  const shownDates = () => {
    const first = page * columns;
    return { first, count: Math.min(columns, dates.length - first) };
  };

  let moving = false;
  /** Counts the slides, so only the latest one settles. */
  let slides = 0;
  /** The dates have come to rest. */
  const settle = () => {
    slides++;
    if (!moving) return;
    moving = false;
    options.onSettle();
  };
  const startMoving = () => {
    slides++;
    if (moving) return;
    moving = true;
    options.onMove();
  };

  /** Shows the page, sliding to it when `slide` is set. */
  const show = (slide: boolean) => {
    const paged = pages() > 1;
    dom.root.toggleAttribute('data-paged', paged);
    dom.root.toggleAttribute('data-sliding', slide);
    pager.hidden = !paged;
    dom.root.style.setProperty('--ag-columns', String(columns));
    dom.root.style.setProperty('--ag-page', String(page));
    dom.root.style.setProperty('--ag-drag', '0px');
    if (!paged) {
      dom.root.style.setProperty('--ag-pager-height', '0px');
      return;
    }
    const { first, count } = shownDates();
    rangeDates.textContent = formatRange(dates[first] ?? '', dates[first + count - 1] ?? '');
    rangePage.textContent = `${page + 1} of ${pages()}`;
    // aria-disabled rather than disabled, so a dimmed arrow keeps focus.
    for (const [button, dimmed] of [
      [previous, page === 0],
      [next, page === pages() - 1],
    ] as const) {
      if (dimmed) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
    }
    dom.root.style.setProperty('--ag-pager-height', `${pager.offsetHeight}px`);
  };

  interface Swipe {
    pointerId: number;
    x: number;
    y: number;
    /** Until it has moved past the tap slop, it may still be a tap. */
    state: 'pending' | 'swiping';
    /** The page's width when the swipe started, in px. */
    pageWidth: number;
    /** Where the pointer has been, to measure a flick's speed. */
    track: { x: number; time: number }[];
  }
  let swipe: Swipe | undefined;

  /**
   * Slides to a page, as far as there is one, or back to the page shown. The dates
   * settle when the slide ends: at once under reduced motion.
   */
  const slideTo = (to: number) => {
    swipe = undefined;
    const before = page;
    page = Math.min(pages() - 1, Math.max(0, to));
    show(true);
    startMoving();
    if (page !== before) options.onPageChange();
    const slide = slides;
    // Reading the animations brings the styles up to date, which starts the slide.
    const running = headerStrip?.getAnimations() ?? [];
    if (running.length === 0) settle();
    else {
      Promise.all(running.map((animation) => animation.finished)).then(
        () => {
          if (slide === slides) settle();
        },
        // Cut short by a newer slide or a swipe, which settles in its own time.
        () => {},
      );
    }
  };

  /** Applies the fit rule to the grid's width now. */
  const layout = () => {
    const width = dom.root.clientWidth - dom.corner.offsetWidth;
    const fit =
      width / dates.length >= MIN_COLUMN ? dates.length : Math.min(PAGE_SIZE, dates.length);
    if (fit === columns) {
      // The pager's height follows its text.
      if (pages() > 1) dom.root.style.setProperty('--ag-pager-height', `${pager.offsetHeight}px`);
      return;
    }
    swipe = undefined;
    const before = page;
    columns = fit;
    page = Math.floor(options.keepInView() / columns);
    show(false);
    settle();
    if (page !== before) options.onPageChange();
  };
  layout();

  const resizing = new ResizeObserver(layout);
  resizing.observe(dom.root);

  const listening = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    listener: (event: HTMLElementEventMap[K]) => void,
  ) => target.addEventListener(type, listener, { signal: listening.signal });

  on(previous, 'click', () => {
    if (page > 0) slideTo(page - 1);
  });
  on(next, 'click', () => {
    if (page < pages() - 1) slideTo(page + 1);
  });

  // --- The swipe: the dates follow the finger, then settle on a page ---------------

  /** Whether a press on `target` can start a swipe. */
  const swipesFrom = (target: EventTarget | null) => {
    if (!(target instanceof Element) || target.closest('button')) return false;
    if (options.swipeOnSlots) return dom.root.contains(target);
    return pager.contains(target) || dom.head.contains(target);
  };

  /** How far the dates follow a pull: less past the first or last page. */
  const resist = (dx: number) => {
    const pastEdge = (page === 0 && dx > 0) || (page === pages() - 1 && dx < 0);
    return pastEdge ? dx * EDGE_RESISTANCE : dx;
  };

  /** The page a released swipe settles on. */
  const releasedOn = (released: Swipe) => {
    const last = released.track.at(-1) ?? { x: released.x, time: 0 };
    const dx = last.x - released.x;
    const recent = released.track.filter(({ time }) => time >= last.time - FLICK_WINDOW);
    const oldest = recent[0] ?? last;
    const speed = (last.x - oldest.x) / Math.max(1, last.time - oldest.time);
    const far = Math.abs(dx) >= released.pageWidth * SNAP_DISTANCE;
    const flick = Math.abs(speed) >= FLICK_SPEED && Math.sign(speed) === Math.sign(dx);
    if (Math.abs(dx) <= TAP_SLOP || !(far || flick)) return page;
    return dx < 0 ? page + 1 : page - 1;
  };

  on(dom.root, 'pointerdown', (event) => {
    // A mouse's main button, a finger or a pen tip.
    if (pages() < 2 || swipe || !event.isPrimary || event.button !== 0) return;
    if (!swipesFrom(event.target)) return;
    swipe = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      state: 'pending',
      pageWidth: dom.dateWindow.getBoundingClientRect().width,
      track: [{ x: event.clientX, time: event.timeStamp }],
    };
  });

  on(dom.root, 'pointermove', (event) => {
    if (event.pointerId !== swipe?.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    if (swipe.state === 'pending') {
      if (Math.hypot(dx, dy) <= TAP_SLOP) return;
      // More up or down than sideways: the page scrolls, and the dates stay.
      if (Math.abs(dy) >= Math.abs(dx)) {
        swipe = undefined;
        return;
      }
      swipe.state = 'swiping';
      try {
        // Keeps a mouse swipe going outside the grid too.
        dom.root.setPointerCapture(event.pointerId);
      } catch {
        // A pointer the browser doesn't know, such as a scripted one.
      }
      startMoving();
    }
    swipe.track.push({ x: event.clientX, time: event.timeStamp });
    // The dates follow the finger with no transition.
    dom.root.removeAttribute('data-sliding');
    dom.root.style.setProperty('--ag-drag', `${resist(dx)}px`);
  });

  on(dom.root, 'pointerup', (event) => {
    if (event.pointerId !== swipe?.pointerId) return;
    const released = swipe;
    swipe = undefined;
    if (released.state !== 'swiping') return;
    released.track.push({ x: event.clientX, time: event.timeStamp });
    slideTo(releasedOn(released));
  });

  /** The swipe was interrupted: back to the page it started on. */
  const interrupt = (pointerId: number) => {
    if (pointerId !== swipe?.pointerId) return;
    const interrupted = swipe;
    swipe = undefined;
    if (interrupted.state === 'swiping') slideTo(page);
  };
  on(dom.root, 'pointercancel', (event) => interrupt(event.pointerId));
  // Capture moving from the element pressed to the grid fires this on that element,
  // and it bubbles here; only the grid losing it ends the swipe.
  on(dom.root, 'lostpointercapture', (event) => {
    if (event.target === dom.root) interrupt(event.pointerId);
  });

  return {
    shownDates,
    get moving() {
      return moving;
    },
    showDate(date) {
      if (date < 0 || date >= dates.length) return;
      const to = Math.floor(date / columns);
      if (to !== page) slideTo(to);
    },
    dispose() {
      listening.abort();
      resizing.disconnect();
      pager.remove();
    },
  };
}
