# Architecture decision records

One file per decision, named `NNNN-short-title.md`. Status is `proposed`, then `approved` with
the date, or later `superseded` by a newer ADR. When an ADR is needed and how it is approved:
"Approval gate" in `CLAUDE.md`.

| ADR | Decision | Status |
|---|---|---|
| <<0001>> | <<decision>> | <<proposed or approved (YYYY-MM-DD)>> |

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
