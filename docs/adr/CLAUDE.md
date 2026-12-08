# ADR rules (`docs/adr/`)

How decision records are written and changed, on top of the root `CLAUDE.md` ("Approval gate and
development method"). Loaded automatically when working in this folder.

## Files and index

One file per decision, named `NNNN-short-title.md`. Status is `proposed`, then `approved` with
the date, or later `superseded` by a newer ADR. Add a row for each ADR to the index, the table
in `README.md` in this folder, and keep its status current.

## Changing a decision

An approved ADR is not rewritten. Write a new ADR that supersedes it, in whole or for one
point, and add a one-line note at the top of the old one pointing to the new one.

## Template

```markdown
---
status: proposed   # proposed | approved (YYYY-MM-DD) | superseded by NNNN
---

# NNNN. Title

## Context

What forces the decision: the requirement, the constraint, what happened.

## Decision

What is done, in the present tense.

## Alternatives rejected

Each alternative, and the reason it lost.

## Consequences

What becomes harder, what is given up, and what to revisit and when.
```
