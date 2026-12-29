# Shared component library plan

Issue [#131](https://github.com/broffis/clt-coffee-map/issues/131) tracks the
implementation. This is a migration plan, not a claim that the package or
accessibility checks already exist.

## Goal and boundaries

Create a private workspace package, proposed as `packages/ui`
(`@clt-coffee/ui`), for reusable presentation components used by the public
and admin applications. Start with buttons, links, form controls, filters and a
dialog, with shared CSS and a consistent appearance across apps. Permit modest
differences in color palettes rather than general app-specific component style
overrides. Do not require Tailwind
([#122](https://github.com/broffis/clt-coffee-map/issues/122)) for this work.
Tailwind was added afterwards; see
[ADR 0014](decisions/0014-tailwind-css.md).

The package must not depend on either app, their routers, Clerk, data access,
server operations, or application-specific validation. Forms, authorization,
submission, publication, and private data remain in the apps. Shared UI is not
a security boundary. The public app must remain prerenderable and must not
acquire admin code or private data through the package.

## Storybook

Use Storybook as a standalone visual development and review environment for the
shared library. It must start without running either application or connecting
to Clerk, databases or other services. Keep Storybook and its addons as
development tooling, not dependencies of the production component runtime.

- Use `@storybook/tanstack-react` for its React/Vite foundation and
  router-aware stories and TanStack Start mocks, with a root command to start
  and build it. The shared UI package itself remains router-independent.
  Document version, configuration, dependency rationale, maintenance,
  licensing, bundle separation and replacement/removal steps.
- Add stories as components are introduced, using fictional fixtures. Cover
  meaningful variants and states such as disabled, focus, errors, interactive
  callbacks, dialog dismissal and filter selections, plus narrow and wide
  viewports and supported palette differences. Use the same shared styles as
  the applications.
- Use `.stories.tsx` files where appropriate and configure discovery for the
  shared package and, as they are added, individual app stories. Keep the
  setup extensible for future public and admin forms and pages without moving
  app-specific UI or logic into the shared package. Initial work focuses on
  shared components; app-level stories can be introduced incrementally.
- Mock callbacks, requests and other external dependencies as appropriate to
  show loading, success, error and empty states deterministically. Use
  fictional data and isolated providers or adapters for app stories; do not
  require real sessions, credentials, services or private records, or allow
  accidental live writes. Choose mocking tools when their needs and compatible
  versions are understood.
- Keep stories and Storybook configuration out of the production component
  exports and application bundles. Shared stories demonstrate component APIs;
  app-specific workflow examples belong with their respective app. Router
  integration can use an isolated example while the shared package remains
  router-independent.
- Document how to run and build Storybook, add stories and configure mocks.
  Verify that it starts independently and that its static build succeeds.
  Storybook supports visual review but does not replace app integration,
  prerendering, browser keyboard or screen-reader checks.

## Existing UI and candidates

| Candidate | Existing consumers | Initial direction |
| --- | --- | --- |
| Button | Public directory list/map toggle and suggestion submission; admin editor, forms, and inbox | First shared component. Preserve native button semantics, `type`, form association, disabled state, and attributes such as `aria-pressed`. Styling variants must not change behavior. |
| Link | Public shop-detail navigation and attribution links; admin shop and location websites | Include a shared link component in the initial rollout. Support native links and app-owned router navigation without tying the package to a router; preserve real destinations, semantics and interaction behavior. |
| Text input and textarea | Public suggestion form and search; admin shop and location forms use text inputs | Start with labeled text input and textarea, including optional help and error text. Support controlled and uncontrolled values, refs and native attributes. Keep validation and focus decisions in the caller. |
| Select | Public neighborhood filter; admin shop type and location fields | Add alongside the other form controls when the common API is proven. Preserve native options, labels and disabled options; converge on shared decoration. |
| Checkbox | Public discovery filters; admin location/hours controls | Include as a form-control candidate after the basic fields. Preserve native checked/disabled behavior, label association and fieldset/legend grouping. |
| Filter group | Public discovery search, neighborhood, classification and map-area controls; admin shop and location filters | Include a shared, composable filter component in the initial rollout. Allow different labels, controls, grouping and optional actions; keep state, options, filtering and reset behavior in each app. |
| Status and error messages | Public suggestions and directory; admin editor and forms | Evaluate after fields. Existing `status` and `alert` roles have different announcement behavior; do not make all messages live regions. |
| Dialog | Admin `components/Modal.tsx` editor | Include a reusable dialog shell in the initial rollout and migrate the admin editor. Keep Save labels, form association and editor-specific busy state in the app. No public dialog consumer has been identified; do not invent one merely to use it. |
| Cards, map, shop forms | Both apps have related-looking surfaces with different data and behavior | Keep app-specific for now. Extract small presentation pieces only after a real common need is demonstrated; do not share domain workflows merely to reduce markup. |

Public suggestions use uncontrolled form data and focus the first invalid
field; admin draft forms use TanStack Form, generated IDs and error alerts.
The shared controls must support both patterns rather than adopting either
form implementation. Keep the public suggestion honeypot and its visibility
behavior app-owned.

## Component migration checklist

`Tested` means focused automated tests pass. `Accessibility testing` means the
relevant automated and manual browser checks have been completed.
`Implemented` means the representative call sites in the initial rollout have
been migrated; it does not mean every existing instance has been replaced.

| Component | Created | Tested | Story added | Accessibility testing | Implemented |
| --- | --- | --- | --- | --- | --- |
| Button | [x] | [x] | [x] | [ ] | [x] |
| Link | [x] | [x] | [x] | [ ] | [x] |
| Text input | [x] | [x] | [x] | [ ] | [x] |
| Textarea | [x] | [x] | [x] | [ ] | [x] |
| Select | [x] | [x] | [x] | [ ] | [x] |
| Checkbox | [x] | [x] | [x] | [ ] | [x] |
| Filter group | [x] | [x] | [x] | [ ] | [x] |
| Dialog | [x] | [x] | [x] | [ ] | [x] |
| Status and error messages | [x] | [x] | [x] | [ ] | [x] |

Button and Link, 2026-12-29: Chrome 159 and axe-core 4.14.1 checks found
no violations in five Storybook states at 320px and 1280px. Simulated
keyboard activation, focus indicators, and accessible roles/names passed.
Representative public and admin styles were checked in isolated fixtures.
The public sample suggestion form also passed an axe scan and simulated
keyboard focus check at both viewport widths. Axe marked admin link contrast
as needing manual review because of the background. Human keyboard, contrast,
screen-reader, and other application flow checks remain open. See the
[developer guide](accessibility-testing.md).

Text input, 2026-12-29: Chrome 159 and axe-core 4.14.1 checks found no
violations in five Storybook states at 320px and 1280px. Simulated keyboard
focus, typing, disabled behavior, accessible names/states and the public sample
form's invalid-field focus passed. An isolated admin-style fixture had no
violations, but axe marked contrast as needing manual review. Human keyboard,
contrast, screen-reader, and real admin flow checks remain open.

Textarea, 2026-12-29: Chrome 159 and axe-core 4.14.1 checks found no
violations in five Storybook states or the public sample form's invalid state
at 320px and 1280px. Simulated keyboard focus, multiline typing, disabled
behavior, accessible names/states, error descriptions, and invalid-field focus
passed. Human keyboard, contrast, screen-reader, and other application flow
checks remain open.

After these checks, required-field labels were changed to use red asterisks.
Browser accessibility checks should be repeated for the updated markup.
Disabled control styles were also changed; repeat the affected browser checks.

Select, 2026-12-29: Chrome 159 and axe-core 4.14.1 found no violations in
five Storybook states or the public sample neighborhood filter at 320px and
1280px. Simulated Tab focus, disabled behavior, accessible names/states,
forced-colors fallback, and public filtering passed. Axe marked select contrast
incomplete because of the dropdown background image. Keyboard selection could
not be verified in the headless native menu. Human keyboard, contrast,
screen-reader, and admin flow checks remain open.

Checkbox, 2026-12-29: Chrome 159 and axe-core 4.14.1 found no violations or
incomplete checks in eight Storybook states at 320px and 1280px. Simulated
Tab/Space behavior, label activation, disabled state, accessible names/states,
grouping, and public sample filtering passed. The public filter panel had no
violations, but select contrast remained incomplete. Human keyboard, contrast,
screen-reader, and admin hours flow checks remain open.

Filter group, 2026-12-29: Chrome 159 and axe-core checks found no violations
in the section and fieldset stories or public sample filter panel at 320px and
1280px. Simulated keyboard interaction, nested grouping, fieldset reset, public
search filtering, and responsive layout passed. Axe marked select contrast
incomplete in the fieldset story and public panel. Human keyboard, contrast,
screen-reader, and real admin flow checks remain open.

Dialog, 2026-12-29: Chrome 159 and axe-core checks found no violations or
incomplete checks in four Storybook states at 320px and 1280px. Initial focus,
Tab containment, focus return after Close, Escape and backdrop dismissal, and
busy-state dismissal prevention passed. Human keyboard, contrast,
screen-reader, and real admin editor flow checks remain open.

Message, 2026-12-29: a small `Message` component was chosen over leaving plain
paragraphs. It has neutral, error and success tones and never sets a role, so
each call site keeps its own announcement behavior. Error and success call
sites were migrated; loading, unavailable and empty text stays as plain
paragraphs because neutral looks the same. Chrome and axe-core found no
violations in the three Storybook states at 320px and 1280px. Screen-reader
checks remain open, including whether conditionally mounted `status` messages
are announced.

## Package and styling approach

- Follow the existing `packages/suggestions` workspace pattern: private ESM
  package, explicit exports, workspace dependencies in both apps and an
  independent TypeScript project. Expose a small public component API and an
  explicit stylesheet entry; avoid imports from another package's internal
  files. Verify React peer/development dependency and TypeScript configuration
  against the existing toolchain when implementing.
- Keep components and their dependency graphs lean: import only what each
  component needs, avoid unnecessary component-to-component imports and cycles,
  and prefer native capabilities over heavy dependencies when appropriate.
  Compose shared pieces when they add genuine value rather than bundling the
  whole library into every component.
- Preserve statically analyzable ESM exports and avoid import-time side
  effects. Evaluate explicit component subpath exports if useful; exports alone
  do not guarantee tree-shaking. Treat CSS separately: an explicitly imported
  shared stylesheet can include styles for unused components. Measure that
  cost and consider component-level CSS entries if warranted. If configuring
  package side-effect metadata, retain required CSS and verify production
  builds do not drop styles.
- Use component-scoped class names and a shared stylesheet for component
  structure, typography, spacing and interaction states. Define shared
  semantic design tokens and allow limited app-level color palette values where
  useful, with accessible contrast and focus visibility in both palettes.
  Avoid general per-app component styling overrides; shared variants should
  address reusable needs. App-owned page layout may position components but
  should not restyle their internals. Avoid global element resets in the shared
  stylesheet.
- Both apps currently style native controls globally; public also has
  discovery-specific control styles, while admin has form and modal
  selectors. Establish stylesheet import order and specificity deliberately,
  migrate conflicting rules with their call sites, and check unmigrated
  controls. The apps currently look different, so intentionally converge
  component appearance rather than preserving conflicting styles; review
  visual changes in both apps. Keep tokens and component classes usable if
  #122 later introduces Tailwind.
- Follow the open/closed principle: extend components through documented
  composition, props, shared variants and callbacks instead of app-specific
  conditionals or editing their internals for each use. Expose appropriate
  native attributes, refs and event handlers such as click, change, focus and
  keyboard events; define callback ordering and cancellation where internal
  behavior also handles an event. Do not let extensibility accidentally
  replace essential accessibility or dialog dismissal behavior.
- Keep link styling and semantics shared while letting each app integrate its
  router outside the package. Evaluate a composable API against real TanStack
  Router links and ordinary anchors, retaining typed routes, an actual `href`,
  keyboard and modified-click behavior, refs and native link attributes.
  Do not substitute button behavior or nest interactive elements.
- Components should render useful semantic HTML during server rendering.
  Avoid browser-only work during render, shared mutable app state, and implicit
  router or global-provider requirements. Verify stylesheet inclusion in both
  Vite builds and in prerendered public output.
- Base the dialog on native `<dialog>` where practical. Define its accessible
  name, controlled open/close lifecycle, dismissal policy and focus behavior
  explicitly. Allow the caller to prevent dismissal while busy and provide its
  own actions; don't hard-code Save or a form. Preserve the existing admin
  behavior for Escape, backdrop and Close while busy, plus form-associated
  submission. Validate focus placement, containment and restoration in real
  browsers rather than assuming mocked `showModal()` proves them.
- Design the shared filter component around composition, not a fixed list of
  shop filters. Preserve the public filter section and its nested fieldsets,
  and the admin filter fieldset and legend, using suitable semantic markup.
  Avoid forcing one DOM structure on both apps or embedding filtering logic.
- Document component props, event hooks, supported theme tokens, ownership,
  examples, accessibility expectations and the process for adding/changing
  components in the package as it is built. Prefer existing dependencies;
  review and document any new dependency's rationale, maintenance, license,
  bundle impact and removal path.

## Incremental migration

1. **Establish a baseline.** Inventory the exact target call sites and their
   markup, keyboard behavior, visual states and tests. Agree on a small
   initial shared button and field API, event hooks, shared visual design,
   stylesheet import and limited palette tokens.
   Capture representative public and admin desktop/mobile states before
   changing them, and record production JS and CSS bundle baselines.
   Coordinate overlapping public discovery styling with
   [#113](https://github.com/broffis/clt-coffee-map/issues/113).
2. **Create the package and migrate one button in each app.** Use a genuinely
   common implementation while retaining each call site's specific `type`,
   disabled and ARIA behavior. Verify both apps consume the workspace package,
   styles and prerendered public output. Set up standalone Storybook with
   representative button stories. Do not bulk-replace every button; add stories
   alongside each subsequent component.
3. **Share links.** Migrate representative external anchors in both apps and
   a public internal router link. Preserve destinations, routing behavior and
   link semantics while using the shared appearance.
4. **Introduce labeled text controls.** Migrate representative public
   suggestion fields and admin draft fields in small, independently tested
   increments. Preserve required indicators, IDs, `aria-invalid`, descriptions,
   error announcements, autocomplete, length limits, form submission and
   focus-on-error behavior. Ensure help and error IDs can coexist in
   `aria-describedby`; don't force alert behavior onto every error.
5. **Add select, textarea and checkbox coverage as needed.** The textarea can
   ship with the first field increment if its API is ready. Migrate actual
   public and admin call sites, preserving native control attributes,
   fieldset/legend semantics, app-specific options and responsive layout.
   Leave specialized file, time and hidden/honeypot inputs alone until their
   needs are reviewed.
6. **Share the filter component.** Migrate the public discovery and admin
   editor filter UIs to the common component. Preserve public search,
   neighborhood, classification and map-area behavior and list/map consistency,
   as well as admin filter combinations and Clear filters. Keep each app's
   options, state and filtering logic local.
7. **Extract the dialog shell.** Define and test the generic dialog's lifecycle,
   accessible name, dismissal and focus contract. Migrate the existing admin
   editor through an app-owned wrapper or composition, preserving busy and save
   behavior. Check the shared shell's server-rendering safety for future public
   use, without adding an artificial public dialog.
8. **Expand selectively and document deferrals.** Review remaining buttons,
   links and fields by workflow; migrate only where the shared API fits without
   losing behavior. Reassess status messages separately. Record remaining
   app-specific controls and any intentional visual changes in #131.

Use the repository's incremental TDD process for each behavior change:
observe a focused test fail, implement the smallest change, and rerun it before
refactoring. Treat migration of existing controls as a behavior-preserving
refactor: existing workflow tests should continue passing unchanged. Investigate
failures rather than changing expectations to match a migration; discuss any
intentional behavioral change separately. Add focused tests for new shared
component behavior without coupling existing workflow tests to CSS classes.
Root Vitest discovers colocated shared component tests under `packages/*/src`
as well as application tests. Its coverage configuration includes production
source under `packages/*/src`, including unimported source.

## Verification for each migration

- Exercise component behavior and migrated call sites with focused tests,
  including labels, ID/error associations, controlled and uncontrolled use,
  disabled and submit behavior, and relevant keyboard interactions. Retain
  existing workflow tests for suggestions and admin draft saving.
- Test exposed click and keyboard callbacks alongside internal behavior,
  including any documented cancellation or ordering. Check consistent shared
  styling across both apps and contrast/focus visibility for each palette.
- Start Storybook without either app or service credentials, review the
  relevant stories at mobile and desktop widths, and build its static output.
  Check mock success and failure states without live service calls. Confirm
  Storybook tooling and stories are absent from app production bundles.
- For links, test accessible names, destinations, native attributes and
  callbacks, including internal router navigation and external anchors. Check
  keyboard and modified-click behavior and server-rendered `href` values.
- Check public prerendered HTML and styles, hydration and a usable directory
  without the map; verify admin save and busy states and modal form association
  where affected. Run affected automated accessibility checks, manual keyboard
  and focus testing, responsive checks, contrast review, and screen-reader
  checks for new or substantially changed critical flows. Record what was
  actually checked and any gaps; jsdom tests alone do not prove accessibility.
- For the dialog, exercise opening, accessible naming, keyboard navigation,
  Escape and backdrop dismissal, busy-state dismissal prevention, saving via
  associated forms, focus containment and return to the triggering control.
  Run browser-based checks for native dialog and focus behavior.
- For filters, test combined selections, labels and grouping, admin reset, and
  public search and map-area filtering with matching list and map results.
  Check keyboard operation and responsive layout in both apps.
- Compare production client JS and CSS before and after each meaningful
  migration, including compressed transfer sizes and the public homepage's
  initially loaded assets. Inspect the built module/chunk graph to confirm an
  unused component and its exclusive dependencies are absent from a consumer
  that imports only another component; also verify required styles remain.
  Record methodology, results and any regressions. Use representative mobile
  network/device measurements when available; bundle size alone does not prove
  mobile performance.
- Before review, run `pnpm format:check`, `pnpm lint`, `pnpm typecheck`,
  `pnpm test`, `pnpm test:coverage`, and `pnpm build`, including the existing
  90% combined branch-coverage gate. Resolve failures rather than excluding
  shared source to satisfy coverage.

## Open implementation decisions

Choose exact component names and prop composition, required/error announcement
defaults, limited palette token names, event contracts, router-independent link
composition, filter and dialog APIs, and style import order against real
consumers. Choose bundle measurement tooling and any performance budget based
on measured baselines. Decide whether any field variants deserve separate
components only after testing their native semantics and layout needs. Choose
Storybook addons and an app-specific mocking approach as needs arise.
Tailwind integration and broader visual redesign are separate decisions, not
prerequisites for the first shared components.
