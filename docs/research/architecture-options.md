# CabbageMeet: architecture options

Research notes, 2026-12-05. **Nothing here is decided.** The decisions taken from it are in [ADR-0002](../adr/0002-vanilla-typescript-with-svelte-as-fallback.md) to [ADR-0008](../adr/0008-public-repo-deployed-to-github-pages.md), and where they differ, the ADRs win. The doc lays out options and trade-offs for an architecture interview. Domain words follow [`GLOSSARY.md`](../../GLOSSARY.md). The settled constraint is [ADR-0001](../adr/0001-event-state-lives-in-the-event-link.md): every event and every response lives in the event link.

Method: every claim links to the source that owns it: specs, MDN or browser-compat data, vendor docs, source repos, release notes. Where I measured something myself, or had to fall back on a secondary source, the text says so. Versions come from the npm registry and GitHub releases, checked on 2026-12-05.

---

## 1. Summary

**Three stacks that each hang together:**

| | Stack A: Vanilla TypeScript | Stack B: Svelte 5 | Stack C: Preact 11 + Signals |
|---|---|---|---|
| Build | Vite 8 | Vite 8 + `vite-plugin-svelte` (no SvelteKit) | Vite 8 + `@preact/preset-vite` |
| Styling | Plain CSS + custom-property tokens in `@layer`s | Same tokens + Svelte's scoped `<style>` | Same tokens + CSS Modules (or plain CSS) |
| Runtime JS | none beyond app code | Svelte runtime (compiled, tree-shaken) | ~5–10 KB gzip (measured, §3.2) |
| Lint/format | Biome | ESLint + Prettier with Svelte plugins (Biome's Svelte support is experimental) | Biome |
| Tests | Vitest + Playwright | Vitest (+ `vitest-browser-svelte`) + Playwright | Vitest (+ community `vitest-browser-preact`) + Playwright |
| Components, calendar (flagged, §4) | Native HTML + Zag via `@zag-js/vanilla` (date picker with `maxSelectedDates`) | Bits UI (headless; Calendar `type="multiple"` + `maxDays`) | Zag via `@zag-js/preact` |
| Motion (flagged, §4) | CSS + View Transitions + AutoAnimate | Svelte built-ins (`prefersReducedMotion`) + View Transitions | CSS + View Transitions + AutoAnimate |
| Priority 1: polish, re-skin | Good | Strong | Good |
| Priority 2: drag mechanics | Strong | Strong | Strong (if the grid bypasses the virtual DOM) |
| Priority 3: small, one maintainer | Strong (matches the maintainer's precedent) | Good (compiler + toolchain coupling) | Good |

Tailwind v4 can replace plain CSS in any stack. It only clearly wins if the imported design system turns out to *be* Tailwind (§3.4).

**What most of the decision comes down to:** the two hardest parts behave the same whichever framework is picked:
1. **Re-skinning is a CSS question, not a framework question.** The design system will arrive as a two-layer `tokens.css` (raw palette plus role names). Every stack consumes it through one token layer.
2. **Smooth press-and-drag is a pointer-events-and-CSS question.** The grid's drag state machine, hit-testing and heatmap painting are best written as plain TypeScript and dropped into any of the three stacks.

So the framework choice mostly decides how the *screens* get written (create event, event page, availability entry, handoff, results, broken link) and how much tooling the maintainer keeps alive.

> **FLAGGED RECOMMENDATION (a suggestion to confirm in the interview, not a decision):** **Stack A: Vanilla TypeScript + Vite + plain CSS custom-property tokens, Biome, Vitest, Playwright.** The event link goes in the **hash fragment** as **bit-packed binary → optional `deflate-raw` → base64url**, with a version byte. Components come from native HTML plus Zag (headless), and motion from CSS plus View Transitions (§4). The fallback, if a vanilla prototype of the event page feels too verbose, is **Stack B (plain Svelte 5 + Vite)**. That swap is cheap if the codec, results and grid modules stay framework-free (§3.7).

Most important findings:
- **GitHub Pages from a private repo needs GitHub Pro** on a personal account, and the site is public on the internet either way ([GitHub plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)).
- **The worst-case event link is about 1.0k characters for realistic responses, and up to 3.1k for incompressible ones** with the binary encoding (§5). The upper end is over **Discord's 2,000-character message limit** ([Discord API](https://docs.discord.com/developers/resources/message)). It sits comfortably inside browser limits (Chrome 2 MB, Firefox 1 MB).
- **A query string would hit GitHub Pages' request-line limit.** I measured `414` responses above ~8,190 characters. A query string also sends the event to GitHub's servers, which log visitor IPs. A hash fragment is never sent ([RFC 9110 §7.1](https://www.rfc-editor.org/rfc/rfc9110#section-7.1)).
- **Phones force a scroll-versus-drag decision.** At the WCAG 2.2 minimum target size of 24×24 CSS px, a 48-slot day is 1,152 px tall, so the page *must* scroll. Meanwhile `touch-action` is fixed at gesture start ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action)). This needs a real-device prototype (§3.6).
- **Components and motion come from a separate trusted source, not the design's source site.** Headless libraries (Zag, Bits UI, Ark UI) take our dark-only `tokens.css` most cleanly. Zag covers all three stacks with the same multi-date picker (`maxSelectedDates`). Same-document View Transitions became Baseline on 2025-10-14, so CSS + View Transitions can be the motion baseline in every stack (§4).
- **TypeScript 7 (native, July 2026) ships no programmatic API yet.** Svelte, Vue and Astro checkers and typescript-eslint still need TypeScript 6 alongside it ([TS 7.0 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)). Plain `.ts`/`.tsx` stacks avoid that.

---

## 2. Stack options

### Stack A: Vanilla TypeScript + Vite + plain CSS tokens

**What it is.** `.ts` modules and no UI framework. Screens are small modules that render with `<template>`/DOM APIs, with an optional tiny `html` helper written in-house. Vite 8 handles dev and build. Styles are plain CSS in cascade layers, built on a semantic token file. Screen changes use the View Transitions API, and smaller effects use CSS transitions.

| Priority | Fit | Why |
|---|---|---|
| 1 Polish, re-skin | Good | All styling is plain CSS reading tokens, so re-skinning means editing one adapter file. Polish uses platform features: same-document View Transitions are Baseline as of 2025-10-14 ([web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)), `@starting-style` is newly available, and the Web Animations API is widely available. Every enter, leave or reorder effect is written by hand, though. |
| 2 Mechanics | Strong | Nothing sits between pointer events and the DOM. Slot state lives in `data-*` attributes and per-slot CSS custom properties. |
| 3 Maintainability | Strong | No runtime dependencies, and closest to the maintainer's precedent (plain HTML/CSS/JS + Actions deploy). The risk is that hand-written state→DOM code grows ad hoc across five or six screens. |

**Folder sketch:** see §3.7 for the shared layout. Stack A specifics:
```
src/screens/event-page/event-page.ts      # render(root, event, actions) → dispose()
src/screens/event-page/event-page.css
src/ui/html.ts                             # optional ~30-line tagged-template helper
```

**Testing:** Vitest for codec and results. Vitest Browser Mode (Playwright provider) mounts the grid module directly into a real browser. Playwright e2e covers mobile emulation (§3.8).

**Risks:** screen code turning into scattered, unstructured DOM updates; re-implementing list transitions; no component conventions to lean on. Mitigation: strict module boundaries (§3.7) and one `render`/`dispose` contract per screen.

### Stack B: Svelte 5 + Vite (plain, no SvelteKit)

**What it is.** Svelte 5.60 components (runes: `$state`, `$derived`, `$effect`, `$props`) compiled by `@sveltejs/vite-plugin-svelte` 7.3, which requires Vite 8 and Svelte ≥ 5.46 ([npm peer ranges](https://registry.npmjs.org/@sveltejs/vite-plugin-svelte/latest)). Svelte's docs allow this setup ("You can also use Svelte directly with Vite via vite-plugin-svelte") but recommend SvelteKit by default ([Svelte docs](https://svelte.dev/docs/svelte/getting-started)). SvelteKit adds little here. It has one route, and its hash router would compete with the event link for `location.hash` (§3.2).

| Priority | Fit | Why |
|---|---|---|
| 1 Polish, re-skin | Strong | Scoped `<style>` blocks are plain CSS that read the same tokens. Built-in `transition:`/`animate:` use the Web Animations API, which "can run off the main thread" ([Svelte transitions](https://svelte.dev/docs/svelte/transition)). Caveat: a global `prefers-reduced-motion` CSS rule doesn't affect them, so use `prefersReducedMotion` from `svelte/motion` (same page). |
| 2 Mechanics | Strong | Fine-grained updates. The grid's pointer logic stays a plain TS module behind a thin component. |
| 3 Maintainability | Good | Less screen boilerplate than vanilla, but it adds a compiler, a component language and plugin coupling. `svelte-check` 4.7 accepts only TypeScript `^5 \|\| ^6` ([npm](https://registry.npmjs.org/svelte-check/latest)). Biome's Svelte support is experimental ([Biome](https://biomejs.dev/introduction/language-support/)), so lint and format means ESLint + `eslint-plugin-svelte` + Prettier + `prettier-plugin-svelte`. |

**Folder sketch differences:** `src/screens/*/Screen.svelte`, `src/availability-grid/AvailabilityGrid.svelte` (wraps `drag.ts`, `hit-test.ts`, `keyboard.ts`), and shared reactive state in `src/app/state.svelte.ts`. Runes work in `.svelte.ts` files ([runes](https://svelte.dev/docs/svelte/what-are-runes)).

**Testing:** Vitest + `vitest-browser-svelte` (listed as official by [Vitest](https://vitest.dev/guide/browser/)) or `@testing-library/svelte` 5.4. Playwright for e2e.

**Risks:** two TypeScript versions (7 for speed, 6 for `svelte-check`/typescript-eslint) until TS 7.1's API lands in the Svelte tools. TS 7.1 RC lists Svelte "content mappers" as prototyped or in progress ([TS 7.1 RC](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/)). SvelteKit 3 also shipped on 2026-10-01 ([Svelte blog](https://svelte.dev/blog/sveltekit-3-is-here)), and the docs steer toward it.

### Stack C: Preact 11 + Signals + Vite

**What it is.** Preact 11.3 (11.0 released 2026-09-30, [release](https://github.com/preactjs/preact/releases/tag/11.0.0)) with `@preact/signals` 2.11. TSX is checked by plain `tsc` (TypeScript 7 works, with no framework-specific checker). Styling uses plain CSS tokens, optionally with CSS Modules (built into Vite, [Vite features](https://vite.dev/guide/features)).

| Priority | Fit | Why |
|---|---|---|
| 1 Polish, re-skin | Good | No built-in transition system, so use CSS, View Transitions, or AutoAnimate's Preact adapter (§4). Styling is as plain as Stack A. |
| 2 Mechanics | Strong if done right | Re-rendering all 672 slots through the virtual DOM on every `pointermove` is avoidable. Signals passed straight into JSX "update in-place without Virtual DOM diffing" ([Preact Signals](https://preactjs.com/guide/v11/signals)). Or keep the grid imperative, as in Stack A. |
| 3 Maintainability | Good | Small runtime and a React-like API. `preact/compat` lets most React libraries run, with TypeScript caveats ([Switching to Preact](https://preactjs.com/guide/v10/switching-to-preact)). Biome handles TSX natively. |

**Folder sketch differences:** `src/screens/*/Screen.tsx`, `src/availability-grid/AvailabilityGrid.tsx`, shared signals in `src/app/state.ts`.

**Testing:** Vitest + `vitest-browser-preact` (community, per [Vitest](https://vitest.dev/guide/browser/); peer `preact ^10 || ^11`) or `@testing-library/preact` 3.2 (peer `preact >=10`). Playwright for e2e.

**Risks:** Preact 11 is only about two months old. Some React libraries' types need `skipLibCheck` ([Preact docs](https://preactjs.com/guide/v10/switching-to-preact)). `@preact/preset-vite` needs `@babel/core` as a peer ([npm](https://registry.npmjs.org/@preact/preset-vite/latest)).

### Stacks considered and not shortlisted

| Option | Why not shortlisted |
|---|---|
| React 19.3 | Measured 116 KB gzip for the published (unminified) production files, an upper bound (§3.2). Its strengths (Compiler 1.0, stable `<ViewTransition>` in [19.3](https://react.dev/blog/2026/09/09/react-19-3)) don't outweigh the weight here. |
| Solid 2.0 | Fine-grained, and components run once ([Solid docs](https://docs.solidjs.com/)). But 2.0 went stable only on 2026-11-17 ([release](https://github.com/solidjs/solid/releases/tag/solid-js%402.0.0)), and the tooling is mid-migration. `vite-plugin-solid` 2.x still declares `solid-js ^1.7.2`, and `@solidjs/testing-library` for 2.x is `1.0.0-rc.2` ([npm](https://registry.npmjs.org/@solidjs/testing-library)). |
| Vue 3.5 | Capable (`<Transition>`, [docs](https://vuejs.org/guide/built-ins/transition.html)), but the runtime is heavier (43.9 KB gzip measured, untree-shaken). Vapor Mode is still in 3.6 beta ([v3.6.0-beta.1](https://github.com/vuejs/core/releases/tag/v3.6.0-beta.1)). Template type checking needs TS 6. |
| Lit 3 / shadow-DOM Web Components | Shadow DOM blocks document styles. Only custom properties inherit ([Lit styles](https://lit.dev/docs/components/styles/)), which complicates absorbing imported component CSS. Light DOM rendering is "generally not recommended" ([Lit shadow DOM](https://lit.dev/docs/components/shadow-dom/)). |
| Astro 7 (islands) | "Designed for building content-rich websites" ([Why Astro](https://docs.astro.build/en/concepts/why-astro/)). CabbageMeet would be a single island, so Astro only adds a layer. |
| SvelteKit 3 + adapter-static | Viable (§3.2), but routing and prerendering add concepts the app doesn't need. |

---

## 3. Per-axis notes

### 3.1 Language: JavaScript, TypeScript, JSDoc-typed JS

| Option | Pros | Cons |
|---|---|---|
| **TypeScript (`.ts`)** | Types the bit layout, the event model and decode results (discriminated unions). Vite transpiles `.ts` out of the box. | Vite "does NOT perform type checking", so run `tsc --noEmit` separately ([Vite](https://vite.dev/guide/features)). A build step is required. |
| **JSDoc-typed JS + `checkJs`** | Runs in the browser without a build, closest to precedent. `@import`, `@typedef`, `@satisfies` and `@template` are supported ([TS handbook](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html)). | TS 7 dropped some JSDoc forms: `@enum` is no longer special, Closure-style function types are gone, and `@typedef` must be self-contained ([TS 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)). Verbose for complex types (opinion). |
| **Plain JS** | Zero tooling. | The codec and ranking are fiddly bit and range code, exactly where types catch mistakes (opinion). |

TypeScript status, December 2026:
- TS 7.0 (2026-07-08) is "a 10x faster native port". `strict` is on by default. It "does not ship with an API", so Vue, Svelte, Astro and typescript-eslint stay on TS 6, installable side by side as `@typescript/typescript6` (`tsc6`) ([TS 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)).
- TS 7.1 RC (2026-12-04) improves the API and adds "content mappers" for Svelte, Vue and Astro, some still as open PRs. Stable is expected "in the next two weeks" ([TS 7.1 RC](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/)).
- Peer ranges today: typescript-eslint 8.74 wants `typescript >=4.8.4 <6.1.0`, `svelte-check` wants `^5 || ^6`, and `@astrojs/check` wants `^5 || ^6` (npm registry).
- Svelte components take `lang="ts"` for type-only syntax without a preprocessor ([Svelte TS](https://svelte.dev/docs/svelte/typescript)).

### 3.2 UI framework

Runtime sizes below are **my own measurements** (2026-12-05): `gzip -9` of the published production file from jsDelivr, not tree-shaken, so treat them as indicative. Vendor claims are quoted separately.

| Framework (version) | Runtime size | Reactivity model | Fit for up to 14×48 = 672 slots with a live heatmap | Transitions | Maintenance signals |
|---|---|---|---|---|---|
| **Vanilla / Web Components** | 0 | Manual DOM | Best raw control: toggle `data-on` and `--count` per slot | View Transitions (Baseline newly available 2025-10-14: Chrome 111, Firefox 144, Safari 18), CSS, WAAPI ([web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)) | The platform |
| **Preact 11.3.0** | Core 4.98 KB, +hooks 6.3 KB, signals +3.8 KB. Vendor: "Fast 3kB alternative to React" ([preactjs.com](https://preactjs.com/)) | Virtual DOM; signals can skip the VDOM ([docs](https://preactjs.com/guide/v11/signals)) | Good with signals or an imperative grid | None built in | 11.0 on 2026-09-30; active ([releases](https://github.com/preactjs/preact/releases)) |
| **Svelte 5.60.2** | No single figure published (not found on svelte.dev). Compiled, with tree-shaken runtime helpers | Compiler + signals (runes) | Very good | `transition:`, `animate:`, `svelte/motion` (WAAPI) ([docs](https://svelte.dev/docs/svelte/transition)) | Very active; SvelteKit 3 on 2026-10-01 ([blog](https://svelte.dev/blog)) |
| **SvelteKit 3.5 + adapter-static 4.0** | as Svelte + router | as Svelte | as Svelte | as Svelte | Config now in `vite.config.ts`; `svelte.config.js` "no longer supported" ([adapter-static](https://svelte.dev/docs/kit/adapter-static)) |
| **Solid 2.0.4** | `solid.js` 12.25 KB (unminified; excludes `@solidjs/web`) | Fine-grained signals; components run once | Very good | None built in | 2.0 stable 2026-11-17; ecosystem catching up (above) |
| **React 19.3.1** | react + react-dom-client + scheduler: 116 KB (published files are unminified, so an upper bound) | Virtual DOM + Compiler 1.0 auto-memoization ([React Compiler](https://react.dev/learn/react-compiler/introduction)) | OK with care | `<ViewTransition>` stable in 19.3 ([blog](https://react.dev/blog/2026/09/09/react-19-3)) | React Foundation under the Linux Foundation ([blog](https://react.dev/blog)) |
| **Vue 3.5.47** | 43.9 KB (full `runtime.esm-browser.prod`) | Compiler-informed virtual DOM ([docs](https://vuejs.org/guide/extras/rendering-mechanism)) | Good | `<Transition>`, `<TransitionGroup>` ([docs](https://vuejs.org/guide/built-ins/transition.html)) | Vapor Mode in 3.6 beta (beta.17, June 2026) |
| **Lit 3.3.3** | `lit-core.min.js` 6.07 KB. Vendor: "around 5 KB (minified and compressed)" ([lit.dev](https://lit.dev/)) | Reactive properties → template re-render | Good | None built in | Last release 2026-05-14 |
| **Astro 7.4** | Islands: zero JS by default, hydrate with `client:*` ([islands](https://docs.astro.build/en/concepts/islands/)) | Per-island framework | One big island | View transitions are tied to page navigation ([docs](https://docs.astro.build/en/guides/view-transitions/)) | Active |

**SvelteKit static adapter vs plain Svelte + Vite.** adapter-static "will prerender your entire site as a collection of static files". It documents GitHub Pages: set `paths.base`, generate a fallback `404.html`, and add `.nojekyll` only when *not* deploying with Actions ([adapter-static](https://svelte.dev/docs/kit/adapter-static)). Its `router.type: 'hash'` determines the route from `location.hash` and requires links to "start with #/" ([config](https://svelte.dev/docs/kit/configuration)). That collides with putting the event in the hash unless it's namespaced (for example `#/e/<payload>`). `output.bundleStrategy: 'inline'` can emit one self-contained HTML file (same page). Plain Svelte + Vite avoids all of this. CabbageMeet picks its screen from decoded state, not from a route.

**Web Components caution for re-skinning.** Shadow DOM encapsulates styles, so "document-level styles don't affect the contents of a shadow tree", though custom properties do inherit ([Lit styles](https://lit.dev/docs/components/styles/)). If custom elements are used in Stack A, render into light DOM (no shadow root) so the imported design system's CSS reaches them.

### 3.3 Build tool and dev server

**Vite 8.4.1** (2026-12-02, Rolldown-based, [Vite build guide](https://vite.dev/guide/build)):
- **Base path:** for `https://<USERNAME>.github.io/<REPO>/`, "set `base` to `'/<REPO>/'`" ([static deploy](https://vite.dev/guide/static-deploy)). So `base: '/cabbagemeet/'`. A relative `base: './'` is also supported, and `import.meta.env.BASE_URL` exposes the value ([build](https://vite.dev/guide/build)). Prefer the absolute form, because `404.html` can be served at any depth, where relative asset paths break.
- **Default target:** Chrome/Edge ≥ 111, Firefox ≥ 114, Safari ≥ 16.4 (Baseline Widely Available, fixed per major) ([build](https://vite.dev/guide/build)).
- **Built in:** TypeScript transpile (no type check), CSS Modules (`*.module.css`), and Lightning CSS minification ([features](https://vite.dev/guide/features)).
- **Phone testing:** `--host` / `server.host: true` listens on LAN addresses ([server options](https://vite.dev/config/server-options)). `vite preview` "is intended for previewing the build locally and not meant as a production server" ([static deploy](https://vite.dev/guide/static-deploy)).

**Is no-build realistic?** For Stack A with JSDoc-typed JS, yes. Native ES modules and import maps are Baseline widely available since March 2023 ([MDN importmap](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap)), native CSS nesting since 2026-06 ([web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)), and Pages can deploy a folder straight from a branch. Costs:
- no content-hashed filenames, so a deploy can mix cached old and new files for up to 10 minutes (§3.10);
- no `.ts`, `.svelte` or JSX, and no Tailwind compile;
- Preact without a build goes via HTM + import maps ([Preact no-build](https://preactjs.com/guide/v11/no-build-workflows)). Its examples load from a CDN, which counts as a **runtime third-party service** and breaks a hard constraint, so modules would have to be vendored into the repo;
- Vitest still uses Vite internally (dev-only).

### 3.4 Styling: absorbing an unknown design system

The design system arrives as a **two-layer `tokens.css`**: a raw palette plus role names (`--color-bg`, `--color-accent`, `--space-*`, `--radius-*`). It is **dark-mode only**. Its exact format beyond that is unknown.

**Common foundation for every option:** an *adapter layer*. Components read only CabbageMeet's semantic tokens (`--cm-surface`, `--cm-accent`, `--cm-heat-0…n`, `--cm-radius-slot`…), and one file maps them onto the imported roles (`--cm-accent: var(--color-accent)`). Re-skinning then means swapping the import and re-pointing that one file.

| Approach | Imported as CSS custom properties | Imported as Tailwind config | Imported as component styles | Dark mode | Responsive / container queries | Cost |
|---|---|---|---|---|---|---|
| **Plain CSS + custom properties + `@layer`** | Native: import into `@layer vendor` and map in the adapter | One-time translation to CSS variables | `@import "ds.css" layer(vendor)` puts it below app layers. "Unlayered styles win" ([MDN @layer](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@layer)) | Dark-only today. `light-dark()` is Baseline widely available (2026-11-13) if light mode returns ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/light-dark), [web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)) | Container queries widely available since 2025-08-14 ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@container)) | Zero deps |
| **CSS Modules** (Vite built in) | Same tokens; class names are local | as above | Global vendor classes need `:global` escapes | same | same | Build-time only |
| **Tailwind v4.3** (CSS-first) | `@theme` vars generate utilities *and* are emitted as `:root` custom properties. `@theme inline` maps to existing vars. `--color-*: initial` drops defaults ([theme](https://tailwindcss.com/docs/theme)) | **Native**: legacy JS config via `@config` ([directives](https://tailwindcss.com/docs/functions-and-directives)) | Utilities live in markup, so imported component CSS must be rewritten or wrapped | `prefers-color-scheme` by default, or `@custom-variant dark` ([dark mode](https://tailwindcss.com/docs/dark-mode)) | Built-in `@container`, `@sm`… ([responsive](https://tailwindcss.com/docs/responsive-design)) | Floor: Chrome 111 / Safari 16.4 / Firefox 128. Not for use with Sass. Discourages mixing with CSS Modules ([compatibility](https://tailwindcss.com/docs/compatibility)). Svelte `<style>` blocks need `@reference` to use `@apply` |
| **vanilla-extract 1.21** | Map into a typed `createThemeContract`. Themes compile to hashed CSS variables ([theming](https://vanilla-extract.style/documentation/theming/)) | Manual | Manual | Theme classes | Via CSS | Build plugin plus TS-authored styles: the most indirection |

Other notes:
- **Design-token interchange:** the W3C Community Group Design Tokens Format published its first stable version, **2025.10** (`$value`/`$type`, aliases, `.tokens.json`) ([DTCG 2025.10](https://www.designtokens.org/TR/2025.10/format/); [preview draft](https://www.designtokens.org/tr/drafts/format/)). Style Dictionary 5.8 has had "first-class support for the DTCG format" since v4, but "2025.10 does not have full support yet" ([Style Dictionary](https://styledictionary.com/info/dtcg/)). It only matters if the design system comes as JSON tokens rather than CSS.
- **Heatmap colours from tokens:** `color-mix()` (widely available since 2025-11-09) can derive each heat level from `--color-accent` and `--color-bg` ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/color-mix)), so the heatmap re-skins with the palette.
- **Scoping without a build:** `@scope` became Baseline newly available on 2026-03-24 ([web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)).

### 3.5 Event-link encoding

**Hash fragment vs query string**

| | `#fragment` | `?query` |
|---|---|---|
| Sent to the server? | **No.** "The target URI excludes the reference's fragment component" ([RFC 9110 §7.1](https://www.rfc-editor.org/rfc/rfc9110#section-7.1); [RFC 3986 §3.5](https://www.rfc-editor.org/rfc/rfc3986#section-3.5); [MDN](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment)) | Yes, to GitHub's servers. Pages logs visitor IPs ([About Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages)) |
| GitHub Pages behaviour | Never sees it | **Measured 2026-12-05:** the query is ignored (same `ETag` with and without it). A request-target above ~8,190 characters gets **HTTP 414**. RFC 9110 only recommends supporting 8,000 octets ([§4.1](https://www.rfc-editor.org/rfc/rfc9110#section-4.1)) |
| Link-preview bots | Fetch the page without the fragment (follows from RFC 9110), so every event link gets the same static preview (inference) | Bots receive the event data |
| Redirects (http→https, missing trailing slash) | Survives: Fetch copies the request's fragment onto the redirect location ([Fetch](https://fetch.spec.whatwg.org/)). Pages 301s `/cabbagemeet` → `/cabbagemeet/` (measured) | Survives |
| History | Setting `location.hash` is a fragment navigation that adds a session-history entry ([HTML](https://html.spec.whatwg.org/multipage/browsing-the-web.html#navigate-fragid)) and fires `hashchange` ([web-features: hashchange](https://cdn.jsdelivr.net/npm/web-features/data.json)). `history.replaceState` swaps the current entry instead ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/History/replaceState)) | Same |

Messaging services still store the whole message text, fragment included. ADR-0001 already accepts that anyone holding the event link can read it.

**Proposed format (an option, not a decision)**
1. **Version byte first.** Byte 0 = format version (low bits) + flags (for example "compressed"). Decoders for *every* released version stay in the codebase forever, because event links can be days old. A version newer than the app knows shows "this link needs a newer CabbageMeet, reload" (pages are cached up to 10 minutes, §3.10).
2. **Bit-packed body.** Title (UTF-8, length-prefixed), host time zone (IANA name), first date + day deltas, start and end hour, roster names, a "has responded" bitmask, then one bitmap per *responded* participant only (dates × 2 × hours bits). Unanswered participants cost one bit each.
3. **Optional `deflate-raw`.** Compress, and keep whichever of compressed or uncompressed is smaller (flag bit). My measurements show raw wins for small events (§5).
4. **base64url without padding** ([RFC 4648 §5](https://www.rfc-editor.org/rfc/rfc4648#section-5)). Its alphabet uses only RFC 3986 *unreserved* characters (`A–Z a–z 0–9 - _`, [§2.3](https://www.rfc-editor.org/rfc/rfc3986#section-2.3)), so nothing gets percent-encoded. Non-ASCII "denser" alphabets backfire: the URL parser percent-encodes code points above U+007E in fragments ([WHATWG URL](https://url.spec.whatwg.org/#fragment-percent-encode-set)).
5. **Integrity check.** Add a short checksum (or use `deflate` instead of `deflate-raw`: zlib framing adds an Adler-32, [RFC 1950](https://www.rfc-editor.org/rfc/rfc1950)), so a truncated or altered event link reliably shows the friendly error. For compressed payloads, `DecompressionStream` throws a `TypeError` if "the end of the compressed input has not been reached" ([Compression spec](https://compression.spec.whatwg.org/)). Uncompressed payloads need the checksum.

**Encoding building blocks**

| Building block | Support / status | Notes |
|---|---|---|
| `CompressionStream('deflate-raw')` | Baseline widely available (2025-11-09). `deflate-raw` itself since Chrome 103, Firefox 113, Safari 16.4 ([MDN BCD](https://cdn.jsdelivr.net/npm/@mdn/browser-compat-data/data.json)) | Streams only, **async**, no synchronous variant ([spec](https://compression.spec.whatwg.org/), updated 2026-10-19). The spec also defines `brotli`, but Chrome lacks it (BCD), so it's unusable. |
| `fflate` 0.8.3 | MIT; "8kB package (3kB for inflate only)" ([README](https://github.com/101arrowz/fflate)) | Synchronous DEFLATE if an async codec is unwanted. |
| `lz-string` 1.5.0 | Last npm release 2023-03. A v2 layout is on `master` but unreleased ([repo](https://github.com/pieroxy/lz-string)) | Compresses *strings* (typically JSON). The URI-safe alphabet is `A–Z a–z 0–9 + - $` (source). `+` reads as a space if anything parses it as form data. **Lengths not measured** (§5). |
| `Uint8Array.prototype.toBase64({alphabet:'base64url', omitPadding:true})` | Baseline 2025, newly available: Chrome 140, Firefox 133, Safari 18.2 ([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Uint8Array/toBase64)) | Older iOS needs a fallback. `btoa`/`atob` are widely available ([web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)), so a 10-line wrapper works everywhere. |

**Real-world length limits**

| Where | Limit | Source / confidence |
|---|---|---|
| Chrome | 2 MB URL maximum; omnibox shows 32 kB | Primary: [Chromium URL display guidelines](https://chromium.googlesource.com/chromium/src/+/main/docs/security/url_display_guidelines/url_display_guidelines.md) |
| Firefox | `network.standard-url.max-length` = 1 MB | Primary: [StaticPrefList.yaml](https://raw.githubusercontent.com/mozilla-firefox/firefox/main/modules/libpref/init/StaticPrefList.yaml) |
| Safari | No published limit found | Unverified |
| GitHub Pages (query only) | ~8,190-character request-target, then 414 | First-hand measurement, 2026-12-05 (binary search against `primer.github.io/octicons/`) |
| **Discord** | **2,000 characters** per message (API) | Primary: [Discord API](https://docs.discord.com/developers/resources/message). Nitro raising it to 4,000, and longer pastes turning into a text file, is per Discord support pages I couldn't fetch (HTTP 403), seen only in search snippets: **secondary** |
| Slack | Keep `text` ≤ 4,000 (may be split); truncation above 40,000 | Primary for the API: [chat.postMessage](https://docs.slack.dev/reference/methods/chat.postMessage). Composer behaviour unverified |
| WhatsApp | Cloud API text body max 4,096 characters | Primary but **API only**: [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/messages/text-messages). Consumer app unverified |
| Telegram | Bot API text 1–4,096 characters | Primary but API only: [Bot API](https://core.telegram.org/bots/api#sendmessage) |
| Messenger | Not verified (the Send API page didn't render for me) | Unverified |
| iMessage / SMS / RCS | Apple publishes no limit. SMS splits into segments and carriers may convert to MMS | Unverified, needs manual tests |
| Email | RFC 5322: lines "MUST be no more than 998 characters, and SHOULD be no more than 78" ([RFC 5322 §2.1.1](https://www.rfc-editor.org/rfc/rfc5322#section-2.1.1)), so long links get wrapped by encoders. Outlook truncating at ~2,083–2,085 characters is reported in Microsoft Q&A community threads ([example](https://learn.microsoft.com/en-us/answers/questions/1063670/outlook-for-microsoft-365-truncating-long-urls)): **secondary** | Mixed |

Linkification: no first-party specs exist for how iMessage, WhatsApp, Slack and others detect link boundaries. base64url's alphabet avoids trailing punctuation that linkifiers commonly strip. That is an inference; a manual paste test is open question 5 (§6).

**Handoff screen notes:**
- `navigator.share()` needs HTTPS and a user gesture, and is **not Baseline**. It's missing on desktop Firefox; Chrome desktop has it since 128, Chrome Android since 61, Safari since 12.1 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share), [BCD](https://cdn.jsdelivr.net/npm/@mdn/browser-compat-data/data.json)). Always offer Copy as well.
- `navigator.clipboard.writeText` must run inside a user-gesture handler in Safari and Firefox (BCD notes).
- github.io sites are served over HTTPS automatically ([Pages HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)).

### 3.6 Input mechanics

**Pointer Events** cover mouse, touch and pen through one API (`pointerType` is `mouse`, `pen` or `touch`). Baseline widely available since 2023-01, Safari 13+ ([W3C Pointer Events](https://www.w3.org/TR/pointerevents/); [web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)).

| Topic | Fact | Design consequence |
|---|---|---|
| Implicit capture | On a direct-manipulation device (touch), the UA sets pointer capture to the `pointerdown` target ([Pointer Events §3.1.3](https://www.w3.org/TR/pointerevents/)) | `event.target` stays on the first slot during a touch drag, so hit-testing must be explicit |
| Hit-testing | `document.elementFromPoint` (widely available) vs **coordinate math** from a `getBoundingClientRect()` cached at `pointerdown` | Coordinate math suits a regular grid: no per-move DOM queries. Call `setPointerCapture` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture)) on the grid container |
| Scroll vs drag | `touch-action` is decided "when a gesture is started" and later changes don't apply. When the browser starts panning, the page gets `pointercancel` ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action); [spec](https://www.w3.org/TR/pointerevents/)) | Pointer Events can't "take back" a scroll that has started |
| Passive defaults | `touchstart`/`touchmove` listeners on `window`, `document` or `body` default to passive ([DOM](https://dom.spec.whatwg.org/#default-passive-value)) | Don't rely on `preventDefault`; use `touch-action` |
| Touch Events fallback | Canceling `touchmove` suppresses scrolling, but UAs may send non-cancelable events. Touch Events is a "legacy API" ([Touch Events CG](https://w3c.github.io/touch-events/)) | A long-press built on Touch Events is possible but fragile |
| Target size | WCAG 2.2 SC 2.5.8 (AA): targets ≥ 24×24 CSS px, or spacing exception ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)) | 48 slots × 24 px = 1,152 px tall; 14 dates × 24 px = 336 px wide. Phones must scroll vertically, and 14 columns barely fit a 375 px screen alongside time labels |
| Dragging alternative | SC 2.5.7 (AA): dragging functions must also work "by a single pointer without dragging" ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)) | Tapping one slot must toggle it |

**Scroll-vs-drag options for phones (prototype before deciding):**

| Option | How | Pros | Cons |
|---|---|---|---|
| A. Immediate drag, grid owns touch | `touch-action: none` on the grid; the page scrolls only from outside it (headers, gutters) | Most direct; works with Pointer Events alone | A finger on the grid can't scroll the page; blocks pinch-zoom (MDN accessibility warning) |
| B. Immediate drag, axis split | `touch-action: pan-y` on the grid; horizontal drags select | Vertical scroll keeps working | Dragging *down* a day column, the natural motion, scrolls instead. `pan-left/right/up/down` are unsupported in Safari ([BCD](https://cdn.jsdelivr.net/npm/@mdn/browser-compat-data/data.json)) |
| C. Long-press to start | Hold ~300 ms, then drag | Scrolling stays natural | Needs Touch Events + non-passive `touchmove` on the grid element (fragile, above), or option A plus a hand-written scroll. iOS long-press brings callouts and selection; mitigate with `-webkit-touch-callout: none` (iOS only) and `-webkit-user-select: none` (iOS needs the prefix, per BCD) |
| D. Explicit mode | A "Select / Scroll" toggle switches the grid's `touch-action` | Predictable; accessible | One extra control; mode errors |
| E. Paged dates on phones | Show 3–5 dates per page with swipe or arrows; the grid fits the viewport, combined with A | Avoids most conflict; bigger targets | More UI; layout differs by device |

**Other iOS Safari notes:**
- `touch-action: manipulation` removes the double-tap-zoom delay ([WebKit blog, 2015](https://webkit.org/blog/5610/more-responsive-tapping-on-ios/)).
- `getCoalescedEvents()` only exists from Safari 18.2 (BCD). Not needed for a snapping grid.
- Use `dvh`/`svh` viewport units (widely available since 2025-06, [web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)) for full-height layouts.
- Behaviour I couldn't verify from primary sources and must test on a device: edge-swipe-back near the left edge, and rubber-band overscroll during a drag.

**Painting during a drag:** batch to `requestAnimationFrame`, update only the slots that changed, keep group counts incrementally, and colour each slot with a per-slot `--count` custom property plus `color-mix()`. Then the heatmap is pure CSS and re-skins with the tokens.

**Keyboard and ARIA:** follow the APG grid pattern: `role="grid"`, `row`, `gridcell`, `columnheader` (dates), `rowheader` (times), and `aria-selected`. Arrow keys move focus, Home/End/Ctrl+Home/Ctrl+End jump, Shift+Arrow optionally extends a selection, and the grid has one tab stop ([APG Grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)). Space toggles the focused slot.

**Haptics:**
- `navigator.vibrate` is unsupported in Safari and iOS. Firefox Android returns `true` but doesn't vibrate. Chrome Android requires a user gesture ([BCD](https://cdn.jsdelivr.net/npm/@mdn/browser-compat-data/data.json); [MDN Vibration API](https://developer.mozilla.org/en-US/docs/Web/API/Vibration_API)).
- iOS 18 gives haptic feedback only when a person *taps* an `<input type=checkbox switch>` ([WebKit Safari 18.0](https://webkit.org/blog/15865/webkit-features-in-safari-18-0/)). There's no general API, so haptics can only be an Android-only enhancement.

### 3.7 Folder structure (deep modules)

Each module hides a lot of behaviour behind a small interface. Only the screens and the grid wrapper differ between stacks.

```
src/
  event/                 # domain model; pure, no DOM
    event.ts             # type Event, Response; createEvent, addResponse, isComplete, unansweredParticipants
  event-link/            # DEEP: event ⇄ event link
    index.ts             # public: encodeEventLink, decodeEventLink, CURRENT_VERSION
    v1.ts                # v1 binary layout (reader/writer); later v2.ts… never deleted
    bits.ts              # BitWriter/BitReader
    base64url.ts         # toBase64 with btoa fallback
    compress.ts          # deflate-raw via CompressionStream (or fflate)
    fixtures/            # frozen event links from every released version
  results/               # DEEP: responses → ranked time ranges
    rank.ts              # rankTimeRanges(event, opts) → RankedRange[] (who can't make each)
  availability-grid/     # DEEP: the press-and-drag grid
    index.ts             # mountAvailabilityGrid(host, props) → { update(props), destroy() }
    drag.ts              # pure drag state machine (down/move/up/cancel → slot set)
    hit-test.ts          # pointer coordinates → slot index
    keyboard.ts          # APG grid keyboard model
    paint.ts             # rAF-batched data-attribute and --count updates
  screens/               # thin; stack-specific files
    create-event/  event-page/  availability-entry/  handoff/  results/  broken-link/
  app/
    router.ts            # decide the screen from decoded state + hashchange
  styles/
    tokens.css           # CabbageMeet semantic tokens → imported design-system roles (adapter)
    layers.css           # @layer reset, vendor, tokens, base, components, utilities;
    base.css
  main.ts
public/404.html          # self-contained; links to /cabbagemeet/
tests/e2e/               # Playwright
```

Interface sketches. These matter because they set the seams.

```ts
// event-link
export function encodeEventLink(event: Event): Promise<string>;            // fragment payload
export function decodeEventLink(payload: string): Promise<DecodeResult>;
export type DecodeResult =
  | { ok: true; event: Event; version: number }
  | { ok: false; reason: 'empty' | 'truncated' | 'corrupt' | 'newer-version' };

// results
export function rankTimeRanges(event: Event, opts?: { minSlots?: number; limit?: number }): RankedRange[];
export type RankedRange = { date: string; startSlot: number; endSlot: number; available: string[]; unavailable: string[] };

// availability grid (framework-free core; Svelte/Preact wrap it)
export function mountAvailabilityGrid(host: HTMLElement, props: GridProps): GridHandle;
```

The codec is async if it uses `CompressionStream`. The `fflate` option makes it synchronous.

### 3.8 Testing

| Layer | Tool | What to cover |
|---|---|---|
| Unit | **Vitest 5.1** (requires Vite ≥ 6.4, Node ≥ 22.12, per [Vitest 5](https://vitest.dev/blog/vitest-5)) | Codec round-trips; **every frozen fixture from every version decodes**; every truncated prefix → `{ok:false}` (never throws); size budget (assert worst-case length ≤ N); `rankTimeRanges` edge cases (no common slot, ties, adjacent-range merging) |
| Component | **Vitest Browser Mode**, Playwright provider: real Chromium, Firefox, WebKit ([Browser Mode](https://vitest.dev/guide/browser/)) | Grid keyboard model, ARIA attributes, mouse drags. `userEvent.pointer` is "5.1.0+ experimental", and the Playwright provider "does not support touch pointer keys" ([interactivity](https://vitest.dev/api/browser/interactivity)) |
| E2E | **Playwright 1.65** with device emulation ([emulation](https://playwright.dev/docs/emulation)) | Full handoff loop across several pages; broken-link screen; Copy/Share fallbacks |
| Touch drag | Chromium only: CDP `Input.dispatchTouchEvent` (touchStart/Move/End) via `newCDPSession`. "CDP sessions are only supported on Chromium-based browsers" ([BrowserContext](https://playwright.dev/docs/api/class-browsercontext); [CDP protocol JSON](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/json/browser_protocol.json)) | Drag paints slots; `pointercancel` handling |
| Pen | CDP `Input.dispatchMouseEvent` with `pointerType: 'pen'` (same JSON) | Pen drag parity |

**What can't be tested faithfully:**
- Playwright's `touchscreen` API only has `tap()` ([Touchscreen](https://playwright.dev/docs/api/class-touchscreen)).
- `locator.dispatchEvent()` touch gestures: "locator.dispatchEvent() does not set Event.isTrusted property" ([touch events](https://playwright.dev/docs/touch-events)). By inference, synthetic events like these can't exercise `touch-action` or native scrolling.
- I found no first-party statement on whether CDP-injected touches trigger native scrolling. Verify that in a spike.
- Device emulation sets UA, viewport and touch flags ([emulation](https://playwright.dev/docs/emulation)). It isn't iOS Safari, so iOS-specific behaviour (callouts, rubber-banding, edge-swipe, haptics) needs a manual checklist on real devices via `vite --host`.

**Visual regression (cheap, optional):** `toHaveScreenshot()`. "Browser rendering can vary based on the host OS, version, settings, hardware", so generate baselines in the CI environment ([snapshots](https://playwright.dev/docs/test-snapshots)). Useful for catching re-skin regressions.

**Component testing in Playwright:** the experimental `@playwright/experimental-ct-*` packages "have been removed". The new stable approach mounts "stories" through your own dev server ([component testing](https://playwright.dev/docs/test-components)).

### 3.9 Linting and formatting

| Option | Status | Fit |
|---|---|---|
| **Biome 2.6** | One binary for lint + format of JS/TS/JSX/CSS/JSON. Vue, Svelte and Astro support is "experimental and must be enabled explicitly". HTML formatter experimental ([language support](https://biomejs.dev/introduction/language-support/)) | Best for Stacks A and C |
| **ESLint 10 + Prettier 3.10** | ESLint 10 removed eslintrc (flat config only) and dropped Node < 20.19 ([v10 release](https://eslint.org/blog/2026/02/eslint-v10.0.0-released/), [migration](https://eslint.org/docs/latest/use/migrate-to-10.0.0)). typescript-eslint needs TS < 6.1 (npm). `eslint-plugin-svelte` 3.24 and `prettier-plugin-svelte` 4.2 support Svelte 5 | Needed for Stack B; heavier config |
| **Oxlint 1.x** | "50 to 100 times faster than ESLint"; Vue, Svelte and Astro "by linting only their `<script>` blocks"; JS plugins alpha ([Oxlint](https://oxc.rs/docs/guide/usage/linter.html)) | Option for speed; less mature for `.svelte` |

### 3.10 Deploy (GitHub Actions → Pages)

**Repo visibility, plan and cost:**
- On GitHub Free the repository must be public ([creating a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)). GitHub Pro adds Pages for private repositories ([plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans)).
- "GitHub Pages sites are publicly available on the internet, even if the repository for the site is private" ([publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)).
- Private Pages (access-controlled) need an organization on Enterprise Cloud ([visibility](https://docs.github.com/en/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site)).
- Actions on private repos draw from included compute: Free $12/month, Pro $18/month, Linux runner $0.006/min. Public repos are free ([Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)).

**Workflow:** this follows Vite's guide; action versions are checked against the latest releases. Vite's guide pins full commit SHAs.

```yaml
name: Deploy to GitHub Pages
on:
  push: { branches: [main] }
  workflow_dispatch:
permissions: { contents: read, pages: write, id-token: write }
concurrency: { group: pages, cancel-in-progress: true }
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: { name: github-pages, url: "${{ steps.deployment.outputs.page_url }}" }
    steps:
      - uses: actions/checkout@v7            # v7.0.1, 2026-07-20
      - uses: actions/setup-node@v7          # v7.2.0, 2026-12-02
        with: { node-version: lts/*, cache: npm }
      - run: npm ci
      - run: npm run check && npm test       # tsc --noEmit + vitest run (+ playwright if wanted)
      - run: npm run build
      - uses: actions/configure-pages@v6     # v6.0.0, 2026-03-25
      - uses: actions/upload-pages-artifact@v5   # v5.0.0, 2026-04-10
        with: { path: ./dist }
      - id: deployment
        uses: actions/deploy-pages@v5        # v5.0.1, 2026-09-01
```

Sources:
- Vite's guide gives the same steps, `contents: read / pages: write / id-token: write`, `concurrency: pages` with cancel-in-progress, and "set Source to GitHub Actions" ([Vite static deploy](https://vite.dev/guide/static-deploy)).
- The deploy job needs "a minimum of `pages: write` and `id-token: write`", and the default environment is `github-pages` ([custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)).
- `upload-pages-artifact` v4+ excludes dotfiles; v5 added `include-hidden-files` ([releases](https://github.com/actions/upload-pages-artifact/releases), [README](https://github.com/actions/upload-pages-artifact)).
- Jekyll doesn't run on an Actions-built artifact, so `.nojekyll` is only for branch deploys ([adapter-static](https://svelte.dev/docs/kit/adapter-static); [creating a site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)).

**404 handling:** GitHub Pages serves a `404.html` from the publishing source ([custom 404](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site)). Every event lives at `/cabbagemeet/#…`, so 404s only come from typos. A small, self-contained `public/404.html` linking to `/cabbagemeet/` is enough.

**Caching:**
- **Measured on four github.io sites (2026-12-05): `Cache-Control: max-age=600`**. GitHub documents no way to set headers.
- Vite's content-hashed asset names mean only `index.html` can be stale, for at most ~10 minutes.
- That makes codec backward compatibility (decoding all old versions) the real concern, plus the "newer version, reload" message.
- A service worker would add staleness and update logic. Avoid it unless offline use becomes a goal (opinion).

**Limits:** published site ≤ 1 GB; soft 100 GB/month bandwidth; deploys time out after 10 minutes; `429` rate limits may apply ([Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)).

---

## 4. Component and motion sources

**Constraint (from the maintainer):** components and motion will **not** come from the site the visual design is captured from. They come from a separate, trusted source that fits the chosen stack. The design system arrives as a **two-layer `tokens.css`** (raw palette + roles such as `--color-bg`, `--color-accent`, `--space-*`, `--radius-*`) and is **dark-mode only**. The best fits are therefore:
1. **headless** libraries (behaviour, ARIA and focus, no styles), styled directly with our tokens; or
2. **styled libraries themed through CSS custom properties**, where one adapter file points their variables at our roles.

**What CabbageMeet needs from a component source** is short:
- buttons, text inputs (title, roster names), and a roster editor;
- a **multi-date month calendar** (up to 14 non-consecutive dates);
- start/end hour pickers;
- a Copy confirmation (toast or `<dialog>`);
- possibly a popover.

The **availability grid and heatmap are custom in every stack**. I found no library offering a press-and-drag availability grid (judgement after the searches behind this doc).

**Native HTML first (every stack, 0 KB, fully token-styled):**
- `<dialog>`: widely available since 2024-09.
- `popover`: newly available 2025-01-27; iOS 18.3+ ([web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)).
- `<details>`, `<select>`, `<button>`.
- `<input type="date">` picks a *single* date ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/date)), so the calendar needs a library or an in-house build.
- CSS anchor positioning is **not Baseline** (no Firefox in web-features 3.49). If popovers need anchoring, Floating UI (`@floating-ui/dom` 1.8, MIT, [repo](https://github.com/floating-ui/floating-ui)) is the usual helper.

### 4.1 Libraries that work in any stack

| Library | Backer, activity (2026-12-05) | Licence | Accessibility (per its own docs) | Headless or styled; fit with our `tokens.css` | Size |
|---|---|---|---|---|---|
| **Zag** 1.49 (`@zag-js/vanilla`, `/svelte`, `/preact`, also React/Solid/Vue) | "A project by Chakra Systems" ([zagjs.com](https://zagjs.com/overview/introduction)); 1.49.0 on 2026-11-22; repo pushed 2026-12-05 ([GitHub](https://github.com/chakra-ui/zag)) | MIT | Handles keyboard interactions, focus management, and ARIA roles and attributes ([intro](https://zagjs.com/overview/introduction)) | **Headless** state machines that emit props/attributes; you write markup and CSS. **Best token fit** | Date picker: `machine.mjs` 37.8 KB + `connect.mjs` 33.4 KB raw, unminified ([jsDelivr listing](https://data.jsdelivr.com/v1/packages/npm/@zag-js/date-picker@1.49.0?structure=flat)), plus `@zag-js/core` etc. Gzip not measured; the heaviest calendar option here |
| **Web Awesome** 3.15 (the successor to Shoelace) | Font Awesome team ([webawesome.com](https://webawesome.com/)); 3.15.0 on 2026-11-17 ([GitHub](https://github.com/shoelace-style/webawesome)). Shoelace is "sunset" and archived ([README](https://github.com/shoelace-style/shoelace)) | MIT core, paid Pro tier ([webawesome.com](https://webawesome.com/)) | "Accessible components built on web standards" (vendor claim) | **Styled.** Themed with `--wa-*` custom properties; dark via `class="wa-dark"`; shadow DOM, so deeper changes go through `::part()`/`:state()` ([customizing](https://webawesome.com/docs/customizing)). Our roles map onto `--wa-*` in an adapter. No calendar on the homepage | 50+ components; npm package 21 MB unpacked (whole library). Per-component size not measured |
| **Material Web** 2.5 | "In maintenance mode pending new maintainers" ([README](https://github.com/material-components/material-web)) | Apache-2.0 | n/a | Material-styled | **Avoid** |

**Calendar options (any stack):**

| Option | Backer, activity | Licence | Multiple dates, max 14 | Accessibility | Styling fit | Size |
|---|---|---|---|---|---|---|
| **Zag date-picker** | Chakra Systems (above) | MIT | `selectionMode: "multiple"`, **`maxSelectedDates`**, `inline: true` for an always-open month ([Zag date picker](https://zagjs.com/components/react/date-picker)) | Keyboard navigation documented; labels via `translations` (same page) | Headless | Heaviest (above) |
| **Cally** 0.10.1 | One maintainer (WickyNilliams); npm 0.10.1 on 2026-11-28; repo pushed 2026-12-05 ([GitHub](https://github.com/WickyNilliams/cally)) | MIT | `<calendar-multi>` for multiple dates ([docs](https://wicky.nillia.ms/cally/)). **No max option found**, so enforce 14 in our change handler | "Keyboard and screen reader" ([README](https://github.com/WickyNilliams/cally)) | Web components styled via CSS parts and custom properties ([docs](https://wicky.nillia.ms/cally/)) | Goal "less than 9KB min/gzip"; **measured** 12.6 KB gzip for the unminified `dist/cally.js` |
| **Vanilla Calendar Pro** 3.4.2 | One maintainer (Yury Uvarov); 2026-11-24 ([GitHub](https://github.com/uvarov-frontend/vanilla-calendar-pro)) | MIT | Multiple-date modes (README example uses `selectionDatesMode: 'multiple-ranged'`) | "Keyboard navigation, screen-reader labels and managed focus come built in" ([README](https://github.com/uvarov-frontend/vanilla-calendar-pro)) | **Styled**, with built-in light and dark themes; "Customize colors with CSS variables" (README) | **Measured** 25.3 KB gzip JS + ~1.3 KB gzip core layout CSS |
| **In-house month grid** | Us | n/a | Exactly our rules | We own it; follow the [APG date picker dialog example](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/) and [APG Grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) | Full token control | 0 deps; a few hundred lines (estimate) |

### 4.2 Per stack

**Stack A: Vanilla TypeScript**

| Need | Options |
|---|---|
| General components | Native elements styled with tokens; Zag's vanilla adapter (`@zag-js/vanilla`) for anything complex; Web Awesome if ready-made styled components are wanted (costs: shadow DOM plus a `--wa-*` mapping) |
| Calendar | Zag date-picker (vanilla), Cally, Vanilla Calendar Pro, or in-house |
| Motion | CSS transitions + `@starting-style`; the View Transitions API for screen changes; AutoAnimate for roster names leaving and the results list reordering; or Motion's `animate()` "mini (3.2kb)" for scripted effects (§4.3) |

> **Flagged (suggestion only):** native elements + **Zag date-picker via `@zag-js/vanilla`**. It has a company backer, a built-in `maxSelectedDates`, and the same machine is reusable if the screens later move to Svelte or Preact. **Cally** is the lighter alternative if its single-maintainer status and missing max option are acceptable. Motion: **CSS + View Transitions**, plus **AutoAnimate** for lists.

**Stack B: Svelte 5**

| Library | Backer, activity | Licence | Accessibility | Headless/styled; token fit | Calendar |
|---|---|---|---|---|---|
| **Bits UI** 2.24 | huntabyte; 2.24.0 released 2026-12-05 ([GitHub](https://github.com/huntabyte/bits-ui)) | MIT | Lists WAI-ARIA compliance, keyboard navigation by default, focus management and screen-reader support ([intro](https://bits-ui.com/docs/introduction)) | **Headless**: most components ship unstyled; style via `class` props and `data-*` attributes ([intro](https://bits-ui.com/docs/introduction)). Best token fit | `type="multiple"`, **`maxDays`**, `isDateDisabled`/`isDateUnavailable`; uses `@internationalized/date` ([Calendar](https://bits-ui.com/docs/components/calendar)) |
| **Ark UI** (Svelte 5.25) | Chakra Systems, built on Zag (deps: `@zag-js/*`, [npm](https://registry.npmjs.org/@ark-ui/svelte/latest)); 2026-11-23 | MIT | WAI-ARIA patterns built in, with keyboard and screen-reader support ([ark-ui.com](https://ark-ui.com/)) | **Headless**: "Unstyled UI components for your Design System" | Same Zag date-picker machine |
| **Melt** (`melt` 0.44) | Last npm publish 2026-01-04. The older `@melt-ui/svelte` stopped at 0.86.6 (2025-03-28) (npm) | MIT | Builders for accessible patterns | Headless | Slower activity: a risk |
| **shadcn-svelte** 1.8 | huntabyte; 2026-11-25 | MIT | Inherits Bits UI | **Styled via CSS variables** (`--background`, `--primary`, `--radius`…) mapped into Tailwind v4 with `@theme inline` ([theming](https://www.shadcn-svelte.com/docs/theming)). Our roles can feed those variables, but it **requires Tailwind** | Bits UI calendar |
| **Skeleton** 5.0 | skeletonlabs; 2026-12-01 | MIT | Built on Zag | "An opinionated design system that augments Tailwind CSS" with 24 curated themes ([intro](https://www.skeleton.dev/docs/get-started/introduction)). It competes with bringing our own design system | Zag-based |

Motion in Stack B:
- Built-ins `svelte/transition`, `svelte/animate` and `svelte/motion` run on the Web Animations API. Reduced motion needs `prefersReducedMotion` from `svelte/motion`, because a CSS media rule doesn't affect them ([Svelte transitions](https://svelte.dev/docs/svelte/transition)).
- AutoAnimate also works as a Svelte action ([AutoAnimate](https://auto-animate.formkit.com/)).

> **Flagged (suggestion only):** **Bits UI** (headless; its Calendar has `type="multiple"` + `maxDays`), styled with our tokens. **Svelte's built-in motion** with `prefersReducedMotion`, and **View Transitions** for screen swaps. Ark UI is the alternative if a company-backed, Zag-based library is preferred.

**Stack C: Preact 11**

| Library | Backer, activity | Licence | Accessibility | Headless/styled; token fit | Calendar | Preact fit |
|---|---|---|---|---|---|---|
| **Zag** (`@zag-js/preact` 1.49) | Chakra Systems; 2026-11-22 | MIT | As above | Headless | `selectionMode: "multiple"` + `maxSelectedDates` | **First-party Preact adapter** (peer `preact >=10`, [npm](https://registry.npmjs.org/@zag-js/preact)) |
| **DayPicker** 10 (`@daypicker/react`) | gpbl; v10.0.0 2026-05-08, 10.0.2 2026-09-30 ([release](https://github.com/gpbl/react-day-picker/releases/tag/v10.0.0)) | MIT | "Follows the ARIA Authoring Practices Guide for date pickers", with a full keyboard table ([docs source](https://github.com/gpbl/react-day-picker/blob/main/apps/website/docs/guides/accessibility.mdx)); claims "WCAG 2.1 AA" ([daypicker.dev](https://daypicker.dev/)) | **Styled but tokenizable**: default CSS driven by `--rdp-accent-color`, `--rdp-day-width` and others under `.rdp-root` ([styling source](https://github.com/gpbl/react-day-picker/blob/main/apps/website/docs/docs/styling.mdx)) | `mode="multiple"` with **`max`** ([multiple mode](https://github.com/gpbl/react-day-picker/blob/main/apps/website/docs/selections/multiple-mode.mdx)) | React library: via `preact/compat` (unverified by DayPicker) |
| **Radix Primitives** | radix-ui org; very active (`radix-ui` 1.8.2, 2026-12-04) | MIT | Follows WAI-ARIA design patterns where possible; handles focus and keyboard ([intro](https://www.radix-ui.com/primitives/docs/overview/introduction)) | Headless: "ship without styles" | None listed | via compat (unverified) |
| **React Aria Components** 1.23 | Adobe; 2026-12-02 ([GitHub](https://github.com/adobe/react-spectrum)) | Apache-2.0 | Calendar renders as a table grid; ARIA labelling props ([Calendar](https://react-aria.adobe.com/Calendar)) | Unstyled; style via `react-aria-*` classes and `data-*` states | `selectionMode` documented as "Whether single or multiple selection is enabled", but no multi example (same page) | via compat (unverified) |
| **Base UI** 1.9 (`@base-ui/react`) | MUI org; 2026-10-09 ([GitHub](https://github.com/mui/base-ui)) | MIT | (accessibility page not checked) | "Since Base UI is unstyled, you can use CSS-in-JS, plain CSS…" ([quick start](https://base-ui.com/react/overview/quick-start)) | **None** in the component list | via compat (unverified) |

`preact/compat` lets React libraries "work seamlessly", but some types may need `skipLibCheck` ([Switching to Preact](https://preactjs.com/guide/v10/switching-to-preact)). None of the React libraries above state Preact support.

Motion in Stack C:
- CSS and View Transitions.
- AutoAnimate ships a Preact adapter (`/preact` entry in the package, [jsDelivr listing](https://data.jsdelivr.com/v1/packages/npm/@formkit/auto-animate@0.11.0?structure=flat)).
- Motion for React (`motion/react`) declares `react ^18 || ^19` peers ([npm](https://registry.npmjs.org/motion/latest)). Its behaviour under compat is unverified.

> **Flagged (suggestion only):** **Zag via `@zag-js/preact`** for the calendar and any complex widgets (first-party Preact support, headless, `maxSelectedDates`). **DayPicker** is the fallback if a ready calendar with token-mappable `--rdp-*` variables is wanted *and* a compat spike passes. Motion: **CSS + View Transitions + AutoAnimate**.

### 4.3 Motion approaches

| Approach | Browser support / status | `prefers-reduced-motion` | Size | Notes |
|---|---|---|---|---|
| **CSS transitions and animations** | Long-standing. `@starting-style` (enter animations) and `transition-behavior: allow-discrete` newly available since 2024-08-06 ([web-features](https://cdn.jsdelivr.net/npm/web-features/data.json)) | `@media (prefers-reduced-motion: reduce)`, widely available since 2022-07 (web-features) | 0 | Durations and easings can be tokens (`--motion-*`) so they re-skin too |
| **Web Animations API** | Widely available since 2023-03 (web-features) | Check `matchMedia('(prefers-reduced-motion: reduce)')` | 0 | What Svelte transitions use under the hood ([Svelte](https://svelte.dev/docs/svelte/transition)) |
| **View Transitions API** | **Same-document: Baseline newly available 2025-10-14** (Chrome/Edge 111, Firefox 144, Safari 18). **Cross-document: not Baseline** (Chrome 126, Safari 18.2, no Firefox) ([web-features](https://cdn.jsdelivr.net/npm/web-features/data.json); [MDN](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API)) | Put `::view-transition-*` animations under the media query (standard CSS; inference) | 0 | A single-page app only needs same-document `document.startViewTransition()`; feature-detect and fall back to an instant swap |
| **Svelte built-ins** (Stack B) | Built into Svelte | `prefersReducedMotion` from `svelte/motion`; CSS media rules don't apply ([Svelte](https://svelte.dev/docs/svelte/transition)) | In the Svelte runtime | Best authoring for enter, leave and reorder (`animate:flip`) |
| **AutoAnimate** 0.11 | FormKit; 0.11.0 on 2026-11-23 ([GitHub](https://github.com/formkit/auto-animate)); MIT | "Respects a user's `prefers-reduced-motion` setting" by default ([site](https://auto-animate.formkit.com/)) | **Measured** 4.3 KB gzip (`index.min.js`) | Adapters for React, Vue, Preact, Solid, Svelte (action), Angular, native JS (site) |
| **Motion** 15.0 (formerly Framer Motion) | motiondivision; 15.0.1 on 2026-12-04; MIT ([GitHub](https://github.com/motiondivision/motion)) | React: `MotionConfig reducedMotion="user"` disables transform/layout animations and keeps opacity and colour ([docs](https://motion.dev/docs/react-accessibility)). Vanilla `animate()`: not documented on its page, so check `matchMedia` yourself | `animate()` "mini (3.2kb) and hybrid (22kb)" ([docs](https://motion.dev/docs/animate)) | First-class packages for JavaScript, React and Vue ([README](https://github.com/motiondivision/motion)) |
| **GSAP** 3.15 | Webflow-owned; free for commercial use under a **Standard "no charge" licence**. Not an OSI licence: it bars use in competing visual animation builders, and Webflow can update or terminate it ([licence](https://gsap.com/standard-license)) | `gsap.matchMedia()` with a reduce-motion condition, auto-reverting on change ([docs](https://gsap.com/docs/v3/GSAP/gsap.matchMedia())) | Not measured | More than CabbageMeet needs (opinion) |

> **Flagged across stacks (suggestion only):** use **CSS transitions + same-document View Transitions** as the baseline, with motion values as tokens and one global `prefers-reduced-motion` block. For list enter, leave and reorder, add **Svelte built-ins** (Stack B) or **AutoAnimate** (Stacks A and C). Skip GSAP because of the licence terms and size.

**Dark-mode-only note:** headless options (Zag, Ark, Bits UI, Radix, React Aria, Base UI) carry no light theme to override. Styled options need their dark variant mapped to our roles: Web Awesome `wa-dark`, DayPicker's default stylesheet, Vanilla Calendar Pro's light/dark themes, shadcn-svelte's `.dark` variables.

---

## 5. Event-link size estimates

**Method (first-hand, reproducible).** A Node 24 script, run 2026-12-05, builds synthetic events with a seeded PRNG. "Realistic" responses mark 0–2 contiguous blocks of 2–13 slots per date. "Adversarial" uses random bits (incompressible). `deflate-raw` uses Node's built-in `CompressionStream`, the same API as browsers, though browsers' compression level may differ slightly. Totals include the 42-character prefix `https://mattankama.github.io/cabbagemeet/#`.

| Scenario | JSON chars | Binary bytes (bitmaps) | A: JSON + `encodeURIComponent` | B: JSON + lz-string | E: JSON + deflate-raw + b64url | **C: binary + b64url** | **D: binary + deflate-raw + b64url** |
|---|---|---|---|---|---|---|---|
| T1 Typical, mid-handoff: 6 on roster, 3 responses, 5 dates, 09–17 | 448 | 101 (30) | 667 | not measured | 277 | **177** | 181 |
| T2 Typical, complete: 6 responses, 5 dates, 09–17 | 682 | 131 (60) | 913 | not measured | 320 | **217** | 224 |
| M Medium, complete: 10 responses, 7 dates, 08–22 | 2,242 | 353 (245) | 2,537 | not measured | 496 | 513 | **386** |
| L Large, complete: 20 responses, 14 dates, 08–22 | 8,301 | 1,134 (980) | 8,754 | not measured | 1,105 | 1,554 | **849** |
| W1 Worst realistic: 20 × 14 × 48 slots, 24-char names, 60-char title | 14,363 | 2,295 (1,680) | 14,811 | not measured | 1,217 | 3,102 | **964** |
| W2 Worst adversarial bits, repetitive names | 14,363 | 2,295 | 14,811 | not measured | 3,397 | 3,102 | **2,537** |
| W3 Worst adversarial bits + random Latin names and title | — | 2,295 | — | — | — | **3,102** | 3,109 |
| W4 As W3 but CJK names and title (3 UTF-8 bytes/char) | — | 3,375 | — | — | — | 4,542 | **4,064** |

Reading it:
- **Keep whichever of C and D is smaller** (one flag bit). Then typical event links are about 180–220 characters, and the realistic worst case is about 1,000.
- The **hard ceiling for 24-character Latin names is about 3.1k characters**. That exceeds Discord's 2,000-character limit and is near the 4,096 of WhatsApp's and Telegram's APIs. Non-Latin names push it past 4k, so the **name cap should be in bytes, or tighter**.
- The bitmaps alone are 1,680 bytes = 2,240 base64url characters, so no encoding fits *adversarial* worst cases under 2,000 without compression succeeding.
- **lz-string was not measured.** Running the downloaded library in this research session was blocked by tooling permissions. Measure it in a spike if it's still a candidate.

---

## 6. Open questions for the architecture interview

1. **Repo and plan:** make the repo public (Pages and Actions on Free), or pay for GitHub Pro to keep it private? The site is public either way.
2. **Framework:** Stack A (vanilla TS), B (Svelte) or C (Preact)? Would you prototype the event page in vanilla first and switch only if it feels verbose?
3. **TypeScript or JSDoc-typed JS?** If TypeScript, is running TS 6 beside TS 7 acceptable (needed for Svelte checking and typescript-eslint), or should the stack avoid tools that need it?
4. **Name and title limits:** maximum name length, in characters or bytes? Are emoji and non-Latin names allowed? Maximum title length?
5. **Link budget:** must the worst case fit in a Discord message (2,000)? Which chat apps matter most to your participants, and will you run a manual paste test (iMessage, SMS, WhatsApp, Slack, Discord, Messenger, Gmail, Outlook)?
6. **Compression:** accept an async codec (`CompressionStream`), add `fflate` for a sync one, or skip compression and accept roughly 3.1k-character worst cases?
7. **Time zone in the event link:** IANA name (DST-correct, up to ~30 bytes) or a fixed UTC offset (1 byte, wrong across DST changes)?
8. **Phone interaction model:** immediate drag with the grid owning touch, paged dates, explicit Select/Scroll mode, or long-press? Will you test a prototype on a real iPhone and Android phone before deciding?
9. **Phone layout:** all 14 dates as columns, or a few dates per page? Minimum slot size (WCAG 24 px)?
10. **Address bar during entry:** update the event link live with `replaceState`, or only produce it on the handoff screen?
11. **Interrupted drag (`pointercancel`):** keep the slots painted so far, or revert the stroke?
12. **Styling:** plain CSS tokens, or Tailwind v4 (does the imported design system arrive as Tailwind)? Dark-only is confirmed; ever a light mode?
13. **Haptics:** is an Android-only enhancement acceptable, given iOS has no API?
14. **Lint and format:** Biome (single tool) or ESLint + Prettier?
15. **Testing depth:** is CDP-based touch-drag e2e (Chromium only) plus a manual device checklist enough? Want screenshot tests for re-skins?
16. **Broken-link screen:** what should it tell participants to do (for example, ask the sender to resend)?
17. **Component source:** headless (we style everything with our tokens) or styled-and-themeable (map our roles onto its variables)? Is a single-maintainer library (Cally, Vanilla Calendar Pro) acceptable, or only company/organization-backed ones (Zag/Ark, Adobe, MUI)?
18. **Calendar:** take a library (Zag / Bits UI / Cally / DayPicker), or build the month grid in-house following the APG date-picker example?
19. **Motion:** is CSS + View Transitions enough, or is a small dependency (AutoAnimate ~4 KB gzip, Motion mini 3.2 KB) worth it for list enter, leave and reorder?

---

## 7. Sources

**Repo:** [GLOSSARY.md](../../GLOSSARY.md) · [ADR-0001](../adr/0001-event-state-lives-in-the-event-link.md)

**GitHub:** [What is GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages) · [Publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Creating a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) · [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Pages visibility](https://docs.github.com/en/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site) · [Custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Custom 404](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site) · [Pages HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https) · [GitHub plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans) · [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) · [actions/upload-pages-artifact](https://github.com/actions/upload-pages-artifact) · [releases](https://github.com/actions/upload-pages-artifact/releases) · [actions/deploy-pages](https://github.com/actions/deploy-pages) · [actions/configure-pages](https://github.com/actions/configure-pages)

**Specs and standards:** [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110) · [RFC 3986](https://www.rfc-editor.org/rfc/rfc3986) · [RFC 4648](https://www.rfc-editor.org/rfc/rfc4648) · [RFC 1950](https://www.rfc-editor.org/rfc/rfc1950) · [RFC 5322](https://www.rfc-editor.org/rfc/rfc5322) · [WHATWG URL](https://url.spec.whatwg.org/) · [WHATWG HTML: browsing the web](https://html.spec.whatwg.org/multipage/browsing-the-web.html) · [WHATWG Fetch](https://fetch.spec.whatwg.org/) · [WHATWG DOM](https://dom.spec.whatwg.org/) · [WHATWG Compression](https://compression.spec.whatwg.org/) · [W3C Pointer Events 4 (WD)](https://www.w3.org/TR/pointerevents/) · [Touch Events CG](https://w3c.github.io/touch-events/) · [APG Grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) · [APG Date Picker Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/) · [WCAG 2.2 SC 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) · [WCAG 2.2 SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [DTCG Format 2025.10](https://www.designtokens.org/TR/2025.10/format/) · [DTCG draft](https://www.designtokens.org/tr/drafts/format/)

**Browser data and MDN:** [web-features 3.49.0 data](https://cdn.jsdelivr.net/npm/web-features/data.json) · [MDN browser-compat-data 8.1.12](https://cdn.jsdelivr.net/npm/@mdn/browser-compat-data/data.json) · MDN: [touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action), [setPointerCapture](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture), [View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API), [URI fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment), [History.replaceState](https://developer.mozilla.org/en-US/docs/Web/API/History/replaceState), [Navigator.share](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share), [Vibration API](https://developer.mozilla.org/en-US/docs/Web/API/Vibration_API), [Uint8Array.toBase64](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Uint8Array/toBase64), [light-dark()](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/light-dark), [@layer](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@layer), [@container](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@container), [Container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries), [color-mix()](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/color-mix), [importmap](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap), [input type=date](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/date) · [Chromium URL display guidelines](https://chromium.googlesource.com/chromium/src/+/main/docs/security/url_display_guidelines/url_display_guidelines.md) · [Firefox StaticPrefList.yaml](https://raw.githubusercontent.com/mozilla-firefox/firefox/main/modules/libpref/init/StaticPrefList.yaml) · WebKit: [More responsive tapping](https://webkit.org/blog/5610/more-responsive-tapping-on-ios/), [Safari 13](https://webkit.org/blog/9674/new-webkit-features-in-safari-13/), [Safari 18.0](https://webkit.org/blog/15865/webkit-features-in-safari-18-0/)

**Language and tooling:** [TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) · [TypeScript 7.1 RC](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/) · [TS blog index](https://devblogs.microsoft.com/typescript/) · [JSDoc reference](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html) · [Vite features](https://vite.dev/guide/features) · [Vite build](https://vite.dev/guide/build) · [Vite static deploy](https://vite.dev/guide/static-deploy) · [Vite server options](https://vite.dev/config/server-options) · [Biome language support](https://biomejs.dev/introduction/language-support/) · [ESLint v10.0.0](https://eslint.org/blog/2026/02/eslint-v10.0.0-released/) · [ESLint v10 migration](https://eslint.org/docs/latest/use/migrate-to-10.0.0) · [ESLint blog](https://eslint.org/blog/) · [Prettier](https://prettier.io/docs/) · [Oxlint](https://oxc.rs/docs/guide/usage/linter.html) · npm registry (versions and peer ranges), e.g. [svelte-check](https://registry.npmjs.org/svelte-check/latest)

**Frameworks:** Svelte: [getting started](https://svelte.dev/docs/svelte/getting-started), [runes](https://svelte.dev/docs/svelte/what-are-runes), [transition](https://svelte.dev/docs/svelte/transition), [TypeScript](https://svelte.dev/docs/svelte/typescript), [blog](https://svelte.dev/blog), [SvelteKit 3](https://svelte.dev/blog/sveltekit-3-is-here), [adapter-static](https://svelte.dev/docs/kit/adapter-static), [Kit config](https://svelte.dev/docs/kit/configuration) · Preact: [home](https://preactjs.com/), [Preact 11 blog](https://preactjs.com/blog/preact-11), [11.0.0 release](https://github.com/preactjs/preact/releases/tag/11.0.0), [signals](https://preactjs.com/guide/v11/signals), [no-build](https://preactjs.com/guide/v11/no-build-workflows), [switching](https://preactjs.com/guide/v10/switching-to-preact) · Solid: [docs](https://docs.solidjs.com/), [2.0.0 release](https://github.com/solidjs/solid/releases/tag/solid-js%402.0.0) · React: [blog](https://react.dev/blog), [19.3](https://react.dev/blog/2026/09/09/react-19-3), [Compiler](https://react.dev/learn/react-compiler/introduction) · Vue: [rendering](https://vuejs.org/guide/extras/rendering-mechanism), [Transition](https://vuejs.org/guide/built-ins/transition.html), [3.6.0-beta.1](https://github.com/vuejs/core/releases/tag/v3.6.0-beta.1) · Lit: [home](https://lit.dev/), [styles](https://lit.dev/docs/components/styles/), [shadow DOM](https://lit.dev/docs/components/shadow-dom/) · Astro: [islands](https://docs.astro.build/en/concepts/islands/), [why Astro](https://docs.astro.build/en/concepts/why-astro/), [GitHub deploy](https://docs.astro.build/en/guides/deploy/github/), [view transitions](https://docs.astro.build/en/guides/view-transitions/)

**Styling:** Tailwind: [theme](https://tailwindcss.com/docs/theme), [compatibility](https://tailwindcss.com/docs/compatibility), [dark mode](https://tailwindcss.com/docs/dark-mode), [responsive](https://tailwindcss.com/docs/responsive-design), [directives](https://tailwindcss.com/docs/functions-and-directives) · [vanilla-extract theming](https://vanilla-extract.style/documentation/theming/) · [Style Dictionary DTCG](https://styledictionary.com/info/dtcg/)

**Components, calendars, motion:** Zag: [intro](https://zagjs.com/overview/introduction), [date picker](https://zagjs.com/components/react/date-picker), [GitHub](https://github.com/chakra-ui/zag), [@zag-js/preact](https://registry.npmjs.org/@zag-js/preact), [@zag-js/date-picker files](https://data.jsdelivr.com/v1/packages/npm/@zag-js/date-picker@1.49.0?structure=flat) · [Ark UI](https://ark-ui.com/), [@ark-ui/svelte](https://registry.npmjs.org/@ark-ui/svelte/latest) · Web Awesome: [home](https://webawesome.com/), [customizing](https://webawesome.com/docs/customizing), [GitHub](https://github.com/shoelace-style/webawesome) · [Shoelace README](https://github.com/shoelace-style/shoelace) · [Material Web README](https://github.com/material-components/material-web) · Bits UI: [intro](https://bits-ui.com/docs/introduction), [Calendar](https://bits-ui.com/docs/components/calendar), [GitHub](https://github.com/huntabyte/bits-ui) · [shadcn-svelte theming](https://www.shadcn-svelte.com/docs/theming) · [Skeleton intro](https://www.skeleton.dev/docs/get-started/introduction) · [Radix Primitives intro](https://www.radix-ui.com/primitives/docs/overview/introduction) · [React Aria Calendar](https://react-aria.adobe.com/Calendar), [react-spectrum GitHub](https://github.com/adobe/react-spectrum) · [Base UI quick start](https://base-ui.com/react/overview/quick-start), [GitHub](https://github.com/mui/base-ui) · DayPicker: [site](https://daypicker.dev/), [v10.0.0 release](https://github.com/gpbl/react-day-picker/releases/tag/v10.0.0), [multiple mode](https://github.com/gpbl/react-day-picker/blob/main/apps/website/docs/selections/multiple-mode.mdx), [styling](https://github.com/gpbl/react-day-picker/blob/main/apps/website/docs/docs/styling.mdx), [accessibility](https://github.com/gpbl/react-day-picker/blob/main/apps/website/docs/guides/accessibility.mdx) · Cally: [docs](https://wicky.nillia.ms/cally/), [GitHub](https://github.com/WickyNilliams/cally) · [Vanilla Calendar Pro](https://github.com/uvarov-frontend/vanilla-calendar-pro) · [Floating UI](https://github.com/floating-ui/floating-ui) · AutoAnimate: [site](https://auto-animate.formkit.com/), [GitHub](https://github.com/formkit/auto-animate), [files](https://data.jsdelivr.com/v1/packages/npm/@formkit/auto-animate@0.11.0?structure=flat) · Motion: [animate()](https://motion.dev/docs/animate), [React accessibility](https://motion.dev/docs/react-accessibility), [GitHub](https://github.com/motiondivision/motion), [npm](https://registry.npmjs.org/motion/latest) · GSAP: [Standard licence](https://gsap.com/standard-license), [matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia())

**Encoding libraries:** [lz-string](https://github.com/pieroxy/lz-string) · [fflate](https://github.com/101arrowz/fflate)

**Chat and email limits:** [Discord message API](https://docs.discord.com/developers/resources/message) · [Slack chat.postMessage](https://docs.slack.dev/reference/methods/chat.postMessage) · [WhatsApp Cloud API text messages](https://developers.facebook.com/docs/whatsapp/cloud-api/messages/text-messages) · [Telegram Bot API](https://core.telegram.org/bots/api#sendmessage) · *Secondary:* [Discord support: Sending Messages](https://support.discord.com/hc/en-us/articles/360034632292-Sending-Messages) (not fetched, HTTP 403) · [Microsoft Q&A: Outlook truncating long URLs](https://learn.microsoft.com/en-us/answers/questions/1063670/outlook-for-microsoft-365-truncating-long-urls)

**Testing:** [Vitest Browser Mode](https://vitest.dev/guide/browser/) · [Vitest interactivity](https://vitest.dev/api/browser/interactivity) · [Vitest 5](https://vitest.dev/blog/vitest-5) · [Vitest blog](https://vitest.dev/blog/) · Playwright: [emulation](https://playwright.dev/docs/emulation), [touch events](https://playwright.dev/docs/touch-events), [Touchscreen](https://playwright.dev/docs/api/class-touchscreen), [BrowserContext](https://playwright.dev/docs/api/class-browsercontext), [CDPSession](https://playwright.dev/docs/api/class-cdpsession), [snapshots](https://playwright.dev/docs/test-snapshots), [component testing](https://playwright.dev/docs/test-components) · [CDP protocol JSON](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/json/browser_protocol.json)

**First-hand measurements (2026-12-05):** response headers and query-length probes against `octocat.github.io`, `pages.github.com` and `primer.github.io/octicons/`; framework, calendar and motion bundle gzip sizes from jsDelivr; event-link lengths from a local Node 24 script (§5).
