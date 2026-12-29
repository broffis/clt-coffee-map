# Shared UI

`@clt-coffee/ui` contains presentation components shared by both applications.
Import components from their subpaths (`@clt-coffee/ui/button` and
`@clt-coffee/ui/link`) and import the stylesheets once, through the
application's `src/entry.css`. Do not put routing, data access, authorization or
application workflows in this package.

## Styling

Styles use Tailwind CSS through `@apply`; see
[ADR 0014](../../docs/decisions/0014-tailwind-css.md). Keep semantic class
names in components, put class rules in `@layer components`, and use shared
tokens from `theme.css`. Use plain CSS when a utility would be unclear. Tests
assert class names, so check visual changes in Storybook or a browser.

Draw edges and states with box-shadow: `inset-ring` for edges (2px for input
errors) and `ring-2` for focus. State changes must not alter size or padding.
Set `border-0` on elements with a native border. Fieldsets with a legend are the
exception: use a real 1px border so the legend interrupts the line.

`base.css` restores browser defaults that Tailwind's Preflight removes. A new
element type (for example `ol` or `h6`) needs explicit styles or an entry there.

Disabled buttons and form controls use a light grey background and 25%
opacity, including controls disabled by a fieldset. This styling does not
make links non-interactive.

## Button

`Button` renders a native button. It defaults to `type="button"`; specify
`type="submit"` for form submission. It accepts native button props, event
handlers and refs, including `disabled`. The shared stylesheet owns its visual
states; app layouts may position it without replacing its component styles.

## Link

`Link` renders a native anchor and accepts native anchor props, event handlers
and refs. Set `href`, and choose `target` and `rel` explicitly when needed; it
does not change navigation behavior or open links in a new tab automatically.
For app-owned router links, apply the exported `linkClassName` to the router's
link component to retain typed routes and router behavior without nesting
anchors. The stylesheet supports `--ui-link-color` and
`--ui-link-hover-color` for palette differences.

Native anchors have no `disabled` prop. `aria-disabled` alone does not prevent
navigation or remove a link from keyboard focus.

## Text input

Import `TextInput` from `@clt-coffee/ui/text-input`. It renders a label and
native input, forwarding input props, event handlers, and refs. Supply `id` to
choose the input ID; otherwise one is generated. It works with controlled and
uncontrolled values. Setting `required` or `aria-required="true"` adds a red
asterisk beside the label. Explain the marker in the surrounding form; the required
attribute also communicates the state to assistive technology. Use `labelSuffix`
for other adjacent content.

`helpText` and `error` are optional. Their IDs are combined with any
caller-supplied `aria-describedby`; an error marks the input invalid. Errors
are not live announcements by default. Choose `errorRole="alert"` or
`errorRole="status"` only when the calling workflow needs one.

## Textarea

Import `Textarea` from `@clt-coffee/ui/textarea` for multiline text. It uses
the same label, ID, help, error, and announcement props as `TextInput`, and
forwards native textarea props, event handlers, and refs. The public suggestion
form is its current consumer; no admin textarea consumer has been identified.

## Select

Import `Select` from `@clt-coffee/ui/select`. It renders a native select with
caller-supplied `option` and `optgroup` children. It supports the same label,
required marker, help, error, and announcement props as `TextInput`, and
forwards native select props, events, and refs. The shared stylesheet provides
the dropdown decoration and restores the native appearance in forced colors.

## Checkbox

Import `Checkbox` from `@clt-coffee/ui/checkbox`. It renders a native checkbox
with a clickable `label`, and forwards native props, events, and refs. For a
control whose visible context already supplies the label, provide `aria-label`
or `aria-labelledby` instead. When an unlabeled required checkbox needs a
visible required marker, supply it in the surrounding context. Help and error
descriptions follow the other form controls. Keep related checkboxes in an
app-owned `fieldset` with a `legend`.

## Filter group

Import `FilterGroup` from `@clt-coffee/ui/filter-group`. Set `as="section"`
for a named section (supply a heading and `aria-labelledby`, or an
`aria-label`), or `as="fieldset"` with a `legend` for a native control group.
It forwards native props and refs. Compose controls, nested groups, actions,
and layout as needed; the caller owns filter state and reset behavior. The
shared stylesheet provides the container appearance, with
`--ui-filter-group-padding`, `--ui-filter-group-shadow` (the box-shadow edge;
fieldsets use a border instead),
`--ui-filter-group-radius`, and `--ui-filter-group-background` available for
app-specific presentation.

## Dialog

Import `Dialog` from `@clt-coffee/ui/dialog`. It renders a native modal
`<dialog>` named by its `title`, with an X icon button named "Close". Mount it to open and
unmount it to close; it closes before removal so the browser can return focus
to the previously focused element. `onClose` is a dismissal request from Close,
Escape or a backdrop click, so the caller decides whether to unmount. `busy`
blocks all three. Pass buttons through `actions`; the dialog has no built-in
save or form behavior. Native dialog props and refs are forwarded, and calling
`preventDefault` in `onClick`, `onKeyDown` or `onCancel` stops the matching
dismissal. Adjust size with `--ui-dialog-width` and `--ui-dialog-padding`.

## Message

`@clt-coffee/ui/message` renders status and error text as a paragraph. `tone`
is `neutral` (default), `error` or `success` and only changes the color. It
never sets a role: pass `role="status"` or `role="alert"` when the text should
be announced. Shared form fields use the error tone for their `error` text.

Each component has a directory under `src`, with its component, tests and
stories colocated as `<name>.component.tsx`, `<name>.test.tsx` and
`<name>.stories.tsx`. Component tests run with the root test suite. Application
tests cover integration and workflows rather than duplicating shared component
behavior. Export new components through their own package subpaths.

## Storybook

From the repository root, run `pnpm storybook` or `pnpm storybook:build`.
Stories live alongside their components in `packages/ui/src` and use
`.stories.tsx`; the configuration also discovers future stories in
`apps/public/stories` and `apps/admin/stories`.
Use fictional fixtures and mocks rather than live services or private data.
Storybook is for isolated review, not a replacement for application testing.
Follow the [accessibility testing guide](../../docs/accessibility-testing.md)
for automated, keyboard, and screen-reader checks.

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
