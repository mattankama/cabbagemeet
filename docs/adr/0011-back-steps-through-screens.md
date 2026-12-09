# Back steps through screens and never returns to an old event link

Screens that share one event link get separate browser-history entries, so Back (and the iOS edge swipe) steps between them the way people expect. Submitting a response rewrites the tab's history so that Back can never reach the event link from before the submit. Without that, Back from the handoff screen would show the old event link, where you're still a pending participant. A second response from it would diverge from the first, with no way to reconcile them ([ADR-0001](./0001-event-state-lives-in-the-event-link.md)). Decided in the v1 grilling session on 2026-12-06.

## The decision

- Each history entry's `history.state` names its screen. On the entry screen, it also names the participant. The URL is only the event link, as in [ADR-0004](./0004-event-link-encoding.md).
- Picking a name on the event page pushes the entry screen. Back returns to the names and drops the unsubmitted selection.
- For the host, the create form's "Next: your availability" pushes the entry screen. Back returns to the create form, with its fields kept in memory. The URL has no event link until the host submits.
- On submit, the app:
  1. goes back one entry, to the event page or the create form, without rendering it;
  2. replaces that entry with the event page of the new event link;
  3. pushes the handoff screen, which drops the old entry screen from the forward history.

  Back from the handoff screen then shows the new event link: the event page with your response in it, or Results once the event is complete. The old event link is no longer in the tab's history.
- A reload restores the screen named in `history.state`. On the entry screen, it starts again with no slots marked, because an unsubmitted response is never stored. An event link opened without any state shows the screen that link calls for: create-event, the event page or Results.
- `history.state` belongs to the tab's session history, like the URL. It isn't device storage in ADR-0004's sense: nothing outlives the tab, and nothing remembers which participant you are across event links.

## Considered Options

- **One history entry per visit**, with in-app Back buttons. Simplest, but a stray Back or an edge swipe during entry leaves the site and loses the unsubmitted selection.
- **Pushing screens without rewriting history on submit.** Simpler code, but Back from the handoff screen reaches the old event link.
- **The screen in the URL** (for example `#entry/3/<payload>`). The screen would then be part of the event link, and would be handed off with it.

## Consequences

- The screen history (`src/app/screen-history.ts`) owns these moves, and reaches the tab's history only through the history seam. The submit sequence waits for one asynchronous `popstate` before it replaces and pushes, and no screen shows for that event: the browser's adapter doesn't report it.
- Node tests check every move's history entries against an in-memory history, and Playwright tests cover Back from every screen on top of them ([ADR-0007](./0007-testing-strategy.md)).
- When [ADR-0004](./0004-event-link-encoding.md) says the new event link replaces the old one in the tab's history, it means this sequence.
