# Specs

The index, approval record and template for specs. When a spec is needed and how it is
approved: "Approval gate" and "Development method" in `CLAUDE.md`.

## Index

One file per spec, named `SPEC-NN-short-title.md`. Numbers are never reused.

| Spec | Topic | Owner | Status |
|---|---|---|---|
| <<SPEC-01>> | <<topic>> | <<backend, frontend or both>> | <<draft or approved>> |

## Approval record

One line per approval, with the date and the user's words.

- <<YYYY-MM-DD: SPEC-01 approved ("approve SPEC-01").>>

## Changing an approved spec

- **A correction that changes no behaviour** (a path, a typo, a clearer sentence): edit in
  place.
- **A change of behaviour**: add an "Amendment N" section at the end of the spec, as `draft`,
  and get it approved before building it. The approved text above it stays as it is.
- **New behaviour found during the work**: add it as a proposed addition with its own id. It is
  not built until the user approves it by that id.

## Template

A spec for a small change is a few numbered behaviours. Leave out the sections that do not
apply.

```markdown
---
status: draft          # draft | approved. Approved by the user on YYYY-MM-DD: "<their words>".
owner: backend-engineer # backend-engineer | frontend-engineer | both
---

# SPEC-NN Title

## Why

One or two sentences: the need this serves.

## Behaviours

Numbered, testable statements. Each becomes at least one test.

- B-NN.1 Given ..., when ..., then ...

## API contract (if any)

Method, path, request body, response body, status codes and error format.

## Invariants touched

Which invariants in `CLAUDE.md` this affects, and how they stay true.

## Decisions

What was chosen, and the alternative rejected.

## Out of scope

## Open questions
```
