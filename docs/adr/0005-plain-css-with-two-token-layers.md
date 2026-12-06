# Plain CSS with two token layers

Styling is plain CSS in cascade layers: no Tailwind, no CSS Modules, no CSS-in-JS. The design tokens keep the two layers they were captured in ([`docs/design-system/`](../design-system/README.md)): a raw palette, and role tokens that point at it. Components read role tokens only, never palette tokens. CabbageMeet's own needs, such as heatmap levels and slot states, become new role tokens. The design system arrived as CSS custom properties, so plain CSS uses it without translation, and re-skinning means editing the palette or re-pointing roles. The app is dark-only and uses the system font stack, with no web font.

## Considered Options

- **A third adapter layer** (`--cm-*` tokens mapped onto the roles): the roles are already semantic, so a third layer would only add indirection.
- **Tailwind v4**: the design system isn't Tailwind, so the tokens would need translating into `@theme`, and the styling would move into the markup.
- **Self-hosted Inter**: the same look on every system, but a font download for little gain, since the system stack matches both source sites. Inter stays the named substitute if one font is ever wanted.
- **A light theme or `light-dark()`**: dark-only is a product decision.
