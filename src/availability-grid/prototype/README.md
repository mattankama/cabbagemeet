# PROTOTYPE: availability grid (throwaway, never merged)

This lives only on the `prototype/availability-grid` branch. The verdict goes into ADR-0009. The real grid is written properly later in `src/availability-grid/` (ADR-0003). Only the *shape* of `drag-machine.ts` and `hit-test.ts` carries over, not their code.

**The question:** how should drag-to-select feel on phones? It's tested on a mock entry screen with one combined grid: the fill is the heatmap of the other participants' responses, and your selection is the 2px inset ring. The ring is white on every heat level; on heat 5 (everyone free) a 1px dark line just inside it keeps it readable.

## Run

```sh
npm install           # once
npm run prototype     # vite --host: open the Network URL on a phone on the same Wi-Fi
```

## Switches (floating yellow bar, also URL search params)

| Param | Values | What it changes |
|---|---|---|
| `variant` | `A` · `E` | Touch model. **A:** the slots own touch (`touch-action: none` on slots only); all 14 dates sit in a sideways scroller; the page scrolls from the time gutter, the date header and everything around the grid. **E (the verdict, default):** every date at once when each column can be at least 44 px wide; otherwise pages of dates. Swipe the sticky header and the dates (header and slot columns together) follow the finger, then snap to a page; the discreet arrows play the same slide. The slots own touch as in A. |
| `drag` | `rect` · `free` | Drag shape. **rect:** every slot between the first slot and the finger; slots that leave the rectangle go back to how they were. **free:** only the slots the finger passes over, interpolated between samples. |
| `window` | `9-17` · `0-24` | Time window: 16 slots (the default) or 48 (the longest, 1,152 px tall). |
| `autoscroll` | `on` · `off` | Scrolls during a drag when the finger is within 40 px of a visible edge: the page, plus the sideways scroller in A. An edge only scrolls once the finger has left its zone during the drag, or has gone past the edge. |
| `col` | `24` · `36` · `48` | A only: column width in px. |
| `per` | `3` · `4` · `5` | E only: dates per page when the dates don't all fit. |

←/→ on a keyboard switch between A and E. The readout shows the slots selected, the column width, the last pointer event on the slots, and how many `pointercancel` events and ignored pointers (second fingers) there were.

## Files

- `drag-machine.ts`: the drag state machine, DOM-free: add/remove decided by the first slot, rect/free, cancel keeps, one pointer only.
- `hit-test.ts`: coordinate-math hit-testing against fresh rects, DOM-free.
- `autoscroll.ts`: edge auto-scroll velocity, DOM-free.
- `grid-pointer.ts`: pointer events → the three modules above (shared by A and E).
- `grid-a.ts`, `grid-e.ts`: the two layouts.
- `fake-event.ts`: 20 participants, 14 dates, 10 responses, seeded so all six heat levels show up, both selected and unselected, on the first screen.
