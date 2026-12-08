# Frontend instructions (`frontend/`)

Rules for all code in `frontend/`, on top of the root `CLAUDE.md`. Sections 2 and 3 assume a
browser target. A native target (Android, iOS, desktop) gets its own scoped `CLAUDE.md`, written
when the platform is chosen (section 1).

## 0. Before implementing (always)

1. **Inspect first.** Before editing, read the code related to the change: the page, its
   modules, the API client, their tests, and the API contract in the spec.
2. **Explain how it works today, before the first edit.** Write a short explanation: which
   files, the flow (page load, fetch, render, user action), the API calls and fields used, and
   the states already handled. It goes first in your report ("Before").
3. **Change toward the goal, and keep the rest intact:**
   - **Layout**: the file and folder structure, the page structure and the navigation.
   - **Copy**: existing labels, headings, button text and messages.
   - **Design**: the existing styles, spacing, components and interaction patterns.

   If the goal truly requires changing one of these, change it on purpose and as little as
   possible, and say what changed and why in your report.

## 1. Structure

- **Before building a complex app from scratch, ask the user**, unless the requirements
  already say: the target platforms (browser, Android, iOS, macOS, Windows), the base
  framework (React, Angular, Vue, plain HTML and JS) and the design system library (Material
  UI, Chakra UI, shadcn/ui). Complex means several screens with shared state, sign-in, or
  offline or native needs. A subagent cannot ask: it stops and reports these questions. The
  answers become an ADR, and each library needs the user's approval.
- Otherwise, prefer the smallest stack that works. Keep the stack the spec chose; changing it
  is an architecture decision (an ADR).
- **A componentized design system**, unless the app is very simple (one or two screens and a
  handful of controls). Reusable components (field with its label and error message, button,
  form, toast, alert, dialog, table) live in one components folder, and pages compose them:
  no one-off inline version of something a component does, and no inline styles. Colours,
  spacing and type are tokens defined once. With a design system library, build on its
  components and extend them through it, not around it.
- **Follow SOLID**, as it applies to UI code:
  - **Single responsibility.** A component does one thing. Pages compose components and wire
    them to state; presentational components only render what they are given.
  - **Open/closed.** Extend a component through props, variants and composition (children,
    slots), not by editing it for each new use or copying it.
  - **Liskov substitution.** A wrapper or variant of a component accepts the props of the one
    it wraps and keeps its behaviour: a custom button still handles `disabled`, focus and
    keyboard activation.
  - **Interface segregation.** Props are small and specific: pass the values a component uses,
    not a whole object it reads one field from. No catch-all global store or context that
    every component depends on.
  - **Dependency inversion.** Components depend on interfaces (such as the API client)
    provided through props, context or hooks, not on concrete services they import,
    so tests can pass fakes.

  SOLID is not a reason to add an abstraction: a wrapper or interface needs a second use or a
  test that needs it.
- **One API client module.** It is the only code that calls the network. It maps the API's
  error shape into one error type the pages display, and puts a time limit on every request.
- **Pure logic in separate modules**, unit-tested (red, then green): query building, filter
  state, formatting, mapping errors to messages. Pages only wire the UI to these modules.
- Use the state names from the API.

## 2. States and forms

| State | Rule |
|---|---|
| **Loading** | Show a visible indicator while a request is in flight. Disable the submit button during a submit, so a double click sends one request. Mark stale data as reloading. |
| **Error** | Show the message, the error id when present, and a retry action where a retry can help. Never fail silently, and never show a blank page. A page that fails to load shows the error in the page, in a visible alert. Errors of a form submit or an action follow "Forms and validation" below. |
| **Empty** | An explicit message for an empty list, or a filter with no matches. |
| **Not found** | An unknown id shows a "not found" state with a link back to the list. |
| **Success** | Confirm what happened and show where to go next. |

Every message says what happened and what the user can do next.

### Forms and validation

- **Validate on the client with the API contract's rules** (required, length, format, range),
  in a pure module, unit-tested. The server stays the authority: a validation error it returns
  for a field is shown on that field.
- **When:** a field is validated when it loses focus and on submit, never before the user has
  touched it. Once it shows an error, it is validated again as the user types, so the message
  disappears as soon as the value is fixed.
- **Field messages show directly below their field.** The message says what is wrong and how
  to fix it ("Enter a date after today"), not only "Invalid". The field is marked invalid
  (`aria-invalid`, and a cue that is not colour alone) and linked to its message
  (`aria-describedby`).
- **The form submits only when it has no validation errors.** The submit button is disabled
  while any field is invalid, including required fields not filled in yet. Because a disabled
  button does not say why, a short hint next to it says what is left ("Fill in 2 required
  fields"), and required fields are marked. Submitting another way (Enter in a field) is
  blocked too: it shows every message and moves focus to the first invalid field.
- **Submit and action errors** (network failure, or an API error not tied to a field) show as
  a toast when the app has a toast component, or otherwise as an alert at the top of the form.
  Error toasts stay until the user dismisses them and are announced to screen readers
  (`role="alert"`).
- **Never lose the user's input** on an error. A failed submit keeps every value as entered.

## 3. Responsive: mobile and desktop, no horizontal overflow

- **Mobile-first, unless the requirements or a spec say otherwise.** Base styles are for the
  narrowest screen; wider layouts are added with `min-width` media or container queries, never
  by overriding a desktop layout with `max-width` queries.
- **Desktop is supported too, not a stretched phone layout.** On wide screens (from about
  1024 px), use the width: multiple columns, side navigation, fuller tables. Cap the width of
  text content so lines stay readable, and support hover and keyboard as well as touch.
- It must work from **320 px** wide to desktop. Test at 320, 375, 768 and 1280 px.
- **No horizontal page overflow at any width.**
  - Wide tables scroll inside their own container, or reflow to stacked rows.
  - Long values wrap (`overflow-wrap: anywhere`).
  - No fixed widths wider than the viewport. Use `max-width: 100%` on media and inputs.
  - Every page has the viewport meta tag.
- Forms and filters stack vertically on narrow screens. Touch targets are at least 44 px high.
- Keep it accessible: real labels for inputs, buttons for actions, live regions on the alert
  and the loading status, and visible focus.

## 4. Security (always)

- **Render data as text only.** Never insert data as HTML. No `eval`, no inline event handlers
  built from data.
- Build URLs with the platform's URL tools, never by concatenating raw input.
- Never log personal data to the console.

## 5. Report when done

Return, in this order:

0. **Before:** how the related code worked before your change, as you wrote it before editing.
1. **Done:** behaviours implemented, each with the test that covers it and the failure seen
   before the code existed, including the edge cases of sections 2 and 3. The changed files,
   one line each.
2. **Review requests:** each change the reviewer asked for, done or refused, with a one-line
   reason. Write "none" if there were none.
3. **Check:** the result of the check command (pass, or the exact failure).
4. **Spec gaps and open questions:** anything you could not decide.
5. **Needs from others:** API gaps, shared-file changes and dependency requests (the package,
   the version, why, and the alternative without it).
6. **Not verified:** what is not handled or not tested, browser assumptions, and anything that
   depends on a contract still being built.
