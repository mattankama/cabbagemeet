# AGENTS.md

## CabbageMeet

A static site where a group finds a time to meet, with no server: the event and every response travel in the event link, handed from one participant to the next until the event is complete. `GLOSSARY.md` defines the domain words (participant, roster, slot, time range, event link, handoff); use them in code, docs and issues.

Commands are the `package.json` scripts. Before the first test run, install the browsers with `npx playwright install chromium firefox webkit`. A test file named `*.browser.test.ts` runs in Vitest Browser Mode; any other `src/**/*.test.ts` runs in Node.

## Decisions by area

The ADRs in `docs/adr/` are binding. Before working in an area, read its ADR:

- **State, storage, anything server-side**: ADR-0001. The event link is the only state; nothing is stored on the device.
- **The event link codec**: ADR-0004. The payload sits in the hash fragment. Each format version is frozen, and its decoder and fixture links stay forever. Decoding returns a failure result instead of throwing.
- **Language, tooling, browser support**: ADR-0002. Vanilla TypeScript (strict, type-checked by TypeScript 7), Vite, Biome. Svelte 5 is the fallback for the screens only. Features above the browser floor (Safari 16.4) are enhancements with a fallback.
- **Module layout**: ADR-0003. `event`, `event-link`, `results`, `availability-grid` and `month-calendar` are framework-free and import nothing from `screens/` or `app/`. Screens are thin, with one `render`/`dispose` contract each.
- **Styling and tokens**: ADR-0005 and `docs/design-system/README.md`. Plain CSS in cascade layers, dark-only. Components read role tokens only, never the hue-named palette (`--gray-900`, `--sage-300`). `[CM]` marks values decided for CabbageMeet; the rest are captured as-is. `src/styles/tokens.css` is the only copy of the tokens (ADR-0003).
- **Components and motion**: ADR-0006. Native HTML first, in-house for the rest; CSS transitions and View Transitions driven by motion tokens.
- **Availability grid and read-only heatmaps**: ADR-0009 (touch, drag) and ADR-0010 (keyboard, ARIA, read-only heatmaps, column width). The slots own touch (`touch-action: none` on slots only), dates page five at a time with a finger-following header swipe when they don't fit at 44 px, drags paint rectangles, and one combined grid shows your selection as a white ring on every heat level. Read-only heatmaps page the same way, but their slots don't own touch.
- **Screens and the Back button**: ADR-0011. Each screen is a history entry; on submit the app rewrites the tab's history so Back never reaches the old event link.
- **Tests**: ADR-0007. Which layer (Vitest, Vitest Browser Mode, Playwright, Claude Code's iOS Simulator, the real-phone checklist) covers what. A UI change is done once it has been checked in iOS Safari through the iOS Simulator pane in Claude Code Desktop. In a session without the pane, such as the CLI, report that check as still owed.
- **Deploy**: ADR-0008. GitHub Pages under `/cabbagemeet/`, deployed by Actions once every test passes.

`docs/research/architecture-options.md` is the research behind these ADRs; where the two differ, the ADR wins.

## A public repo

The repo goes public, history included, at the first deploy (ADR-0008).

- Name the design system's two source sites only as Source A and Source B.
- Changes reach `main` only through pull requests, and the owner merges them.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for mattankama/cabbagemeet, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default label names (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Prototypes

Build every prototype with Matt Pocock's prototype skill (`mattpocock-skills:prototype`) and follow its rules: throwaway code on its own `prototype/<name>` branch, never merged into `main`, with the verdict recorded in an ADR.
