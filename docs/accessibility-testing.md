# Accessibility testing

Use this guide when adding or migrating a shared component. The goal is to
find and fix accessibility problems, not to claim that automated checks prove
WCAG 2.2 AA conformance. See the [component plan](shared-component-plan.md)
for the current migration checklist.

## Prepare

1. Run `pnpm storybook` from the repository root and open
   http://127.0.0.1:6006. Stories use fictional data and need no app server,
   credentials, or live services.
2. Test each relevant story and state, including disabled, focused, error,
   loading, or expanded states when applicable. Check narrow and wide
   viewports. Test affected application flows separately: an isolated story
   cannot reveal issues caused by surrounding markup or application styles.
3. Use local, synthetic data for private admin flows. Do not send private
   records or credentials to a third-party accessibility service.

## Automated checks

In Chrome, open a story's **Canvas** by itself so the scan covers the component
rather than only the Storybook navigation. For example:

- http://127.0.0.1:6006/iframe.html?id=button--default&viewMode=story
- http://127.0.0.1:6006/iframe.html?id=link--default&viewMode=story

Run an accessibility scan using Chrome DevTools Lighthouse or an axe DevTools
browser extension. Scan the relevant state and repeat with application pages
where the component is used. Review violations and items requiring manual
review; zero violations is not a pass for items the tool could not evaluate.
Inspect the browser accessibility tree for the expected role, accessible name,
and relevant state.

Check text contrast against its actual background (normally at least 4.5:1 for
normal text), and check visible control boundaries and focus indicators against
adjacent colors (normally at least 3:1). Include hover and focus states and
each supported app palette. Background images, gradients, transparency, and
user-configured colors can require manual contrast review.

## Keyboard and screen reader

In a real browser, without using the mouse:

1. Tab to each control and Shift+Tab back. Confirm a visible, unobscured focus
   indicator and a sensible focus order. Disabled controls must not be activated.
2. For buttons, check Enter and Space, the disabled state, and form submission
   where applicable. For links, check Enter, the destination, and modified-click
   behavior. Confirm real links remain links, not buttons.
3. Check layout and focus at narrow and wide viewport widths, then repeat in
   affected application flows. Do not submit real suggestions or edit live data
   just to test a component.

`Button` supports the native `disabled` attribute. `Link` renders an anchor,
which has no native disabled attribute: `aria-disabled` alone communicates a
state but does not prevent navigation or remove the link from the tab order.
Do not treat it as a disabled link without an explicitly designed interaction.

For new or substantially changed critical flows, also test with a screen
reader, such as VoiceOver on macOS. Navigate to the control, confirm its name,
role and state are announced, and exercise the relevant action. Record the
browser, screen reader, version, tested flow, and results.

In the Link stories, the example click handler prevents navigation; verify the
rendered destination and use a safe application fixture when testing actual
navigation. New-tab links should be reviewed in context.

## Record results

In the tracking issue or component plan, record the date, component states,
viewport sizes, application contexts, browser and scan tool versions, results,
and anything not checked. Fix findings and repeat affected checks. Only mark
the component checklist's accessibility column complete when the applicable
automated and manual checks have been performed; keep untested checks visible.
