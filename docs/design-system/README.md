# CabbageMeet design system

Captured 2026-12-05. The tokens live in [`src/styles/tokens.css`](../../src/styles/tokens.css), the only copy ([ADR-0003](../adr/0003-framework-free-core-modules.md)). They are **dark-only**, because CabbageMeet is dark-mode only. Light values are listed below for reference and aren't used.

Only style values were captured: no page content, logos, icons, images, behaviour or motion.

On top of the captured values, a few were **decided for CabbageMeet** in the architecture interview on 2026-12-05: contrast fixes, the heatmap ramp, slot states, motion and a few small gaps. The grid's maximum column width followed on 2026-12-06, and the month calendar's date width on 2026-12-07. They're listed in [CabbageMeet additions](#cabbagemeet-additions), and the ones that are tokens are marked `[CM]` in `tokens.css`. Everything else is exactly as captured. How tokens are used (two layers, components read role tokens only) is in [ADR-0005](../adr/0005-plain-css-with-two-token-layers.md).

## Sources and pages visited

| Role | Site | Pages visited |
|---|---|---|
| **Primary** (wins where the two differ) | Source A | 5 pages, picked for the most varied styling |
| Secondary (confirms values and fills gaps) | Source B | 4 pages, picked the same way |

How the values were read: each site has one bundled stylesheet (Source A has 382 rules, Source B 236), read through `document.styleSheets`. Values were then checked with `getComputedStyle` on the rendered pages. Both browsers matched `prefers-color-scheme: dark`, and Source A also had its own appearance setting on Dark (`data-theme="dark"` on `<html>`), so the computed values are the dark values. Light values come from the stylesheets' `:root` rules.

Source column key: **A** = Source A, **B** = Source B, **both** = same value on both sites, **CM** = decided for CabbageMeet. The two sites are deliberately not named, because this repo will be public.

---

## Colour

### Raw palette (dark)

| Token | Value | Role / usage | Source |
|---|---|---|---|
| `--gray-950` | `#161618` | Page background (also the dark `theme-color` meta) | A |
| `--gray-925` | `#1c1c1e` | Sidebar, notices, inset detail rows | A |
| `--gray-900` | `#252527` | Cards, grouped lists, tiles | A |
| `--gray-875` | `#2e2e31` | Quiet dividers between rows inside a card | A |
| `--gray-850` | `#323236` | Control fill: text fields, quiet buttons, ring/bar tracks, hover/pressed, active nav item | A |
| `--gray-800` | `#3a3a3c` | Hairline borders, outlines, switch "off" track | A |
| `--gray-650` | `#636366` | Segmented-control thumb | A |
| `--gray-600` | `#6e6e73` | Tertiary text, chevrons, weekday labels, chart axis text | A |
| `--gray-500` | `#7c7c81` | **[CM]** Subtle: icons, chevrons, hour lines, control edges (≥ 3:1 on every surface) | CM |
| `--gray-400` | `#9a9aa1` | Secondary text. **[CM]** nudged from the captured `#98989f` so it passes 4.5:1 on fill | A, nudged |
| `--gray-50` | `#f5f5f7` | Primary text; "selected" fill (inverted chip / day) | A |
| `--white` | `#ffffff` | Switch knob | both |
| `--black` | `#000000` | Base for shadows/scrim | both |
| `--gray-905-a82` | `#242426d1` | Opaque glass: sheets, menus, popovers, tooltips | A |
| `--gray-880-a42` | `#2c2c2e6b` | Translucent glass: floating round buttons, bottom tab bar | A |
| `--gray-700-a65` | `#545458a6` | Segmented-control divider | A |
| `--gray-550-a24` | `#7676803d` | Segmented-control track | A |
| `--white-a12` | `#ffffff1f` | Glass edge highlight (inset) | A |
| `--black-a58` | `#00000094` | Modal scrim | A |
| `--black-a55` | `#0000008c` | Large float shadow | B |
| `--black-a40`, `-a30`, `-a16`, `-a15`, `-a12`, `-a04` | `#00000066`, `#0000004d`, `#00000029`, `#00000026`, `#0000001f`, `#0000000a` | Shadow components | A |
| `--sage-250` | `#9bc1a8` | **[CM]** Accent hover | CM |
| `--sage-300` | `#8fb49c` | Accent ("forest" accent, dark) | A |
| `--sage-700`, `-800`, `-850`, `-900` | `#5d7164`, `#4e5d53`, `#404a43`, `#313733` | **[CM]** Heatmap levels 4 to 1 | CM |
| `--sage-950` | `#1e2a22` | Accent tint background | A |
| `--green-300` | `#79c294` | Status: positive | A |
| `--amber-300` | `#d3b268` | Status: caution | A |
| `--red-300` | `#e0837c` | Status: critical / destructive | A |
| `--red-950` | `#2e1c1a` | Danger tint background (Source A has no critical tint) | B |
| `--rose-300` | `#c99aa2` | Alternate accent ("burgundy", a user setting), dark | A |
| `--rose-950` | `#2c1f22` | Alternate accent tint, dark | A |

Naming notes: the greys are named by lightness, with in-between steps (925, 875) because the source uses many close Apple-style greys. Alpha tokens are named after the base colour, for example `--gray-880-a42` means base `#2c2c2e` at 42% alpha. "Sage" is the desaturated grey-green accent and "green" is the more saturated status green. The two are about the same lightness but differ in saturation.

### Role tokens (dark)

| Token | Value | Role / usage | Source |
|---|---|---|---|
| `--color-bg` | `var(--gray-950)` | Page background | A |
| `--color-surface` | `var(--gray-925)` | Sidebar, notice banners, expanded detail rows | A |
| `--color-surface-raised` | `var(--gray-900)` | Cards, grouped lists, stat tiles | A |
| `--color-fill` | `var(--gray-850)` | Fill inside surfaces: inputs, quiet buttons, tracks | A |
| `--color-surface-glass` | `var(--gray-880-a42)` | Floating controls, used with `--backdrop-glass` | A |
| `--color-surface-glass-strong` | `var(--gray-905-a82)` | Sheets, dropdown menus, popovers, chart tooltip | A |
| `--color-glass-edge` | `var(--white-a12)` | Inner highlight edge on glass | A |
| `--color-scrim` | `var(--black-a58)` | Behind sheets/alerts | A |
| `--color-text` | `var(--gray-50)` | Primary text | A |
| `--color-text-muted` | `var(--gray-400)` | Secondary text, meta, footnotes, table headers | A |
| `--color-subtle` | `var(--gray-500)` | **[CM]** Replaces the captured `--color-text-subtle` (`var(--gray-600)`, used for tertiary text). Now icons, chevrons and hour lines only, **never text**; tertiary text uses `--color-text-muted` | CM |
| `--color-text-inverse` | `var(--gray-950)` | Text on `--color-selected` (and on accent fills) | A |
| `--color-accent` | `var(--sage-300)` | Links, primary buttons, active tab, rings, chart lines, switch on | A |
| `--color-accent-contrast` | `var(--gray-950)` | Text/icons on accent fills (Source A uses the page colour; Source B uses `#0f1411`) | A |
| `--color-accent-tint` | `var(--sage-950)` | Accent-tinted pills, "edited" inputs, info-style chips | A |
| `--color-border` | `var(--gray-800)` | Hairline borders, outlines, header/footer rules | A |
| `--color-border-subtle` | `var(--gray-875)` | Row dividers inside cards (inset 16px from the left) | A |
| `--color-focus` | `var(--sage-300)` | Focus ring | both |
| `--color-success` | `var(--green-300)` | Positive change | A |
| `--color-warning` | `var(--amber-300)` | Caution | A |
| `--color-danger` | `var(--red-300)` | Critical, destructive actions | A |
| `--color-warning-tint` | `color-mix(in srgb, var(--amber-300) 12%, var(--gray-925))` ≈ `#322e27` | Caution notice background | A |
| `--color-danger-tint` | `var(--red-950)` | Danger chip/notice background | B |
| `--color-status-good` | `var(--green-300)` | "Up" / improving | A |
| `--color-status-warn` | `var(--amber-300)` | Late / tardy / simulated | A |
| `--color-status-poor` | `var(--red-300)` | Missing / absent / "down" | A |
| `--color-status-neutral` | `var(--gray-600)` | "Flat" / no change | A |
| `--color-hover` | `var(--gray-850)` | Hover background (Source A uses the fill colour) | A |
| `--color-pressed` | `var(--gray-850)` | Pressed background | A |
| `--color-row-hover` | `color-mix(in srgb, var(--gray-850) 55%, transparent)` | Dense table row hover | A |
| `--color-selected` | `var(--gray-50)` | Selected filter chip / selected calendar day (inverted) | A |
| `--color-selected-accent` | `var(--sage-300)` | Active item in a dropdown menu | A |
| `--color-progress-track` | `var(--gray-850)` | Progress ring / bar track | A |
| `--color-progress-fill` | `var(--sage-300)` | Progress ring / bar fill | A |
| `--color-switch-off` / `-on` / `-knob` | `var(--gray-800)` / `var(--sage-300)` / `var(--white)` | Toggle switch | A |
| `--color-segmented-track` / `-thumb` / `-divider` | `var(--gray-550-a24)` / `var(--gray-650)` / `var(--gray-700-a65)` | Segmented control | A |

How the status colours are used on the primary site (described generically):

- Status chips are outlined pills. The text is in the status colour, with the border at 50% of that colour (`color-mix(... 50%, transparent)`). Missing is danger, late is warning, and "local/edited" is accent text on the accent tint.
- Change indicators: "up" is success, "down" is danger, "flat" is subtle.
- Calendar markers are 7px: absence is a filled danger dot, tardy is a 1.5px warning ring, and other is a 10×3px muted bar.
- Notices sit on `--color-surface`. A caution notice uses `--color-warning-tint` with a warning-coloured icon.
- Progress rings all used the accent in the data observed. See Gaps.

---

## Typography

| Token | Value | Role / usage | Source |
|---|---|---|---|
| `--font-sans` | `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", system-ui, "Segoe UI Variable Text", "Segoe UI", Inter, Roboto, "Helvetica Neue", Arial, sans-serif` | Body, UI | A (B is the same minus `"SF Pro"` and `Inter`) |
| `--font-display` | Same stack with `"SF Pro Display"` / `"Segoe UI Variable Display"` | Page titles, section headings, big numbers | A (B similar) |
| `--font-rounded` | `ui-rounded, "SF Pro Rounded", var(--font-sans)` | Defined by Source A; no rendered use was confirmed | A |
| `--text-2xs` | 11px | Uppercase pills, weekday headers | both |
| `--text-xs` | 12px | Meta, captions, table headers, footnotes, uppercase group headers | both |
| `--text-sm` | 13px | Segmented controls, field labels, filter chips, badges (Source B's `--text-meta`) | both |
| `--text-md` | 14px | Table cells, menu items, small buttons | both |
| `--text-base` | 15px | Body | both |
| `--text-lg` | 17px | Item titles, text inputs, sheet/alert titles (Source B's `--text-task`) | both |
| `--text-xl` | 20px | Section headings (Source B's `--text-section`) | both |
| `--text-2xl` | 24px | Dialog / feature titles | A |
| `--text-3xl` | 34px | Large page title (`--text-3xl-compact` 30px below 900px) | A |
| `--text-numeric-display` | `clamp(20px, 15cqi, 40px)` | Big stat numbers in tiles (weight 300) | A |
| `--leading-none` … `--leading-relaxed` | 1, 1.2, 1.25, 1.3, 1.35, 1.4, 1.45 | Numbers, large title, section, item/caps, meta, body, footnote | A (B body 1.4) |
| `--weight-light` … `--weight-bold` | 300, 400, 500, 600, 700 | Numeric display, body, labels, titles, large title | A |
| `--tracking-title` | -0.026em | 17px item titles | A |
| `--tracking-numeric` | -0.02em | Big numbers | A |
| `--tracking-body` | -0.016em | Body | A |
| `--tracking-none` | 0 | 12px meta | A |
| `--tracking-display` | 0.012em | Large title | A |
| `--tracking-section` | 0.019em | Section headings | A |
| `--tracking-caps` / `-wide` | 0.04em / 0.05em | Uppercase group headers / pills and eyebrows | A |
| `--numeric` | `tabular-nums` | Scores, times, dates, calendar days, chart axes | both |

Roles as used on the primary site:

| Role | Spec |
|---|---|
| Display (landing hero only) | 700, `clamp(38px, 6vw, 56px)` / 1.05, display stack, -0.025em |
| Large page title | 700 34px / 1.2, display, +0.012em (30px below 900px) |
| Hero title | 600 33px / 1.12, display, +0.01em |
| Dialog title | 600 24px / 1.1, display, -0.01em; feature heading 700 22px / 1.15 |
| Section heading | 600 20px / 1.25, display, +0.019em |
| Empty-state heading | 600 19px, display |
| Item title | 600 17px / 1.3, text, -0.026em |
| Sheet / alert title | 600 17px, text |
| Body | 400 15px / 1.4, text, -0.016em |
| Button | 600 16px (small: 14px); segmented 500 13px / 1.2 (selected 600) |
| Field label | 500 13px, muted |
| Meta / caption | 400 12px / 1.35, muted, 0 tracking (emphasised: 500) |
| Uppercase group header | 600 12px / 1.3, +0.04em, uppercase, muted |
| Pill / eyebrow | 600 11–12px, +0.05em, uppercase, accent |
| Table header / cell | 600 12px muted / 400 14px; total row 600 16px; grand total 500 20px display |
| Tab-bar label | 600 10.5px |
| Big numbers | 300 weight, display stack, -0.02em, tabular (tiles `clamp(20px,15cqi,40px)/1`; ring centre 24px) |
| Chart axis | 10–10.5px, subtle, tabular |

Half-pixel sizes also appear in one-off places: 10.5, 11.5 (chips), 12.5, 13.5 (notices, sub-rows) and 15.5px. The secondary site also uses variable-font weights 550 (buttons, chips, links) and 650 (titles), which Source A doesn't.

---

## Spacing, shape, depth

| Token | Value | Role / usage | Source |
|---|---|---|---|
| `--space-0-5` … `--space-12` | 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48px | 4px unit with 2px half-steps. Source A has no declared scale, but its values fall on 2px steps, most often 6/8/10/12/14/16. Source B declares `--space-unit: 8px` and `--space-micro: 4px` | A values, B unit |
| `--gutter` | 16px | Page side padding at ≥900px (Source B `--panel-padding` is also 16px) | both |
| `--gutter-compact` | 20px | Page side padding below 900px | A |
| `--radius-xs` | 8px | Small inputs, menu items, toolbar buttons | A |
| `--radius-sm` | 10px | Sidebar nav items, calendar day cells | A |
| `--radius-md` | 12px | Text fields (`--r-control`) | A |
| `--radius-lg` | 16px | Cards, grouped lists, popovers (`--r-card`) | A |
| `--radius-xl` | 22px | Alert dialog | A |
| `--radius-2xl` | 28px | Sheets / modals (top corners only on mobile) | A |
| `--radius-full` | 999px | Pills, buttons, segmented controls, switches, tab bar | A |
| `--border-width` | 0.5px | Every hairline divider and outline (renders as 1 device pixel on 2x screens) | A (B uses 1px) |
| `--border-width-strong` | 1.5px | Outlined status marker, radio outline | A |
| `--focus-ring-width` | 2px | Focus ring | both |
| `--focus-ring-offset` | 2px | Global `:focus-visible` outline offset | B (A draws its ring flush with `box-shadow: 0 0 0 2px`) |
| `--shadow-card` | none | Cards in dark mode (light mode has a faint edge, see below) | A |
| `--shadow-sm` | `0 3px 8px black/15%, 0 1px 1px black/16%` | Switch knob | A |
| `--shadow-thumb` | `0 3px 8px black/12%, 0 3px 1px black/4%, 0 0 0 .5px black/4%` | Segmented thumb | A |
| `--shadow-md` | `0 8px 32px black/40%, 0 1px 2px black/30%` | Glass: floating controls, menus, popovers | A |
| `--shadow-lg` | `0 16px 48px black/55%, 0 2px 8px black/30%` | Sheets/dialogs | B |
| `--shadow-glass-edge` | `inset 0 1px 0 white/12%, inset 0 0 0 .5px white/12%` | Paired with `--shadow-md` on glass | A |
| `--shadow-focus` | `0 0 0 2px accent` | Focus ring on fields | A |
| `--backdrop-glass` | `saturate(140%) blur(12px)` | Glass surfaces (turned off under `prefers-reduced-transparency`, which falls back to the opaque glass colour) | A |
| `--backdrop-bar` | `blur(20px) saturate(180%)` | Sticky top bar once scrolled (background is the page colour at 72%) | A |
| `--backdrop-sidebar` | `blur(20px)` | Sidebar | A |
| `--opacity-disabled` | 0.45 | Disabled buttons (switch 0.4; Source B 0.5) | A |
| `--layout-max-width` | 760px | Standard page column | A |
| `--layout-max-width-wide` | 1180px | Wide pages (dashboards, tables) | A |
| `--sidebar-width` | 248px | Desktop sidebar (≥900px) | A |
| `--sheet-max-width` | 560px | Bottom sheet / modal | A |
| `--bp-sm` / `-md` / `-lg` / `-xl` | 760 / 900 / 1100 / 1200px | Source A is mobile-first (`min-width`). The sidebar replaces the bottom tab bar at 900, the table side panel appears at 1100, and a 3-column card grid at 1200 | A |

Other measurements seen: list rows have a minimum height of 48px (15px vertical padding at ≥900px). Round icon buttons are 40px tall. The switch is 51×31 with a 27px knob. Ring progress uses a 6px stroke on a 96px ring. Other one-off radii: 2, 3, 4, 6, 7, 9, 11, 14 (notices, menus) and 18px (floating coach card).

---

## Differences between the two sites

| Aspect | Source A (primary, used) | Source B (secondary) |
|---|---|---|
| Neutral hue | Cool Apple-style greys: `#161618` / `#1c1c1e` / `#252527` | Green-tinted greys: `#131513` / `#1a1c1a` / `#1f221f` |
| Text | `#f5f5f7`; secondary `#98989f`; tertiary `#6e6e73` | `#ecede9`; secondary `#9ca09a`; no tertiary |
| Accent (dark) | `#8fb49c`, tint `#1e2a22`, text on accent `#161618` | `#86a992`, tint `#1f2b24`, text on accent `#0f1411` |
| Accent (light) | `#3f5849`, tint `#e7ece8` | Identical |
| Alt accent (dark / light) | `#c99aa2` / `#74434b` | `#c4959c` / `#74434b` (dark text on it: `#1a1113`) |
| Status | positive `#79c294`, caution `#d3b268`, critical `#e0837c` | danger `#e38c84` + danger tint `#2e1c1a` only |
| Lines | 0.5px hairlines, `#3a3a3c` / `#2e2e31` | 1px, `#2d302d` |
| Radii | Rounded iOS-like: cards 16, fields 12, pills 999 | Tighter desktop look: controls 6, panels 8, sheets 12 |
| Dark elevation | No card shadow; surfaces step up in lightness; blurred glass for floating UI | 1px bordered panels; shadow only on floating sheets |
| Hover / pressed | Solid fill colour `#323236` | Text colour at 5% / 9% alpha (`#ecede90d` / `#ecede917`); primary button `brightness(1.08)` |
| Focus | Per component: 2px accent ring via box-shadow or outline; no global `:focus-visible` rule | Global `:focus-visible` 2px accent outline with 2px offset; fields get an accent border plus a 3px accent-tint halo |
| Segmented control | Pill, translucent track, `#636366` thumb | 8px radius, solid track with border, raised thumb with shadow |
| Switch | 51×31 | 34×20 |
| Type | Body tracking -0.016em; weights 300–700; meta 12px | Normal tracking; weights include 550/650; meta 13px; screen title 26px |
| Spacing | No declared scale; 2px-step values | Declared 8px unit + 4px micro |
| Breakpoints | Mobile-first: 760 / 900 / 1100 / 1200 | Desktop-first: ≤1040 (icon rail, 64px) / ≤760 (tab bar) |
| Layout widths | Page 760 / wide 1180; sidebar 248 | Content 880 / narrow 680; sidebar 224 |
| Theme switch | `data-theme` attribute (System / Light / Dark setting) with a `prefers-color-scheme` fallback | Same pattern; the theme was left on System |

---

## Light-theme values (reference only, not used)

| Role | Source A light | Source B light |
|---|---|---|
| Page background | `#ffffff` (meta theme-color `#FFFFFF`) | `#fafaf7` (meta `#FAFAF7`) |
| Surface (sidebar / stone) | `#f5f5f7` | `#f3f3ef` |
| Raised card | `#ffffff` | `#ffffff` |
| Fill | `#f0f0f2` | n/a |
| Border / quiet border | `#d2d2d7` / `#e8e8ed` | `#d7d9d4` |
| Text / secondary / tertiary | `#1d1d1f` / `#6e6e73` / `#8e8e93` | `#181a18` / `#6d716d` / n/a |
| Accent / tint / text on accent | `#3f5849` / `#e7ece8` / `#ffffff` (page colour) | `#3f5849` / `#e7ece8` / `#ffffff` |
| Alt accent / tint | `#74434b` / `#f1e8ea` | `#74434b` / `#f1e8ea` |
| Positive / caution / critical | `#2e7d4f` / `#8a6a21` / `#a8332c` | n/a / n/a / `#a3362f` (tint `#f6e8e6`) |
| Glass / glass strong / glass edge | `#f0f0f480` / `#ffffffc7` / `#fffffff2` | n/a |
| Scrim | `#00000057` | `rgba(19, 21, 19, 0.3)` |
| Hover / pressed | fill `#f0f0f2` | `#181a180b` / `#181a1814` |
| Segmented track / thumb / divider | `#7676801f` / `#ffffff` / `#3c3c432e` | stone / raised |
| Card edge shadow | `0 0 0 1px #0000000f, 0 1px 2px #0000000a, 0 4px 16px #0000000a` | n/a (bordered) |
| Glass / control shadow | `0 0 0 .5px #0000001a, 0 4px 16px #00000014, 0 1px 2px #0000000f` | control `0 1px 2px #181a181a` |
| Float shadow | n/a | `0 16px 48px #181a1829, 0 2px 8px #181a180f` |
| Accent glow (decorative, off by default) | `#7fd3a0` (alt `#f2a2b6`) at 20% / 34% | n/a |

In dark mode Source A sets the glow to the accent at 9% / 16%.

---

## Fonts and licensing

Neither site loads a web font. Both use system font stacks, so the font comes from the visitor's operating system and nothing is downloaded or redistributed.

| Font in stack | Licence | Notes |
|---|---|---|
| SF Pro Text / Display / Rounded (`-apple-system`, `BlinkMacSystemFont`, `ui-rounded`) | **Proprietary** (Apple). Only licensed for use on Apple platforms; can't be self-hosted | Fine to reference by name in a system stack, which is what both sites do |
| Segoe UI / Segoe UI Variable | **Proprietary** (Microsoft system font) | Same: system stack only |
| Helvetica Neue, Arial | **Proprietary** (Monotype), bundled with the OS | Fallbacks only |
| Inter | **Open**: SIL Open Font License 1.1, available on Google Fonts | Already in Source A's stack (not Source B's). Only used if installed locally |
| Roboto | **Open**: available on Google Fonts (Apache 2.0, with newer releases under the OFL) | Android/ChromeOS fallback |
| `system-ui`, `sans-serif` | Generic families | |

**Proposed substitution (only if CabbageMeet ever needs one consistent web font):** use **Inter** (OFL) for `--font-sans` and **Inter Display** (Inter's display optical size) for `--font-display`, keeping the system stack as the fallback. Reasons: Inter is a neo-grotesque UI face designed for screens, close to SF Pro in x-height and proportions. It has tabular figures (`tnum`), which matter here because scores, times and calendar days all use `tabular-nums`. The source already lists it as a fallback. No free match is proposed for SF Pro Rounded, because no rendered use of the rounded stack was confirmed. Keeping the system stack as-is is also valid: it needs no licence and matches both sources exactly.

No monospace font is used by either site.

---

## CabbageMeet additions

Decided 2026-12-05 unless a section gives its own date. The tokens among them are marked `[CM]` in `tokens.css`. A visual comparison of the heatmap ramps and slot states was reviewed while deciding.

### Contrast fixes

| Problem (captured) | Fix | Result |
|---|---|---|
| Subtle text `#6e6e73` fails 4.5:1 on every background | Subtle is no longer used for text. Tertiary text uses muted and gets its hierarchy from size or weight. The role becomes `--color-subtle` = new `--gray-500` `#7c7c81`, for icons, chevrons and hour lines | `#7c7c81`: 4.35 bg, 4.10 surface, 3.68 raised, 3.07 fill (all ≥ 3:1) |
| Muted `#98989f` on fill is 4.45 | `--gray-400` nudged to `#9a9aa1` | 6.46 bg, 6.09 surface, 5.47 raised, 4.57 fill |
| Control edges: hairline 1.35, field fill alone 1.20 | `--color-border-control` (`--gray-500`) at `--border-width-control` (1px) on controls whose edge is their only boundary: text fields, roster-name inputs, outlined buttons. Decorative hairlines stay as captured | 3.68 against raised, 3.07 against fill |
| Switch knob 2.29, danger-chip border 2.43 | Not fixed: CabbageMeet has no switches or danger chips | n/a |

### Heatmap ramp

A slot's level is the **share of the responses so far** that are free at it (on the entry screen: the other participants' responses, not your own). Pending participants are unknown, not busy, so they don't count. A caption such as "3 of 6 have responded" goes with the heatmap until the event is complete.

| Token | Value | Band | Your selection ring | Ring contrast |
|---|---|---|---|---|
| `--color-heat-0` | `var(--gray-900)` `#252527` | nobody free | white | 14.05 |
| `--color-heat-1` | `var(--sage-900)` `#313733` | 1–24% | white | 11.18 |
| `--color-heat-2` | `var(--sage-850)` `#404a43` | 25–49% | white | 8.46 |
| `--color-heat-3` | `var(--sage-800)` `#4e5d53` | 50–74% | white | 6.40 |
| `--color-heat-4` | `var(--sage-700)` `#5d7164` | 75–99% | white | 4.81 |
| `--color-heat-5` | `var(--sage-300)` `#8fb49c` | everyone free | white, with a 1px dark line inside it | 2.10 for white alone; 16.60 white against the line, 7.90 the line against the fill |

Levels 1–4 are steps of an OKLCH ramp from `--gray-900` towards the accent (t = 0.14, 0.28, 0.42, 0.56) and stay dark. Everyone-free jumps to the full accent, so the slots that work for everyone stand out. The rejected alternative used even steps, which separate the partial levels better but leave everyone-free only one step above 75–99%. The heatmap never relies on colour alone: each slot's count is in its accessible name, and the read-only heatmaps show "4 of 6 free · can't: Ana, Ben" on hover or tap.

### Slot states

The entry screen shows **one combined grid**: each slot's fill is the heat level, and your own selection is a white ring drawn on top of it. The step-4 prototype confirmed on a real iPhone that the ring reads on every level, so the fallback (separate "You" and "Group" grids) isn't needed ([ADR-0009](../adr/0009-availability-grid-touch-and-drag.md)). The ring is white on every level so your selection always looks the same. On heat 5, white alone is 2.10:1 against the fill, so a 1px dark line sits just inside the ring there.

| State | Look | Tokens |
|---|---|---|
| Unselected | Heat fill only | `--color-heat-*`, `--radius-slot` (4px) |
| Selected (yours) | 2px white inset ring on every heat level; on heat 5, a 1px dark line just inside it | `--slot-mark-width`, `--color-slot-mark`, `--slot-mark-line-width`, `--color-slot-mark-line` |
| Keyboard focus | Accent ring outside a 2px page-colour gap, so it reads next to any heat level | `--shadow-focus-slot` |
| Hover (mouse only) | 12% light overlay, plus the tooltip with the count | `--color-slot-hover` |
| Results: highlighted time range | Hovering, focusing or tapping a ranked time range outlines its slots (2px, 1px offset) and dims all other slots | `--color-range-outline`, `--slot-dim-opacity` (0.4) |
| Dragging | **No separate style.** A drag paints the final state live, and an interrupted drag keeps what it painted, so nothing is ever provisional | n/a |

### Grid columns

Decided 2026-12-06. Date columns stretch with the space and stop at `--grid-column-max-width` (96px, four slot heights) on any screen. A grid narrower than its container sits at the left, lined up with the text above it. When a column can't be at least 44px wide, the dates page instead ([ADR-0009](../adr/0009-availability-grid-touch-and-drag.md), [ADR-0010](../adr/0010-grid-keyboard-read-only-heatmaps-column-width.md)).

### Calendar dates

**[CM]** Decided 2026-12-07. In the month calendar, every date is 44px tall and both month buttons are 44×44px. A date is a seventh of the row wide, so it's 44px wide only on screens 360px and wider: seven 44px dates and six 2px gaps need 320px, and the page keeps 20px of side padding (`--gutter-compact`) on each side. On narrower screens a date narrows with the row, to about 38px at 320px. That's still well above WCAG 2.5.8's 24px minimum, which the availability grid's 24px slots already rely on ([ADR-0009](../adr/0009-availability-grid-touch-and-drag.md), [ADR-0010](../adr/0010-grid-keyboard-read-only-heatmaps-column-width.md)), so the layout stays. Letting the dates spread into the side padding, and narrower side padding on small screens, were considered and rejected.

### Small gaps filled

| Gap | Fill |
|---|---|
| Placeholder text | `--color-placeholder` = muted (`--gray-400`) |
| `::selection` | Background `--color-selection` (accent tint `--sage-950`), text stays `--color-text` (13.68:1) |
| Disabled controls | Captured approach kept: `--opacity-disabled` (0.45), for example calendar dates once 14 are picked, and past dates |
| Hover on accent-filled buttons | `--color-accent-hover` = `--sage-250` `#9bc1a8` (OKLCH L +0.04). Text on it: 9.11 |

### Motion

The sites define no motion. CabbageMeet uses CSS transitions and same-document View Transitions only ([ADR-0006](../adr/0006-native-html-in-house-components-css-motion.md)). One global `prefers-reduced-motion: reduce` rule sets the durations to 0ms.

| Token | Value | Use |
|---|---|---|
| `--motion-fast` | 120ms | Hover, press, small state changes |
| `--motion-base` | 200ms | Toasts, popovers, list items |
| `--motion-slow` | 320ms | Screen changes |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Everything |

---

## Contrast (dark theme, WCAG 2.x)

Thresholds: normal text needs 4.5:1. Large text (≥24px regular or ≥18.66px bold) and UI components/graphics need 3:1. Translucent backgrounds were composited over the page colour first. The tables show the **captured** values; the fixes are in [Contrast fixes](#contrast-fixes) and marked → in the last column.

### Text

| Foreground | Background | Ratio | AA normal | AA large | Where it occurs |
|---|---|---|---|---|---|
| text `#f5f5f7` | bg `#161618` | 16.60 | pass | pass | Body |
| text | surface `#1c1c1e` | 15.63 | pass | pass | Sidebar, notices |
| text | raised `#252527` | 14.05 | pass | pass | Cards |
| text | fill `#323236` | 11.72 | pass | pass | Inputs, quiet buttons |
| text | glass over bg (≈`#1f1f21`) | 15.07 | pass | pass | Floating round buttons |
| text | strong glass over bg (≈`#212123`) | 14.68 | pass | pass | Sheets, menus |
| text | segmented thumb `#636366` | 5.50 | pass | pass | Selected segment |
| text | warning tint (≈`#322e27`) | 12.40 | pass | pass | Caution notice |
| text | accent tint `#1e2a22` | 13.68 | pass | pass | |
| muted `#98989f` | bg | 6.31 | pass | pass | Meta, footnotes |
| muted | surface | 5.94 | pass | pass | |
| muted | raised | 5.34 | pass | pass | Meta in cards, table headers |
| muted | strong glass | 5.61 | pass | pass | |
| muted | fill | 4.45 | **fail** | pass | Muted toolbar button text on its hover fill. → muted is now `#9a9aa1`: 4.57, pass |
| subtle `#6e6e73` | bg | 3.56 | **fail** | pass | Tertiary meta text. → subtle is no longer used for text (all five subtle rows) |
| subtle | surface | 3.36 | **fail** | pass | |
| subtle | raised | 3.02 | **fail** | pass | 11px weekday headers, 10–10.5px chart axis labels, "flat" change text, chevrons |
| subtle | fill | 2.52 | **fail** | **fail** | |
| subtle | accent tint | 2.94 | **fail** | **fail** | |
| accent `#8fb49c` | bg | 7.90 | pass | pass | Links, active nav icon |
| accent | raised | 6.69 | pass | pass | Link buttons in cards |
| accent | fill | 5.58 | pass | pass | Active tab-bar item |
| accent | accent tint | 6.51 | pass | pass | Accent pills, edited inputs |
| accent contrast `#161618` | accent | 7.90 | pass | pass | Primary button, avatar, active menu item |
| inverse `#161618` | selected `#f5f5f7` | 16.60 | pass | pass | Selected chip / day |
| success `#79c294` | bg / raised | 8.57 / 7.25 | pass | pass | |
| warning `#d3b268` | bg / raised | 8.90 / 7.53 | pass | pass | |
| warning | warning tint | 6.65 | pass | pass | Caution notice icon |
| danger `#e0837c` | bg / raised / fill | 6.63 / 5.61 / 4.68 | pass | pass | Destructive rows, missing chips |
| alt accent `#c99aa2` | bg / its tint | 7.42 / 6.51 | pass | pass | (alternate accent) |

### UI components and graphics (3:1)

| Element | Against | Ratio | Result | Note |
|---|---|---|---|---|
| Focus ring (accent) | bg / raised / fill | 7.90 / 6.69 / 5.58 | pass | |
| Switch on track (accent) | raised | 6.69 | pass | |
| Switch knob (white) | on track (accent) | 2.29 | **fail** | State is still shown by the track against the card (6.69). → not used by CabbageMeet |
| Switch off track `#3a3a3c` | raised | 1.35 | **fail** | The knob against the off track (11.35) is visible; the track outline isn't. → not used by CabbageMeet |
| Border `#3a3a3c` | raised / bg | 1.35 / 1.59 | **fail** | Matters where the hairline is the only boundary of a control (outlined number inputs, outlined chips). Decorative dividers are exempt. → such controls get `--color-border-control`: 3.68 |
| Subtle border `#2e2e31` | raised | 1.13 | n/a | Decorative row dividers only |
| Text-field fill `#323236` | raised / bg | 1.20 / 1.42 | **fail** | Field boundary is shown by fill alone. → fields get the 1px control edge |
| Progress track `#323236` | raised | 1.20 | n/a | Track is decorative; the accent arc against the track is 5.58 (pass) |
| Danger chip border (danger at 50%) | raised | 2.43 | **fail** | The chip text itself passes (5.61). → not used by CabbageMeet |
| Chevron / icon in subtle `#6e6e73` | raised | 3.02 | pass (barely) | → now `#7c7c81`: 3.68 |
| Raised card | bg | 1.18 | n/a | Surface steps are low contrast by design; there's no card border or shadow in dark mode |

Secondary site, for reference: text on page 15.60, muted on page 6.91, accent on page 7.08, text on accent 7.18, danger on danger tint 6.44. All pass. Its 1px line against raised is 1.20.

---

## Gaps and how they were resolved

The capture listed these gaps without inventing values. The resolutions were decided on 2026-12-05.

- **Heatmap colour ramp.** Resolved: [Heatmap ramp](#heatmap-ramp). (Neither site has a sequential ramp; the only stepped accent uses were fixed opacities and the accent tint.)
- **Time-slot states: selected / unselected / dragging.** Resolved: [Slot states](#slot-states). The captured idiom closest to the decision is the inset 2px ring (selected option card).
- **Selection highlight (`::selection`).** Resolved: accent tint ([Small gaps filled](#small-gaps-filled)).
- **Placeholder text colour.** Resolved: muted.
- **Disabled colour.** Resolved: keep the captured opacity approach (0.45).
- **Hover state for accent-filled controls.** Resolved: `--sage-250`. (Source A only scales on press; Source B uses `filter: brightness(1.08)`.)
- **Info colour.** Still a gap; CabbageMeet doesn't need one. A notice uses the plain surface colour, as on Source A.
- **Success tint background.** Still a gap; not needed. A Copy confirmation uses the normal text and accent colours.
- **Scrollbar colours.** Still a gap; the browser's dark default via `color-scheme` is used.
- **Monospace font.** Still a gap; not used.
- **Dark values the sites don't define:** Source A's dark theme defines every token it uses. Hard-coded values that stay the same in both themes: switch knob white, knob/thumb shadows, and the light scrim on one onboarding dialog (`rgba(0,0,0,.2)`). The rest are decorative or illustration-only and weren't captured.
- **Couldn't read:**
  - Shorthand declarations that contain `var()` are unreadable through the CSSOM. These are Source A's accent-glow page background gradient, the skeleton shimmer gradient, and the font shorthand on a few big-number classes. The computed ring-centre number (300 weight, 24px, display stack) was read instead.
  - Whether progress rings change colour by value. Every ring observed used the accent; checking would need data that wasn't on the pages.
  - The main detail table, sheets, alerts and menus on Source A, and Source B's detail pane and sheets. These are only reachable by clicking buttons, so their values come from the stylesheet rules, not computed styles.
  - Hover styles were taken from stylesheet `:hover` rules; nothing was hovered.
