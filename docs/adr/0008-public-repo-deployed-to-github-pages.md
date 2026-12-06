# A public repo, deployed to GitHub Pages by Actions

The repo goes public so that GitHub Pages and Actions are free. On GitHub Free, a private repo can't publish Pages, and the site is public on the internet either way. A GitHub Actions workflow deploys on every push to `main`, after type-checking and all tests pass (unit, browser and end-to-end, per [ADR-0007](./0007-testing-strategy.md)). The workflow:

- builds with Vite's `base: '/cabbagemeet/'`;
- pins actions by commit hash;
- ships a small self-contained 404 page;
- adds no service worker.

## Before the repo goes public

The owner flips the visibility at the first deploy. Done before that:

- The design-system docs no longer name their two source sites.
- This repo's `user.email` is set to the owner's GitHub noreply address, so every new commit uses it.
- The one existing commit was rewritten to the noreply address and force-pushed on 2026-12-05, with the rule against force-pushes lifted briefly for it. No commit in the history carries the personal address any more.

## Considered Options

- **Private repo + GitHub Pro**: paying to hide nothing secret.
- **Deploying after unit tests only**: faster, but the grid and the handoff loop are where breakage hurts.
- **A service worker**: adds staleness and update logic, and offline use isn't a goal. Pages caches `index.html` for up to 10 minutes, which the version check in [ADR-0004](./0004-event-link-encoding.md) handles.

## Consequences

- Changes to `main` go through pull requests (repository rule).
- Everything in the repo becomes public, history included.
