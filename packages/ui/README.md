# Shared UI

`@clt-coffee/ui` contains presentation components shared by both applications.
Import components from the package and import `@clt-coffee/ui/styles.css` once
from the application's root. Do not put routing, data access, authorization or
application workflows in this package.

## Button

`Button` renders a native button. It defaults to `type="button"`; specify
`type="submit"` for form submission. It accepts native button props, event
handlers and refs. The shared stylesheet owns its visual states; app layouts
may position it without replacing its component styles.

## Link

`Link` renders a native anchor and accepts native anchor props, event handlers
and refs. Set `href`, and choose `target` and `rel` explicitly when needed; it
does not change navigation behavior or open links in a new tab automatically.
For app-owned router links, apply the exported `linkClassName` to the router's
link component to retain typed routes and router behavior without nesting
anchors. The stylesheet supports `--ui-link-color` and
`--ui-link-hover-color` for palette differences.

Component tests live in `packages/ui/tests` and run with the root test suite.
Application tests cover integration and workflows rather than duplicating
shared component behavior.

## Storybook

From the repository root, run `pnpm storybook` or `pnpm storybook:build`.
Stories live in `packages/ui/stories` and use `.stories.tsx`; the configuration
also discovers future stories in `apps/public/stories` and `apps/admin/stories`.
Use fictional fixtures and mocks rather than live services or private data.
Storybook is for isolated review, not a replacement for application testing.

Storybook 11.1.0 and `@storybook/tanstack-react` are MIT-licensed development
dependencies. The TanStack integration builds on React/Vite and provides router
and Start mocking for future application stories. Its router peer dependencies
are development-only; no Storybook packages are imported by application code.
CLI telemetry is disabled by the workspace scripts. Automatic prop
documentation is disabled because the pinned TypeScript 7.0 toolchain is not
supported by Storybook's default docgen. Dependabot tracks dependency updates;
review compatibility and rebuild Storybook when upgrading. The build permits
the pinned `esbuild@0.28.2` install script for its platform binary.

To remove Storybook, delete `.storybook`, the stories and root scripts,
remove its development dependencies and their router peers if otherwise unused,
and update the lockfile and any no-longer-needed build-script allowance.
For replacement, migrate the isolated stories and mocks to the new tool and
keep Storybook tooling out of application bundles. Storybook is local tooling;
no hosted service or recurring cost is configured.
