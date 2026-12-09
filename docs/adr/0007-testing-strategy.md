# Testing: unit, real-browser and end-to-end tests, plus a real-phone checklist

No tool reproduces touch faithfully. Playwright's touchscreen API only taps, synthetic events aren't trusted by the browser, and device emulation isn't iOS Safari. So each test layer covers what it can, and real phones cover the rest:

- **Vitest unit tests:**
  - `event-link`: every frozen fixture from every format version decodes; every truncated prefix and every altered byte gives a failure result, never an exception; the realistic worst-case fixture stays at or under 2,000 characters.
  - `results`: ranking, merging slots into time ranges, ties.
  - The screen history (`app/screen-history`, [ADR-0011](./0011-back-steps-through-screens.md)), against an in-memory history, the history seam's second adapter: every move between screens and the history entries it writes, the screen a reload restores, and every submit that can't finish.
- **Vitest Browser Mode tests** (Playwright provider) for the availability grid and the month calendar in Chromium, Firefox and WebKit: the keyboard model, ARIA attributes, mouse drags. The create-event screen's roster fade is tested here too, with and without reduced motion, because Firefox runs only in this layer. So are the browser's adapter for the history seam (one move for each Back, Forward or event link opened in the tab, and none for the app's own going back) and the entry screen's Submit, which hands a response over once, or again after a submit that couldn't finish.
- **Playwright end-to-end tests** on emulated phones: the full handoff loop across several pages, the broken-link and newer-version screens, and the Copy and Share fallbacks. Touch drags are sent through Chrome DevTools Protocol touch events, which works in Chromium only.
- **Claude Code's iOS Simulator** (the simulator pane in Claude Code Desktop, which needs macOS and Xcode with the iOS platform): Claude opens the site in the simulator's Safari, taps through the screens and checks screenshots; drags can be done by hand in the pane. Before the real phones, it's the only layer that runs iOS Safari itself, so it catches iOS-only rendering and scroll-versus-drag problems early. It runs locally, not in CI, and a mouse isn't a finger, so it doesn't replace the real-phone checklist.
- **A manual checklist on a real iPhone and a real Android phone before each release**: scrolling versus dragging, long-press callouts, edge-swipe-back, rubber-band overscroll.

## Considered Options

- **Screenshot (visual-regression) tests**: baselines must be generated in CI, they flake across operating systems, and re-skins are rare. Not in v1.
- **Unit tests only**: would leave the grid and the handoff loop, where breakage hurts most, to manual testing.
