# Definition of Done (DoD)

A task is DONE only when all applicable criteria below are satisfied. The rules they check are
in `CLAUDE.md` and the scoped `CLAUDE.md` files; this is the gate, not a second copy.

## 1. Implementation
- Meets the behaviours of the approved spec, and only those (no unrelated changes).
- No TODO, placeholder, mock, or hardcoded production behavior unless explicitly approved.
- No duplicated business logic.

## 2. Testing
- Unit tests cover new or modified business logic; integration tests cover affected component
  boundaries; regression tests cover relevant existing behavior.
- Tests cover success, failure, and the edge cases listed for the task.

## 3. Validation
- The check command passes.
- The build succeeds.
- `check-docs.mjs` and `check-specs.mjs` report no problems.
- Database migrations are validated when applicable.
- API contracts and backward compatibility are verified when applicable: the contract file
  in `docs/specs/contracts/` matches the code, and contract tests pass on both sides. <!-- check-docs:ignore -->
- The metrics and alerts the spec lists under "Limits and monitoring" exist and are tested
  (`backend/CLAUDE.md` sections 6.5 and 6.6).

## 4. Security & Reliability
- Input validation, authentication, authorization and tenant isolation hold where applicable.
- External dependencies have timeouts and error handling.
- Logs carry diagnostic context and no sensitive data.
- No known critical or high-severity security issue introduced.

## 5. Documentation
- The spec is set to `implemented` ("Lifecycle" in `docs/specs/CLAUDE.md`).
- Docs, API specs and schemas are updated where behavior, APIs, architecture, configuration
  or operations changed. New environment variables are documented by name.

## 6. Delivery
- No temporary files, debugging code, or accidental artifacts.
- Remaining limitations and known issues are explicitly reported.

## 7. Completion Report

Before declaring DONE, report the following. An engineer's report format (its scoped
`CLAUDE.md`) already covers it.
- What was implemented, and the files changed.
- Each validation command executed, and its result.
- Known limitations, outstanding issues, and any change to running instructions.

## Enforcement Rules

1. Never claim a check passed unless it was actually executed.
2. Never claim DONE when a mandatory criterion fails, and never silently skip a validation step.
3. If validation cannot run, explain why and report BLOCKED or PARTIALLY DONE.
4. Distinguish verified facts from assumptions.

## Status Definitions

- DONE: All applicable criteria pass.
- PARTIALLY DONE: Implementation exists, but one or more criteria remain.
- BLOCKED: Progress depends on an unresolved external dependency or decision.
- FAILED: Implementation or validation demonstrates that requirements are not satisfied.
