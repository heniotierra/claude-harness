# Spec rules (`docs/specs/`)

How specs are written, approved, changed and cited, on top of the root `CLAUDE.md` ("Approval
gate and development method"). Loaded automatically when working in this folder. Most of it is
checked by `node .claude/scripts/check-specs.mjs`.

## Files and index

One file per spec, named `SPEC-NN-short-title.md`. Numbers are never reused. Every spec has one
row in the index, the table in `README.md` in this folder, and its status there matches the
spec's frontmatter.

## Lifecycle

| Status | Meaning | Recorded in the frontmatter |
|---|---|---|
| `draft` | Being written or reviewed. | — |
| `approved` | The user approved it. Tests and code may be written against it. | `approved: YYYY-MM-DD "<the user's words>"` |
| `implemented` | Every behaviour that is not withdrawn has a test that cites it, the main session approved the work, and QA has no open blocker or major finding (or the user skipped QA). | `implemented: YYYY-MM-DD <branch>` as well |
| `superseded` | Replaced by a newer spec. Kept for history; tests may no longer cite it. | `superseded-by: SPEC-NN` |

The approval line holds the user's own words, so the approval can be audited. Once a spec is
`implemented`, `check-specs.mjs` fails if any of its behaviours loses its test.

## Before a draft goes to the user: ready to approve

Step 2 of the development method in the root `CLAUDE.md` checks a draft against this list.

- Each behaviour is one testable statement, written "Given ..., when ..., then ...", with an
  observable result. No "should", "fast", "user-friendly" or "etc.".
- Failure paths are behaviours too: invalid input, not found, conflict, unauthorised,
  dependency down, timeout, retry.
- The edge cases from the checklists apply: `backend/CLAUDE.md` section 1,
  `frontend/CLAUDE.md` section 2. Each is a behaviour or is listed in "Out of scope".
- Limits are numbers: sizes, lengths, page sizes, timeouts, rates and service levels.
- Each backend feature has its monitoring signals and alerts (`backend/CLAUDE.md` section
  6.5), or says it needs none.
- Domain terms are glossary terms, in bold ("Conventions").
- Nothing contradicts an approved spec, an approved ADR or an invariant. If it changes one, it
  says so and links it.
- The open questions are real questions for the user, not work left for later.

## Conventions

- **Behaviour ids.** A behaviour is a list item that starts with its id: `- B-NN.n ...`, where
  `NN` is the spec's number. Ids are never reused or renumbered. Edge cases get ids too.
- **Withdrawing a behaviour.** It is never deleted. An amendment marks it
  `- B-NN.n (withdrawn by Amendment N) ...`, and tests that cite it are removed or changed.
- **Tests cite behaviours.** A test that proves a behaviour has its id in its name:
  `it("B-03.2 rejects an expired coupon", ...)`. One that proves an invariant cites its id,
  `INV-n` (`CLAUDE.md`, "Invariants"). Tests cite only behaviours of `approved` or
  `implemented` specs.
- **Commits cite specs:** "Git" in `CLAUDE.md`.
- **Bold means a glossary term.** In a spec, bold is used only for terms defined in the
  "Language" section of `docs/CONTEXT.md` (plurals allowed). Use headings, not bold, to group
  behaviours.
- **Machine-readable contract.** When a spec has an API, the contract is a file, the single
  source of it: `docs/specs/contracts/SPEC-NN.openapi.yaml` (or `.schema.json` for events and
  messages). The spec's "API contract" section links the file and does not copy it. Backend
  and frontend each have contract tests, which validate real requests and responses against
  the file and cite the behaviour ids. The validation library is a dependency and needs
  approval.

## Changing an approved spec

- **A correction that changes no behaviour** (a path, a typo, a clearer sentence): edit in
  place.
- **A change of behaviour**: add an "Amendment N" section at the end of the spec, as `draft`,
  and get it approved before building it. The approved text above it stays as it is, except
  for the `(withdrawn ...)` marks the amendment needs. New behaviours continue the numbering.
- **New behaviour found during the work**: add it as a proposed addition with its own id. It is
  not built until the user approves it by that id.
- **A replacement**: a new spec, and the old one becomes `superseded`.

## Template

A spec for a small change is a few numbered behaviours. Leave out the sections that do not
apply, and in the lightweight profile ("Profiles" in the root `CLAUDE.md`) the ones it lists.

```markdown
---
status: draft            # draft | approved | implemented | superseded
owner: backend-engineer  # one or more of backend-engineer, frontend-engineer, devops-engineer
# approved: YYYY-MM-DD "<the user's words>"
# implemented: YYYY-MM-DD <branch>
# superseded-by: SPEC-NN
---

# SPEC-NN Title

## Why

One or two sentences: the need this serves.

## Behaviours

Numbered, testable statements. Each becomes at least one test that cites its id.

- B-NN.1 Given ..., when ..., then ...

## Edge cases

Each edge case from the checklists that applies, as a behaviour, continuing the numbering.

- B-NN.2 Given an empty ..., when ..., then ...

## Examples

Concrete values for the behaviours that compute or decide something. Each row is a test case.

| Behaviour | Given | When | Then |
|---|---|---|---|
| B-NN.1 | ... | ... | ... |

## Limits and monitoring

Numbers, not adjectives: sizes, lengths, page sizes, timeouts, rates, service levels. Then the
signals this feature emits, the alerts and their thresholds, and the runbook for each alert.

## API contract (if any)

A link to `docs/specs/contracts/SPEC-NN.openapi.yaml`, and a summary of the changes in it.

## Verification

How each behaviour is proved: unit, integration, contract, end-to-end, or by QA by hand.

| Behaviour | Level |
|---|---|
| B-NN.1 | unit |

## Invariants touched

The `INV-n` ids this affects, and how they stay true.

## Decisions

What was chosen, and the alternative rejected.

## Out of scope

## Open questions
```
