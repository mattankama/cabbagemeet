# Native HTML and in-house components; motion is CSS and View Transitions

Components come from native HTML first (`<button>`, `<dialog>`, `<details>`, `<select>`). Whatever native HTML lacks is built in-house. That includes the month calendar for picking up to 14 dates: it follows the [APG date-picker pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/) and reuses the keyboard model the availability grid needs anyway. A headless library may be added later, but only where native HTML falls short and only if a company or organization maintains it. Styled libraries are out, because their look would fight our tokens. Motion is CSS transitions, plus same-document View Transitions for screen changes, with durations and easing as tokens and one global reduced-motion rule. There is no animation library, and no haptics.

## Considered Options

- **Zag date picker** (`@zag-js/vanilla`): company-backed, with a built-in maximum number of dates, but the heaviest option, and its vanilla adapter is the least used.
- **Cally, Vanilla Calendar Pro**: each has a single maintainer.
- **Web Awesome and other styled kits**: they bring their own look and use shadow DOM.
- **AutoAnimate** (4.3 KB) for roster names being added and removed: not worth a dependency.
- **Motion, GSAP**: more than needed, and GSAP's licence isn't an open-source one.
- **Haptics on Android only**: iOS has no vibration API, Firefox on Android reports success without vibrating, and none of it can be tested in CI.

## Consequences

- Testing the calendar's and the grid's accessibility (keyboard, ARIA) is our job ([ADR-0007](./0007-testing-strategy.md)).
- `popover` isn't available everywhere above the browser floor ([ADR-0002](./0002-vanilla-typescript-with-svelte-as-fallback.md)), so tooltips and the Copy confirmation are in-house.
