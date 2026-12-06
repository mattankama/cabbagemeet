# The core modules are framework-free

The event-link codec, the results ranking, the availability grid and the month calendar are plain TypeScript modules. They import nothing from the screens, from `app/` or from any framework. The screens are thin and call them through small interfaces. This keeps the Svelte fallback cheap ([ADR-0002](./0002-vanilla-typescript-with-svelte-as-fallback.md)), because only the screens would move. It lets the step-4 grid prototype try out the drag state machine and hit-testing in the shape the real modules will have. The prototype itself is thrown away, and the real grid is written properly. It also puts the logic that needs the most tests where it can be tested without a DOM (codec, ranking) or in a real browser alone (grid, calendar).

## Layout

```
src/
  event/              the event, its roster and responses; pure, no DOM
  event-link/         event <-> event link (ADR-0004); one file per format version, never deleted; frozen fixtures
  results/            responses -> ranked time ranges
  availability-grid/  press-and-drag grid: drag state machine, hit-testing, keyboard model, painting
  month-calendar/     date picker for up to 14 dates (ADR-0006); reuses the grid's keyboard model
  screens/            create-event, event-page, availability-entry, handoff, results, broken-link (thin)
  app/                picks the screen from the decoded event link; listens for hashchange
  styles/             tokens.css, cascade layers, base styles
public/404.html       self-contained, links to /cabbagemeet/
tests/e2e/            Playwright
```

Module names use the glossary's words. The tokens file has one home at a time. It stays at `docs/design-system/tokens.css` until code starts, then moves to `src/styles/tokens.css`, and `docs/design-system/README.md` points to it there. It is never copied.
