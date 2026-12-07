# Docs

All project documentation lives in this folder.

| Path | What it is |
|---|---|
| [CONTEXT.md](CONTEXT.md) | Domain glossary (the "Language" section). The only place terms are defined. |
| [specs/](specs/README.md) | Specs, one file per feature or behaviour, with the index, the approval record and the template. Work starts only from approved specs. |
| [adr/](adr/README.md) | Architecture decision records. `proposed` until the user approves them explicitly. |
| [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md) | The quality gates every implementation task must pass before it is reported as done. |

Files that stay outside this folder:

- `README.md`, in the root: what the project is and how to start it.
- `CLAUDE.md`, in the root: instructions for coding agents, plus scoped `CLAUDE.md` files next
  to the code they govern (listed in its "Layout").

When a doc is added, moved or removed, update this index and every reference to it, then run
`node .claude/scripts/check-docs.mjs`.
