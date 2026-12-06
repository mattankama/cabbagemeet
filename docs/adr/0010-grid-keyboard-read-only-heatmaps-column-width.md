# Grids: keyboard focus pages with it, read-only heatmaps swipe anywhere, columns stop at 96 px

[ADR-0009](./0009-availability-grid-touch-and-drag.md) settled touch and drag for the availability grid. It left three things open: the keyboard model, the read-only heatmaps on phones, and very wide columns. They were settled in the v1 grilling session on 2026-12-06. The read-only heatmaps (on the event page and Results) are the same grid with painting switched off, so everything here applies to all three grids unless it says otherwise.

## The decision

- **Read-only heatmaps on phones.**
  - They lay out and page exactly like the entry grid. Every date shows when each column can be at least 44 px wide; otherwise there are five dates per page, with the arrows, the range label and the finger-following swipe.
  - Their slots don't paint, so they don't own touch. The whole grid has `touch-action: pan-y` (plus `pinch-zoom` where supported). A sideways swipe on the slots pages too, a vertical pan scrolls the page, and pinch-zoom works everywhere.
  - A tap on a slot shows its tooltip ("4 of 6 free · can't: Ana, Ben"). A press counts as a tap when it doesn't move far enough to start a swipe.
  - The entry grid differs in only one gesture: there, a sideways swipe on the slots paints.
- **ARIA**, following the APG grid pattern:
  - `role="grid"`, with one `row` per time, a `columnheader` per date, a `rowheader` per time and a `gridcell` per slot.
  - One tab stop (roving `tabindex`).
  - Each slot's accessible name gives the date, the time and the count. Read-only grids add the names of the participants who can't make it.
  - The entry grid sets `aria-selected` on every slot. Read-only grids set `aria-readonly="true"`, and show a slot's tooltip while it has keyboard focus.
  - The range label is a polite live region, so paging is announced.
- **Keys.**
  - The arrow keys move focus one slot.
  - Focus moves pages with it. Arrow Right on a page's last date plays the same slide (instant under reduced motion), and focus lands on the next page's first date, at the same time. Arrow Left works the same way backwards. Focus stops at the event's first and last date and never wraps.
  - Home and End go to the event's first and last date in the row. Ctrl+Home and Ctrl+End go to its first and last slot. Both page as needed.
  - Page Up and Page Down keep the browser's default.
  - Entry grid only:
    - Space toggles the focused slot.
    - Holding Shift while pressing arrows paints a rectangle, live, from the slot where you started. It runs through the same drag state machine as a pointer: that slot decides add or remove, and slots that leave the rectangle go back.
    - The rectangle stays on its page: Shift+Arrow at a page edge doesn't move focus. Releasing Shift ends the rectangle.
- **Column width.** Columns stretch with the space, up to 96 px on any screen (`--grid-column-max-width`, four slot heights). A grid narrower than its container sits at the left, lined up with the text above it.

## Considered Options

- **Read-only heatmaps:**
  - *Swipe on the header only.* The same gestures as the entry grid, but a small swipe target on a grid whose slots have no reason to own touch.
  - *All dates in one sideways scroller.* Native momentum, but it brings back the synced sticky header that ADR-0009 dropped, and it looks different from the entry grid.
  - *All 14 dates squeezed in.* Columns of about 20 px on a 360 px phone, below WCAG 2.5.8's 24 px for the tap-for-tooltip target.
- **Focus at a page edge:**
  - *Stop there and page with the arrow buttons.* More keys, and keyboard users have to leave the grid to page.
  - *Page Up and Page Down switch pages.* That departs from the APG grid pattern, where they move focus by rows.
- **Selecting many slots with the keyboard:**
  - *Space only.* Meets WCAG 2.1.1, but marking a whole 9–17 day takes 16 presses.
  - *Space sets an anchor, Shift+Space fills to it.* Familiar from file lists, but nothing shows until the second key.
- **Column width:** a centred grid, a 128 px cap, or no cap at all (one date would be a single column about 700 px wide).
