# Claude Code harness

A starting set of rules, guards and document templates for building a project with Claude Code:
spec first, then test first, with explicit approval before work starts, and technical guards
where a written rule is not enough.

## What is in it

| Path | What it is |
|---|---|
| `CLAUDE.md` | The root rules. Its "Project" section is the only part to fill in. |
| `backend/CLAUDE.md` | Backend rules: layers, SOLID, queues and events, quality rules, errors, logs, redaction, monitoring. |
| `frontend/CLAUDE.md` | Frontend rules: stack questions, SOLID, design system, states, forms and validation, mobile-first layout, safe rendering, the report format. |
| `infra/CLAUDE.md` | Infrastructure rules: CI/CD, containers, secrets by name, infrastructure as code, the report format. |
| `.claude/settings.json` | Permission deny rules for secret files and for the guard itself, and the two hooks. |
| `.claude/hooks/guard-secrets.mjs` | Blocks shell commands that read secret files or dump the environment. |
| `.claude/hooks/guard-dependencies.mjs` | Asks you before a dependency is added; refuses it for subagents. |
| `.claude/skills/tdd/` | The red-green-refactor cycle. Preloaded by `backend-engineer` and `frontend-engineer` (`skills:` in their frontmatter). |
| `.claude/agents/` | Five subagents, `backend-engineer`, `frontend-engineer`, `devops-engineer`, `qa-engineer` and `spec-reviewer`, with their ownership and report format. |
| `.claude/scripts/check-docs.mjs` | Finds broken links and cited paths that do not exist. |
| `.claude/scripts/check-specs.mjs` | Checks that specs, their index, the glossary and the tests agree (list at the top of the file). |
| `.claude/scripts/check-commit-message.mjs`, `.githooks/commit-msg` | Refuses a commit to governed code that names no approved spec (full profile). |
| `.claude/scripts/run-pre-commit-checks.mjs`, `.githooks/pre-commit` | Refuses a commit unless lint, typecheck, build and unit tests pass: the `(pre-commit)` commands in `CLAUDE.md`, "Commands". |
| `.claude/scripts/repository-rules.mjs` | The governed folders, the profile and the pre-commit commands, for the git checks. |
| `.claude/scripts/spec-model.mjs` | Parses specs, glossary, invariants and test citations for both checks. |
| `.mcp.json` | The Playwright MCP server, the browser the `qa-engineer` drives. |
| `.claude/tests/` | Tests for the hooks and the checks. No dependencies. |
| `docs/` | The docs index, the glossary template, the definition of done, and the spec and ADR indexes, with their rules and templates in scoped `CLAUDE.md` files. |

## How to use it

1. Copy the contents of this folder into the root of your repository, including `.claude/`.
   If the repository already has a `CLAUDE.md` or a `.claude/settings.json`, merge by hand.
2. Fill in the "Project" section of `CLAUDE.md`, and replace every `<<...>>` in `CLAUDE.md` and
   `docs/CONTEXT.md`. To list what is left: `rg -n '<<' CLAUDE.md docs`.
3. Rename or delete `backend/CLAUDE.md`, `frontend/CLAUDE.md` and `infra/CLAUDE.md` to match
   your folders. If you do, update every reference (`rg -n 'backend/|frontend/|infra/'`) and
   `GOVERNED_PATH_PREFIXES` in `.claude/scripts/repository-rules.mjs`.
4. If your tests are not named like `*.test.*`, `*_test.*`, `test_*`, `*Test.*` or kept in a
   `tests/` folder, adjust `TEST_FILE` in `.claude/scripts/spec-model.mjs`.
5. Choose a profile in the "Project" section of `CLAUDE.md`, and turn on the git hooks once
   per clone: `git config core.hooksPath .githooks`.
6. Check that it works:

   ```bash
   node --test .claude/tests/*.test.mjs         # the hooks and the checks
   node .claude/scripts/check-docs.mjs          # the docs point at things that exist
   node .claude/scripts/check-specs.mjs         # specs, glossary and tests agree
   ```

7. Start a new Claude Code session in the repository, so the settings and hooks are loaded.

The hooks need Node.js 20 or newer and nothing else. They work in a project of any language.

## Where the rules are

In `CLAUDE.md` and the scoped `CLAUDE.md` files, which Claude Code loads automatically, and in
the agent files. This README is for people: what is here, how to set it up, and
its limits. Where a new instruction goes: "Docs" in `CLAUDE.md`.

## Limits to know about

- The shell guards are patterns. They stop accidents and plain requests, not a deliberately
  obfuscated command. An OS sandbox is the stronger control.
- The dependency guard reads `package.json` edits only. For other ecosystems it catches the
  install command, not a hand edit of the manifest.
- `check-docs.mjs` checks that targets exist, not that what a doc says about them is true.
- `check-specs.mjs` checks that a test *cites* a behaviour, not that it proves it, and sees
  only bold terms.
- The git hooks can be skipped with `--no-verify`, which the rules forbid Claude to use. To
  enforce them, run the same checks in CI as well. The pre-commit hook skips a command that is
  still a `<<...>>` placeholder, and names it.
- Claude Code preloads an agent's skills only when the project folder is trusted. The main
  session loads the `tdd` skill at its own discretion; root step 6 states the rule itself.
- The rules are defaults, except those marked (always). The backend rules assume an HTTP
  service with a transactional datastore, and the frontend layout rules a browser target; each
  file says so at the top. Override in the "Project" section, or cut what does not apply.
