# Frontend instructions (`frontend/`)

Rules for all code in `frontend/`, on top of the root `CLAUDE.md`. If a rule here conflicts
with the requirements or an approved spec, the requirements and the spec win. Raise the
conflict in your report.

## 0. Before implementing (always)

1. **Inspect first.** Before editing, read the code related to the change: the page, its
   modules, the API client, their tests, and the API contract in the spec. Do not edit a file
   you have not read.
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

- Keep the stack the spec chose. Changing it is an architecture decision (an ADR).
- **One API client module.** It is the only code that calls the network. It maps the API's
  error shape into one error type the pages display, and puts a time limit on every request.
- **Pure logic in separate modules**, unit-tested (red, then green): query building, filter
  state, formatting, mapping errors to messages. Pages only wire the UI to these modules.
- Use the state names from the API.

## 2. States: every screen handles all of them

| State | Rule |
|---|---|
| **Loading** | Show a visible indicator while a request is in flight. Disable the submit button during a submit, so a double click sends one request. Mark stale data as reloading. |
| **Error** | Show network failures and API errors in a visible alert: the message, the error id when present, and a retry action where a retry can help. Never fail silently, and never show a blank page. Validation errors point at the field. |
| **Empty** | An explicit message for an empty list, or a filter with no matches. |
| **Not found** | An unknown id shows a "not found" state with a link back to the list. |
| **Success** | Confirm what happened and show where to go next. |

Every message says what happened and what the user can do next.

## 3. Responsive: mobile and desktop, no horizontal overflow

- It must work from **320 px** wide to desktop. Test at 320, 375, 768 and 1280 px.
- **No horizontal page overflow at any width.**
  - Wide tables scroll inside their own container, or reflow to stacked rows.
  - Long values wrap (`overflow-wrap: anywhere`).
  - No fixed widths wider than the viewport. Use `max-width: 100%` on media and inputs.
  - Every page has the viewport meta tag.
- Forms and filters stack vertically on narrow screens. Touch targets are at least 44 px high.
- Keep it accessible: real labels for inputs, buttons for actions, live regions on the alert
  and the loading status, and visible focus.

## 4. Security

- **Render data as text only.** Never insert data as HTML. No `eval`, no inline event handlers
  built from data.
- Build URLs with the platform's URL tools, never by concatenating raw input.
- Never log personal data to the console.

## 5. Report when done

Return, in this order:

0. **Before:** how the related code worked before your change, as you wrote it before editing.
1. **Changed files:** every file created, modified or deleted, with one line each.
2. **Edge cases handled:** for example loading, error, empty, not found, double submit, long
   values at 320 px, invalid input in the URL, and the API unreachable.
3. **Remaining risks:** what is not handled or not tested, browser assumptions, and anything
   that depends on a contract still being built.
4. **Review requests:** each change the reviewer asked for, done or refused, with a one-line
   reason. Write "none" if there were none.
5. **Check:** the result of the check command.
6. **Needs from others:** API gaps, shared-file changes and dependency requests (the package,
   the version, why, and the alternative without it).
