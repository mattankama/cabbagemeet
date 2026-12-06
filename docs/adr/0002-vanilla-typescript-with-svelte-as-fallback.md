# Vanilla TypeScript, with Svelte 5 as the named fallback

CabbageMeet is written in TypeScript with no UI framework. Vite builds it, TypeScript 7 alone type-checks it (strict), and Biome lints and formats it. The two hardest parts are smooth press-and-drag on the grid and re-skinning, and those are pointer-events and CSS problems that no framework solves. A framework would add a runtime, a compiler and, for Svelte or typescript-eslint, a TypeScript 6 install beside TypeScript 7, all for a six-screen app with one maintainer. The supported browsers are Vite's default floor: Safari/iOS 16.4+, Chrome/Edge 111+, Firefox 114+.

## Considered Options

- **Svelte 5 + Vite (no SvelteKit)** is the fallback. The trigger: writing the event page in vanilla turns out verbose or messy. Then the screens move to Svelte. The core modules stay as they are ([ADR-0003](./0003-framework-free-core-modules.md)). The cost is ESLint + Prettier with Svelte plugins, plus TypeScript 6 beside 7 until `svelte-check` can use the TypeScript 7 API.
- **Preact 11 + Signals**: 11.0 was two months old, and React libraries need compat workarounds.
- **React, Vue, Solid 2, Lit, Astro, SvelteKit**: rejected in [the research](../research/architecture-options.md) §2.
- **JSDoc-typed JavaScript without a build**: the event-link codec and the results ranking are fiddly bit and range code, where types catch mistakes. TypeScript 7 also dropped several JSDoc forms.

## Consequences

- Features above the floor are enhancements:
  - View Transitions (Safari 18) fall back to an instant swap;
  - `popover` (iOS 18.3) can't be relied on, so tooltips and the Copy confirmation are in-house;
  - `Uint8Array.toBase64` needs a `btoa` fallback.
- With no framework conventions, the screens need discipline: one `render`/`dispose` contract per screen.
