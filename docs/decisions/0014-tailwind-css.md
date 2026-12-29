# 0014: Use Tailwind CSS through `@apply`

## Status

Accepted on 2026-12-29. Related work: [#122](https://github.com/broffis/clt-coffee-map/issues/122).

## Context

The public app, admin app and shared UI package had hand-written stylesheets
with repeated values. We want shared tokens and a utility vocabulary before
adding more components, without redesigning either app.

## Decision

Use Tailwind CSS 4.3.5 with `@tailwindcss/vite`, pinned as root development
dependencies and added to both app builds and Storybook. Both packages are MIT
licensed and add no service or recurring cost.

- Keep semantic class names in components and apply utilities with `@apply` in
  stylesheets.
- Prefer default scale utilities for spacing, sizing, radius and type over
  arbitrary `[...]` values. Controls use `rounded-lg`, cards and panels
  `rounded-xl`.
- Both apps share one warm palette of named colors in
  `packages/ui/src/theme.css`.
- Use plain CSS where utilities are unclear: `font: inherit`, gradients,
  data-URL images, generated content, forced colors and `details-content`
  animation.
- Draw edges, errors and focus with box-shadow (`inset-ring`, 2px for input
  errors; `ring-2` for focus) so state changes never shift layout. Forced-colors
  mode hides shadows, so field edges and error rings are not visible there;
  focus keeps a transparent outline (`outline-hidden`) that it does show.
  Fieldsets with a legend are the exception: they use a real 1px border,
  because a box-shadow runs behind the legend text.
- Each app imports one `src/entry.css`, which fixes the cascade order: app
  rules come after shared ones so they can restyle components with utilities. Element
  rules go in `@layer base`; class rules go in `@layer components`.
- Keep Preflight on. `packages/ui/src/base.css` restores the browser defaults
  the current screens depend on; remove entries as elements gain explicit
  styles.
- Component tests assert class names. jsdom does not run Tailwind, so check
  visual changes in a real browser.

## Consequences

Tailwind supports Safari 16.4+, Chrome 111+ and Firefox 128+; older browsers
may render incorrectly.

Production CSS grew when introduced (gzip): public 8.96 kB to about 11.1 kB,
admin 2.81 kB to about 5.2 kB. This is mostly Preflight and the custom
properties behind utilities. Only detected utilities are emitted; a few come
from ordinary words in source files, under 1 kB uncompressed.

The unit tests no longer detect a missing or wrong style rule.

To remove or replace Tailwind, expand the `@apply` rules to plain CSS (the
built CSS is a reference), drop the Tailwind imports, `theme.css` tokens,
`base.css`, the Vite and Storybook plugins and both dependencies.
