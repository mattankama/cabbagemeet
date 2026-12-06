# Availability grid: the slots own touch, dates page when they don't fit, drags paint rectangles

On a phone, a finger on the availability grid has to either paint or scroll, and `touch-action` is fixed when a gesture starts ([research](../research/architecture-options.md) §3.6). We built the options as a throwaway prototype on the `prototype/availability-grid` branch and checked them on a real iPhone. The slots own touch: a finger on a slot always paints, and the page scrolls from everything else. When every date fits at 44 px or wider, the grid shows them all. Otherwise it pages them, five at a time, so nothing ever scrolls sideways. A drag paints a rectangle, and one combined grid shows both the group's heatmap and your own selection.

## The decision

- **Touch.**
  - `touch-action: none` goes on the slots and on nothing else. The effective touch-action is the intersection up the ancestor chain, so no container may set it.
  - The page scrolls from the time gutter, the date header and everything around the grid.
  - The sticky header block has `touch-action: pan-y` (plus `pinch-zoom` where supported). A vertical pan on it scrolls the page; a sideways swipe pages the dates.
- **Paging.** Every date shows at once when each column can be at least 44 px wide: tablets, desktop, and short events on phones. Otherwise the grid pages, 5 dates per page. 14 dates make pages of 5, 5 and 4, with columns of about 55–62 px on 360–393 px phones.
  - **Swipe.** A swipe on the sticky header moves the dates (header and slot columns as one strip) with the finger. The time gutter stays put. On release:
    - past 30% of a page width, or a flick faster than about 0.35 px/ms, it moves to the next page;
    - otherwise it springs back;
    - the first and last pages resist being pulled further.

    The swipe is scripted with pointer events and one CSS transition on `transform` (`--motion-base`, `--ease-standard`), so reduced motion makes it instant.
  - **Arrows.** Discreet arrows play the same slide: a muted chevron with no circle behind it and a 44 px tap area, dimmed at the first and last page.
  - **Range label.** The header shows the date range, with "1 of 3" under it.
  - A swipe on the slots always paints, never pages. A drag stays on its page.
- **Drag shape: rectangle.**
  - A drag paints every slot between the first slot pressed and the finger, across the dates on the page.
  - The first slot decides add or remove. Slots that leave the rectangle during the drag go back to how they were.
  - A tap toggles one slot (WCAG 2.5.7).
  - Painting is live and final: `pointercancel` keeps what was painted.
  - Only the pointer that started the drag counts. A second finger can't paint or end it.
- **Hit-testing.**
  - Hit-testing is coordinate math against rects read fresh on every pointer move and every auto-scroll frame. Touch has implicit pointer capture, and the content moves under a still finger.
  - The full 24 px slot pitch is the target. The 2 px gap between tiles is drawn inside it.
- **Auto-scroll: vertical only.**
  - During a drag, the page scrolls when the finger is within 40 px of the visible bottom edge, or of the top edge just under the sticky header.
  - It speeds up from 150 to 900 px/s toward the edge, and goes faster past it.
  - An edge scrolls only once the finger has left its zone during the drag, or has gone past the edge. So a drag that starts near an edge doesn't scroll away from under the finger.
  - These are starting values; the real grid may tune them.
- **One combined grid.**
  - The fill is the heatmap of the other participants' responses. Your selection is a 2 px white inset ring on every heat level.
  - On heat 5 (everyone free), a white ring alone is 2.10:1 against the fill, below WCAG 1.4.11's 3:1. So a 1 px dark line sits just inside the ring there. White against the line is 16.60:1, and the line against the fill is 7.90:1.
  - The tokens are `--color-slot-mark`, `--color-slot-mark-line`, `--slot-mark-width` and `--slot-mark-line-width` (see "Slot states" in [the design-system README](../design-system/README.md#slot-states)).

## What the tests showed

- **Real iPhone:**
  - Both touch models, both drag shapes and both time windows (9–17 and the longest, 0–24) worked with no major issues.
  - The paging swipe, the arrows and the 44 px fit rule worked as described above.
  - A pinch-zoom that starts on the slots is blocked. One that starts anywhere else zooms the page. That is the accessibility cost of the slots owning touch (research §3.6).
- **iOS Simulator:** rendering only, from screenshots of iOS Safari taken from the CLI. The hand-driven check in Claude Code Desktop's simulator pane ([ADR-0007](./0007-testing-strategy.md)) wasn't run; the real iPhone covered it.
- **Desktop Chrome, scripted pointer events:** these passed:
  - tap-to-toggle;
  - the rectangle, including putting slots back when it shrinks;
  - freehand drags with no gaps;
  - `pointercancel` keeping what was painted;
  - the second-finger guard;
  - auto-scroll painting under a still finger;
  - the swipe's snap, flick and edge resistance;
  - a drag staying on its page.
- **Android: still owed.** Run ADR-0007's real-phone checklist in Chrome on an Android phone before the real grid ships.

## Considered Options

- **All dates in one sideways scroller** (prototype variant A). The sideways pan could start only from the date header or the time gutter, and its scroll position was synced with a separate sticky header row. It kept every date's heat in view and let a rectangle span all dates. But it needed sideways auto-scroll and two synced scrollers. Paging gives wider slots on phones, and nothing scrolls sideways.
- **Freehand paint.** Painting the same hours on several dates takes a zigzag, and an overshoot has to be undone by hand.
- **Auto-scroll off.** The 0–24 window (1,152 px tall) would take several drags with a scroll in between.
- **Native scroll-snap for paging.** The header would get the browser's own momentum. But the slot columns would follow through scroll events and trail it by a frame during iOS momentum.
- **A dark ring on heat 5** (the step-3 decision). It passed contrast, but it was replaced so that your selection looks the same on every heat level. A plain white ring fails 3:1 on heat 5.
- **Separate "You" and "Group" grids.** This was the fallback if the ring didn't read. It isn't needed.
- Long-press, the axis split and a Select/Scroll toggle were dropped in step 3, before the prototype.

## Consequences

- The `availability-grid` module ([ADR-0003](./0003-framework-free-core-modules.md)) owns the drag state machine, hit-testing, auto-scroll and the paging gesture. The prototype's `drag-machine.ts`, `hit-test.ts` and `autoscroll.ts` show the shape, not the code. The prototype stays on its branch and is never merged.
- The keyboard model and ARIA (the APG grid pattern, research §3.6) aren't covered here and are still required. That includes what happens when keyboard focus moves past the last date on a page.
- Wide screens with only a few dates get very wide columns. A maximum column width is left to the real build.
- The read-only heatmaps (the event page and Results) aren't decided here. Their slots don't paint, so they don't need to own touch.
