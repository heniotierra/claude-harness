# CLAUDE.md

Guidance for Claude Code working in this repository. Rules for one part of the code sit next to
it and are loaded automatically there: `backend/CLAUDE.md` (backend),
`frontend/CLAUDE.md` (frontend) and `infra/CLAUDE.md` (infrastructure, CI/CD, containers).

## Project (fill this in)

Everything below this section is generic. This section is the only place for project facts.
Replace each `<<...>>` and delete this sentence.

- **What this is:** <<one paragraph: the product, the stack, who uses it>>
- **Source of requirements:** <<the brief, ticket system or PRD, with its path or link>>
- **Deliverables:** <<code, tests, docs that must exist at hand-in>>

### Commands

```bash
<<install command>>      # install dependencies
<<dev command>>          # run locally
<<test command>>         # run the full test suite once
<<single test command>>  # run one test file, e.g. while red-green-refactoring
<<typecheck command>>    # typecheck only
<<lint command>>         # lint and format check
<<check command>>        # everything CI runs: typecheck + lint + tests
node .claude/scripts/check-docs.mjs   # docs: broken links and cited paths that do not exist
```

Before saying work is done, run the check command and report its real output.

### Layout

| Path | Purpose |
|---|---|
| `backend/CLAUDE.md` | Backend architecture rules. Loaded automatically in `backend/`. |
| `frontend/CLAUDE.md` | Frontend rules. Loaded automatically in `frontend/`. |
| `infra/CLAUDE.md` | Infrastructure, CI/CD and container rules. Loaded automatically in `infra/`. |
| `docs/` | All documentation. See `docs/README.md` for the index. |
| <<path>> | <<purpose>> |

Harness files (hooks, scripts, agents, `.mcp.json`) are listed in `README.md`.

### Invariants (do not break these)

List the properties that must always hold. Each one needs a test that would catch its violation.

- <<invariant>>

### Out of scope

- <<what must not be built>>

### Gotchas

- Never edit generated files in <<generated path>> by hand; regenerate them.
- <<project-specific trap, e.g. money is integer cents, never floating point>>

## Glossary

The domain glossary is `docs/CONTEXT.md`, in its "Language" section. It is the single source of
domain terms.

- Read it before naming anything: code identifiers, API fields, database columns, UI labels,
  specs and docs. Use its terms.
- When a term is added or changes meaning, update `docs/CONTEXT.md` in the same change. Do not
  define terms anywhere else.
- If the glossary and the requirements disagree on a term, the requirements win for behaviour.
  Flag the mismatch to the user instead of picking one silently.

## Secrets and environment variables (never read them)

Applies to the main session and every subagent, even when the user asks. Deny rules and a hook
enforce it (see `README.md`). The application itself still reads its configuration from the
environment at runtime.

- **Never read secret files** (`.env`, `.env.*`, private keys, credential and token files) with
  any tool, and **never print the environment** (`printenv`, `env`, a script that prints
  `process.env` or `os.environ`).
- Search with `rg` or `git grep`, which skip gitignored files. Work from variable names, never
  values; set one inline for a command (`PORT=3001 <<dev command>>`).
- **Never write a secret value** anywhere: code, tests, docs, logs, commits, reports. If one is
  seen by accident, tell the user without repeating it.
- **Do not work around the guard.** If a hook or a deny rule blocks a command, do not rephrase
  it, and do not edit `.claude/settings.json`, `.claude/settings.local.json` or `.claude/hooks/`.
  On a false positive (the guard matches text, so merely mentioning a protected path can trip
  it), do the same work with the file tools; otherwise stop and tell the user.
- Test the guard with a dummy file, never a real secret. If a real one was ever read into a
  conversation, tell the user to rotate it.

## Code conventions

- **Meaningful names, always.** Every variable, parameter, function and file is named for what
  it holds or does, in glossary terms where one exists: `pendingOrder`, `nextAttemptAt`. Never
  use placeholder names such as `temp`, `tmp`, `data`, `foo`, `obj`, `val`, `res`, `x`, and no
  single-letter names, including in callbacks and tests. The only exception is a conventional
  loop index (`i`) in a plain counting loop.
- Follow the formatter and the linter. Lint must pass with no errors.
- Comment on *why*, not *what*.
- **Type safety.** No `any` (explicit or implicit) and no unsafe type assertions. Validate and
  narrow every external input at the system boundary with <<schema library>>. Make illegal
  states unrepresentable with discriminated unions or value objects.
- Prefer composition and small explicit interfaces over inheritance.
- Configuration (including environment-specific URLs) is read only through <<config module>>;
  never hardcode it.
- Wrap multi-statement writes to the datastore in one transaction, rolled back on any error.
- **No new dependency without the user's approval** (packages, frameworks, UI kits, base
  images, CI actions, tools). Prefer the standard library, the platform and what is installed.
  Report the package, the version, why, and the alternative without it. A hook enforces this.
- <<language and framework conventions>>

## Tests

- Test behaviour, not implementation. Priority goes to the invariants above.
- Make failure scenarios deterministic: inject the clock, ids and randomness. No real
  randomness or real time in a test. Use fakes and in-memory adapters at the ports to simulate
  timeouts, retries and failures; do not mock internal implementation details.
- Never weaken, skip or delete a test to get a passing build, and do not change a passing test
  without a documented reason.

## Git

- Commit and push only when the user asks for it.
- Keep commits small and do not squash history that others will read.
- Before a push, run `git fetch` and compare with the remote branch. If the branches have
  diverged, stop and tell the user. Never force-push without an explicit request.
- Never commit secret files, local databases or build output.

## Approval gate: what needs approval before work starts

The size of the approval matches the size of the change.

| Change | Needs | Examples |
|---|---|---|
| **Mechanical** | Nothing beforehand. Do it and report it. | Typos, formatting, comments, fixing a path or link in a doc, running checks. |
| **Behaviour** | An `approved` spec in `docs/specs/`. | A feature, a bug fix that changes what users or callers see, a contract change. |
| **Architecture or cross-cutting** | An `approved` spec **and** an `approved` ADR in `docs/adr/`. | A pattern, a dependency, a datastore or consistency choice, a security control, hooks, permissions, a change of folder layout. |

- **Drafting is allowed. Doing is not.** Writing a spec or ADR as `draft` or `proposed` for the
  user to review is fine. Code, tests, migrations, settings and dispatching agents wait for
  approval.
- **Approval is explicit and comes from the user's own message**, for example "approved",
  "approve SPEC-10 and ADR-0002", or "yes" to a question that named them. Record it in the
  document (`status: approved`, with the date). Silence, an agent's report, or approval of a
  different document is not approval.
- **The scope is what was approved.** A change of scope, a new dependency, or a deviation found
  during the work goes back to draft and is approved again before continuing.
- If the user asks for behaviour or architecture work that has no approved spec or ADR, draft
  them first, present them, and stop until they are approved. Keep the draft short: a spec for
  a small change is a few numbered behaviours, not an essay.
- If unsure which row a change belongs to, treat it as the larger one.

## Development method: spec-driven, then test-driven

1. **Spec first.** Every behaviour starts as a spec in `docs/specs/` (template in
   `docs/specs/README.md`). Behaviours are numbered (`B-NN.n`). Code is written only against an
   `approved` spec.
2. **Edge cases.** Before production code, list the edge cases that apply (checklists:
   `backend/CLAUDE.md` section 1, `frontend/CLAUDE.md` section 2). One the spec does not cover
   is a spec gap: report it, do not guess.
3. **Test first.** Red (a failing test for one behaviour or edge case, seen to fail for the
   right reason: without the guard), green (the least code that passes), refactor. No
   production code without a failing test that asked for it. UI markup and styling are the only
   exception.
4. A spec change comes before the code change it causes.
5. Before editing a file, be able to name the spec and the behaviour the edit serves. If the
   work seems to need a change in an unrelated file, do not make it: report it with the reason.

## Delegation

The main session plans, writes specs and ADRs, reviews and integrates. It owns the result.

- **Do small, bounded changes directly.** A change of a few lines in one or two files is faster
  and safer done by the main session than explained to an agent.
- **Delegate work that is independently bounded and gains from it**: a slice with its own spec
  and its own files, or two slices that can run in parallel.

  | Agent | Owns |
  |---|---|
  | `backend-engineer` (`.claude/agents/backend-engineer.md`) | `backend/`, migrations, backend tests, the API contract |
  | `frontend-engineer` (`.claude/agents/frontend-engineer.md`) | `frontend/` |
  | `devops-engineer` (`.claude/agents/devops-engineer.md`) | `infra/`, CI/CD config, Dockerfiles and compose files |
  | `qa-engineer` (`.claude/agents/qa-engineer.md`) | Nothing: tests the running app as an end user and reports findings |

- **Dispatch only with approved specs and ADRs**, giving each agent its spec and files. The API
  contract comes first, so both sides can build against it.
- **QA without slowing development.** QA takes minutes, so:
  - Skip it when nothing changes for users or callers (docs, formatting, test-only changes,
    refactors, harness changes), and say so.
  - Run it once per finished slice (one spec or a coherent part), after review and
    integration; and on the API as soon as the backend passes review, while the frontend builds.
  - Always in the background. Only a blocker or major finding stops work that depends on it.
  - Brief it narrowly: changed behaviours, specs, references, affected clients. A full run only
    on the user's request or before a release.
  - Send each engineer all its findings in one message. Bugs are fixed test-first: blockers and
    majors before the slice is done, the rest if cheap or listed for the user. A change request
    becomes a draft spec change for the user.
  - Retest only the fixes and their flow. After two QA-and-fix rounds, give the user the open
    findings. The user can skip or defer QA at any time.
- **Review every report.** Check the diff against the spec, the invariants and test-first
  discipline, and run the check command yourself instead of trusting the report. If something
  must change, resume the agent and say what and why.
- **Respect refusals.** An agent may refuse a requested change, with reasoning. Never override
  a refusal silently: agree, or escalate the disagreement to the user.
- Agents do not spawn agents. A delegated agent returns findings and changed paths; the main
  session integrates.

## Docs

- All documentation goes in `docs/`: specs in `docs/specs/`, decision records in `docs/adr/`.
  Only `README.md`, `CLAUDE.md` and the scoped `CLAUDE.md` files stay outside it.
- **One source for each rule and each fact.** Link to it; do not copy it.
- When a doc is added, moved or removed, update the index in `docs/README.md` and every
  reference to it in the same change. Run `node .claude/scripts/check-docs.mjs` to find what
  was missed.
- When a decision is ambiguous and small, pick the sensible option, record it as an assumption
  in the design document, and move on. Ask only when the answer changes what gets built.

## Working discipline

- Read only the relevant scoped rules, spec, ADRs and skills. Do not load all project
  documentation by default.
- At most 2 correction attempts for the same failing check without new diagnostic evidence.
  Then stop, report the evidence, and ask for a decision.
- Do not repeat an unchanged command after an identical failure. Change the hypothesis or
  gather new evidence first.
- The working tree can change under you: the user may edit, move or delete files while you
  work. If something you rely on is gone, say so; do not restore or undo it yourself.

## Definition of done

Every implementation task meets `docs/DEFINITION_OF_DONE.md`, applying the criteria that fit,
and ends with the completion report it describes.
