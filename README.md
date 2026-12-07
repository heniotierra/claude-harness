# Claude Code harness

A starting set of rules, guards and document templates for building a project with Claude Code:
spec first, then test first, with explicit approval before work starts, and technical guards
where a written rule is not enough.

It was extracted from a delivery-dispatch project and made generic. Nothing in it names that
project.

## What is in it

| Path | What it is |
|---|---|
| `CLAUDE.md` | The root rules. Its "Project" section is the only part to fill in. |
| `backend/CLAUDE.md` | Backend rules: layers, SOLID, where each pattern fits, errors, logs, redaction. |
| `frontend/CLAUDE.md` | Frontend rules: states every screen handles, responsive layout, safe rendering, the report format. |
| `infra/CLAUDE.md` | Infrastructure rules: CI/CD, containers, secrets by name, infrastructure as code, the report format. |
| `.claude/settings.json` | Permission deny rules for secret files and for the guard itself, and the two hooks. |
| `.claude/hooks/guard-secrets.mjs` | Blocks shell commands that read secret files or dump the environment. |
| `.claude/hooks/guard-dependencies.mjs` | Asks you before a dependency is added; refuses it for subagents. |
| `.claude/agents/` | Four subagents, `backend-engineer`, `frontend-engineer`, `devops-engineer` and `qa-engineer`, with their ownership and report format. |
| `.claude/scripts/check-docs.mjs` | Finds broken links and cited paths that do not exist. |
| `.mcp.json` | The Playwright MCP server, the browser the `qa-engineer` drives. |
| `.claude/tests/harness.test.mjs` | Tests for the hooks and the docs checker. No dependencies. |
| `docs/` | The docs index, the glossary template, the spec and ADR templates, and the definition of done. |

## How to use it

1. Copy the contents of this folder into the root of your repository, including `.claude/`.
   If the repository already has a `CLAUDE.md` or a `.claude/settings.json`, merge by hand.
2. Fill in the "Project" section of `CLAUDE.md`, and replace every `<<...>>` in `CLAUDE.md` and
   `docs/CONTEXT.md`. To list what is left: `rg -n '<<' CLAUDE.md docs`.
3. Rename or delete `backend/CLAUDE.md`, `frontend/CLAUDE.md` and `infra/CLAUDE.md` to match your folders. If you do,
   update the paths in `CLAUDE.md`, `docs/README.md` and the agent files.
4. Check that it works:

   ```bash
   node --test .claude/tests/harness.test.mjs   # the hooks and the docs checker
   node .claude/scripts/check-docs.mjs          # the docs point at things that exist
   ```

5. Start a new Claude Code session in the repository, so the settings and hooks are loaded.

The hooks need Node.js 20 or newer and nothing else. They work in a project of any language.

## The rules, in one page

- **Approval gate, sized to the change.** Mechanical changes need nothing beforehand. A change
  of behaviour needs an approved spec. An architectural change needs an approved spec and an
  approved ADR. Approval comes from your own message and is recorded in the document.
- **Spec first, then test first.** Behaviours are numbered in a spec. Each is built from a
  test that was seen to fail.
- **Secrets are never read.** Not `.env` files, not keys, not the environment, even on request.
- **Dependencies need your approval.**
- **One glossary.** Domain terms are defined in `docs/CONTEXT.md` and used everywhere.
- **Meaningful names.** No `tmp`, `data`, `res` or single letters.
- **Delegation with ownership.** The main session plans, reviews and integrates. Subagents own
  a slice each and report in a fixed format. An agent may refuse a change, with reasons.
- **Evidence before "done".** The check command is run and its real output reported, against
  `docs/DEFINITION_OF_DONE.md`.

## What was improved over the source project

| Change | Why |
|---|---|
| The approval gate has three sizes instead of "every change needs a spec and an ADR". | In the source project, fixing a broken link formally needed a spec. The gate now costs in proportion to the risk. |
| Small changes are done by the main session; delegation is for bounded slices. | The source had two rules that disagreed: "the main session writes no code" and "delegate only when it helps". |
| The suggestion files and their stop hook are gone. Review is a message to the agent, who makes the change or refuses with reasons. | The user removed that process from the source project. The right to refuse is kept. |
| Rules live in `CLAUDE.md` files only. | The source had `AGENTS.md` and `CLAUDE.md` side by side, and the references drifted when one was removed. |
| `check-docs.mjs` is new, and is part of the definition of done. | The source project ended up with links and paths pointing at deleted files. This finds them in a second. |
| The secrets guard also covers private keys and credential files (`*.pem`, `id_rsa`, `credentials.json`, `.npmrc`, `.aws/credentials` and others). | The source covered `.env` only. |
| The secrets guard's message says what to do on a false positive. | The guard matches text, so a harmless command that mentions a protected path can be blocked. The instruction is to use the file tools, not to rephrase. |
| The dependency guard runs in the main session too, where it **asks** you. For subagents it still **denies**. | In the source it covered only the subagents. |
| The dependency guard also knows `pip`, `uv`, `poetry`, `cargo` and `go get`. | So the harness is not tied to npm. |
| The hook tests use `node:test`. | No test framework needed to check the harness. |
| New rules: check for a diverged remote before pushing; the working tree can change while the agent works; one source for each rule. | Each one is something that went wrong, or nearly did, in the source project. |
| No model is pinned. | The source pinned subagents to Haiku by an ADR. That is a cost decision for each project. To pin one, add `model:` to an agent file's frontmatter and record why in an ADR. |

## Limits to know about

- The shell guards are patterns. They stop accidents and plain requests, not a deliberately
  obfuscated command. An OS sandbox is the stronger control (see "Secrets" in `CLAUDE.md`).
- The dependency guard reads `package.json` edits only. For other ecosystems it catches the
  install command, not a hand edit of the manifest.
- `check-docs.mjs` checks that targets exist, not that what a doc says about them is true.
- The backend and frontend rules assume a layered service and a web app. Cut what does not
  apply instead of leaving rules nobody follows.
