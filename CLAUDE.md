# CLAUDE.md

Guidance for Claude Code in this repository. Rules for one part of the code sit next to it, in
the scoped `CLAUDE.md` files listed in "Layout", and load automatically there.

**How strong a rule is.** Every rule in these files is a default: follow it unless the
"Project" section, the requirements or an approved spec say otherwise, and then follow them
and raise the conflict. A rule marked **(always)** is never relaxed: not by a project, a
profile or a request.

## Project (fill this in)

Everything below this section is generic. This section is the only place for project facts.
Replace each `<<...>>` and delete this sentence.

- **What this is:** <<one paragraph: the product, the stack, who uses it>>
- **Source of requirements:** <<the brief, ticket system or PRD, with its path or link>>
- **Deliverables:** <<code, tests, docs that must exist at hand-in>>
- **Profile:** <<full or lightweight>> (see "Profiles").

### Commands

```bash
<<install command>>      # install dependencies
<<dev command>>          # run locally
<<test command>>         # run the full test suite once
<<single test command>>  # run one test file, e.g. while red-green-refactoring
<<e2e test command>>     # run the end-to-end tests against a running app (gates production deploys)
<<lint command>>         # lint and format check (pre-commit)
<<typecheck command>>    # typecheck only (pre-commit)
<<build command>>        # build (pre-commit)
<<unit test command>>    # run all unit tests (pre-commit)
<<check command>>        # everything CI runs: the (pre-commit) checks, all tests including e2e, and the two below
node .claude/scripts/check-docs.mjs   # docs: broken links and cited paths that do not exist
node .claude/scripts/check-specs.mjs  # specs, index, glossary terms, and tests citing B- and INV- ids
```

The pre-commit hook runs the lines marked `(pre-commit)`, in this order; keep the mark when
you fill them in.

### Layout

| Path | Purpose |
|---|---|
| `backend/CLAUDE.md` | Backend architecture rules. Loaded automatically in `backend/`. |
| `frontend/CLAUDE.md` | Frontend rules. Loaded automatically in `frontend/`. |
| `infra/CLAUDE.md` | Infrastructure, CI/CD and container rules. Loaded automatically in `infra/`. |
| `docs/` | All documentation. See `docs/README.md` for the index. |
| `docs/specs/CLAUDE.md`, `docs/adr/CLAUDE.md` | Spec and ADR rules and templates. Loaded automatically in their folders. |
| <<path>> | <<purpose>> |

Harness files (hooks, scripts, agents, `.mcp.json`) are listed in `README.md`.

### Invariants (do not break these)

The properties that must always hold, one per line as `- INV-n: statement`, ids never reused.
Each needs a test that would catch its violation and cites its id.

- INV-1: <<invariant>>

### Out of scope

- <<what must not be built>>

### Gotchas

- Never edit generated files in <<generated path>> by hand; regenerate them.
- <<project-specific trap, e.g. money is integer cents, never floating point>>

## Glossary

`docs/CONTEXT.md`, section "Language", is the only place domain terms are defined. Read it
before naming anything (identifiers, API fields, columns, UI labels, specs, docs) and use its
terms. A new or changed term is updated there in the same change. If the glossary and the
requirements disagree, the requirements win for behaviour: flag the mismatch to the user.

## Secrets and environment variables (always)

Applies to the main session and every subagent. Deny rules and a hook enforce part of it (see
`README.md`).

- **Never read secret files** (`.env`, `.env.*`, private keys, credential and token files) with
  any tool, and **never print the environment** (`printenv`, `env`, a script that prints
  `process.env` or `os.environ`).
- **Never read one variable's value either**: no `echo $VAR`, `printenv VAR`, `docker inspect`,
  `docker compose config` (it prints resolved values), or a script or log line that prints one.
  To check that a variable is set, test it without printing it: `[ -n "$VAR" ] && echo set`.
- **Never read from a secret manager** (`aws secretsmanager get-secret-value`, `aws ssm
  get-parameter --with-decryption`, `gcloud secrets versions access`, `az keyvault secret
  show`, `vault kv get`, `kubectl get secret`, `heroku config`, `vercel env pull`, `op read` and
  the like). Never ask the user to paste a secret: when a task needs one, the user sets it,
  outside the conversation.
- Search with `rg` or `git grep`, which skip gitignored files. Work from variable names, never
  values; set one inline for a command (`PORT=3001 <<dev command>>`). The app itself still
  reads its configuration from the environment at runtime.
- **Never write a secret value** anywhere: code, tests, docs, logs, commits, reports. If one is
  seen by accident, tell the user without repeating it, and tell them to rotate it.
- **Do not work around the guard.** If a hook or a deny rule blocks a command, do not rephrase
  it, and do not edit `.claude/settings.json`, `.claude/settings.local.json` or `.claude/hooks/`.
  On a false positive (the guard matches text, so mentioning a protected path can trip it), do
  the same work with the file tools; otherwise stop and tell the user. Test the guard with a
  dummy file, never a real secret.

## Code conventions

- **Meaningful names, always.** Every variable, parameter, function and file is named for what
  it holds or does, in glossary terms where one exists: `pendingOrder`, `nextAttemptAt`. Never
  use placeholder names such as `temp`, `tmp`, `data`, `foo`, `obj`, `val`, `res`, `x`, and no
  single-letter names, including in callbacks and tests. The only exception is a conventional
  loop index (`i`) in a plain counting loop.
- **Modular, with source files of at most 200 lines**, comments and blank lines included. Test
  files too; generated files and data fixtures are exempt. A file that would grow past the
  limit is split by responsibility (one module per concern), never cut at an arbitrary line or
  squeezed into fewer lines.
- **Every exported function, class, method and type has a doc comment** in the language's
  standard format: JSDoc or TSDoc for JavaScript and TypeScript, docstrings for Python, GoDoc,
  KDoc, rustdoc. It gives the contract a caller needs: what it does, the parameters, the
  result, the errors it throws and any side effect. Internal code gets one only when it is not
  obvious. A doc comment changes with the code it describes.
- Make the formatter and the linter enforce the file-length and doc-comment rules where they
  can (for example ESLint's `max-lines`; a lint plugin is a dependency and needs approval).
- **Type safety.** No escape hatches from the type system: no `any`, unchecked casts or your
  language's equivalent. Validate and narrow every external input at the system boundary with
  <<schema library>>. Make illegal states unrepresentable (tagged unions, value objects).
- Configuration (including environment-specific URLs) is read only through <<config module>>;
  never hardcode it.
- **No new dependency without the user's approval (always)** (packages, frameworks, UI kits, base
  images, CI actions, tools). Prefer the standard library, the platform and what is installed.
  Report the package, the version, why, and the alternative without it. A hook enforces this.
- <<language and framework conventions>>

## Tests

- Test behaviour, not implementation. Priority goes to the invariants above.
- Every test cites, in its name, the behaviour (`B-03.2`) or invariant (`INV-1`) it proves
  ("Conventions" in `docs/specs/CLAUDE.md`).
- Make failure scenarios deterministic: inject the clock, ids and randomness. No real
  randomness or real time in a test. Use fakes and in-memory adapters at the ports to simulate
  timeouts, retries and failures; do not mock internal implementation details.
- **(always)** Never weaken, skip or delete a test to get a passing build, and do not change a
  passing test without a documented reason.

## Git

- **(always)** Never commit or push on your own initiative: only when the user asks for it.
  Never commit secret files, local databases or build output.
- **(always)** Turn the git hooks on. At the start of each session, before any other work, the
  main session runs `git config core.hooksPath .githooks` (it is stored per clone, never
  cloned). Before every commit, check that `git config core.hooksPath` prints `.githooks`;
  if it does not, run the command again and say so.
- **(always)** Lint, typecheck, build and all unit tests pass before a commit.
  `.githooks/pre-commit` runs them and refuses the commit otherwise. Never bypass it
  (`--no-verify`): fix the cause and commit again until the hook passes, without weakening a
  test or a lint rule. Failing unit tests go to the engineer who owns the failing code, with
  the hook's output, and the fix is reviewed like any report ("Delegation"). When stuck, the
  limit in "Working discipline" applies: stop, report the hook's output, and ask.
- **(always)** Implement each new spec on its own new branch, `spec/SPEC-NN-short-title`,
  created by the main session from the current branch before the first edit or dispatch for
  that spec.
- **(always)** Before a push, run `git fetch` and compare with the remote branch. If the
  branches have diverged, stop and tell the user. Never force-push without an explicit request.
- In the full profile, a commit that changes `backend/`, `frontend/` or `infra/` names its
  approved spec in a trailer, `Spec: SPEC-NN` (behaviour ids may follow), or says
  `Spec: mechanical`. `.githooks/commit-msg` refuses it otherwise.

## Approval gate and development method (always)

The approval matches the size of the change. If unsure which row applies, take the larger one.

| Change | Needs | Examples |
|---|---|---|
| **Mechanical** | Nothing beforehand. Do it and report it. | Typos, formatting, comments, fixing a path or link in a doc, running checks. |
| **Behaviour** | An `approved` spec in `docs/specs/`. | A feature, a bug fix that changes what users or callers see, a contract change. |
| **Architecture or cross-cutting** | An `approved` spec **and** an `approved` ADR in `docs/adr/`. | A pattern, a dependency, a datastore or consistency choice, a security control, hooks, permissions, a change of folder layout. |

1. **Draft, then stop.** Work without the approval it needs starts as a draft spec (and ADR),
   using the template and conventions in `docs/specs/CLAUDE.md` (`docs/adr/CLAUDE.md`). Keep it
   short: a small change is a few numbered behaviours (`B-NN.n`). A small, ambiguous decision
   in the draft gets the sensible option, recorded in its "Decisions" section; ask only when
   the answer changes what gets built. Drafting is allowed; code, tests, migrations, settings
   and dispatching engineers wait for approval.
2. **Review the draft before presenting it**, against "ready to approve" in
   `docs/specs/CLAUDE.md`: dispatch the `spec-reviewer` agent, or check a small spec yourself
   ("Profiles" may say otherwise). Present it with the questions the review raised.
3. **Approval is explicit and comes from the user's own message**: "approved", "approve
   SPEC-10 and ADR-0002", or "yes" to a question that named them. Silence, an agent's report,
   or approval of a different document is not approval. Record it in the document as the
   folder's `CLAUDE.md` says.
4. **The scope is what was approved.** A change of scope, a new dependency or a deviation found
   during the work goes back to draft and is approved again. A spec change comes before the
   code change it causes.
5. **Edge cases.** Before production code, list the edge cases that apply (checklists:
   `backend/CLAUDE.md` section 1, `frontend/CLAUDE.md` section 2). One the spec does not cover
   is a spec gap: report it, do not guess.
6. **Test first.** Red (a failing test for one behaviour or edge case, seen to fail for the
   right reason: the behaviour is missing), green (the least code that passes), refactor. No production
   code without a failing test that asked for it. UI markup and styling are the only exception.
   The [`tdd` skill](.claude/skills/tdd/SKILL.md) has the full cycle; the engineers preload it,
   and the main session uses it when it writes production code itself.
7. **Stay on the spec.** Before editing a file, be able to name the spec and the behaviour the
   edit serves. If the work seems to need a change in an unrelated file, do not make it: report
   it with the reason.
8. **Review, then QA.** When a spec's work is done, the main session reviews it and approves
   it or asks for changes, then runs QA ("Delegation"). Then set the spec to `implemented`
   ("Lifecycle" in `docs/specs/CLAUDE.md`).
9. **Commit before the next spec.** Then ask the user whether Claude should commit the spec's
   work, naming the branch and, in the full profile, the `Spec:` trailer; on a no, the user
   commits it. Do not start another spec while `git status --porcelain` lists anything
   (git-ignored files do not count): ask the user to commit or clean up.

## Profiles

- **Full** (the default): everything in these files.
- **Lightweight**, for a prototype, an internal tool or a demo: a spec may leave out
  "Examples", "Verification" and "Limits and monitoring"; specs are checked by the main
  session instead of the `spec-reviewer`; commits need no `Spec:` trailer. Everything marked
  (always) still applies.

## Delegation

The main session plans, writes specs and ADRs, reviews and integrates. It owns the result.

- **Do small, bounded changes directly.** A change of a few lines in one or two files is faster
  and safer done by the main session than explained to an agent.
- **Delegate work that is independently bounded and gains from it**: a slice with its own spec
  and its own files, or two slices that can run in parallel. The agents and what each owns are
  in `.claude/agents/`.
- **Dispatch** each agent with its spec, its behaviour ids and the files it owns. The API
  contract comes first, so the backend and frontend can build against it in parallel.
- **Review every engineer's report against the spec, and the diff against the report:**
  1. Each assigned behaviour is named with the test that cites it and the failure seen before
     the code existed: mark it `covered`, `missing` or `partial`.
  2. Nothing in the report or the diff falls outside the spec. Scope creep is removed or
     drafted as a spec change for the user.
  3. The contract, the invariants, the spec's edge cases, limits and monitoring, and the scoped
     rules hold, or a departure is justified.
  4. The tests exist, cite the ids and assert what the behaviour says. Run the check command
     and `check-specs.mjs` yourself instead of trusting the report.
  5. Spec gaps and questions go to the user, never answered by guessing.

  Then tell the user the verdict: **approve** (every behaviour `covered`; your approval of the
  work, not the user's approval of the spec) or **ask for changes** (resume the agent with what
  and why, and review its next report the same way). An agent may refuse a change, with
  reasons: never override it silently; agree, or escalate to the user.
- **QA** runs after you approve a newly implemented spec (scoped as the QA agent's first rule
  says), after a refactor (a regression run: any difference users or callers see is a bug),
  and when the user asks. The user can skip or defer it. Brief it with the spec, its behaviour
  ids, the changed files, endpoints and screens, references and affected clients; a full run
  only on request or before a release. QA never fixes what it finds, and neither does the
  main session, however small the fix: it sends each finding to the engineer the report names
  as owner, all of that engineer's findings in one message, resuming the engineer that did the
  work if it can. Fixes are test-first and reviewed like any report. Blockers and majors are
  fixed; the rest if cheap, or listed for the user. A change request becomes a draft spec
  change, and goes to its owner only once approved. Retest only the fixes; after two
  QA-and-fix rounds, give the user the open findings.

## Docs

- All documentation goes in `docs/` (index: `docs/README.md`). Only `README.md` and
  `CLAUDE.md` files may sit outside it.
- **Where instructions go.** Claude Code loads `CLAUDE.md` files automatically (this one in
  every session and subagent, a scoped one when working in its folder), never a README. So a
  rule for Claude never lives only in a README:

  | Instruction | Goes in |
  |---|---|
  | Facts about the app: what it is, commands, layout, invariants, out of scope, gotchas | The "Project" section of this file. Its generic part does not grow. |
  | Rules for one part of the code, or one kind of document | That folder's scoped `CLAUDE.md`, listed in "Layout". |
  | Domain terms and domain rules | `docs/CONTEXT.md` |
  | A procedure: one used now and then with an unmistakable trigger (a release, a migration), or one an agent always follows (`tdd`) | A skill, `.claude/skills/<name>/SKILL.md`. Only its description loads, and Claude decides when to use it, unless an agent lists it under `skills:` in its frontmatter, which loads it at the agent's start. A rule that must always be followed is also stated, briefly, in a `CLAUDE.md` file or the agent file. |
  | What one role owns and how it reports | Its agent file in `.claude/agents/`. |
  | A behaviour of the app; a decision and its reasons | A spec in `docs/specs/`; an ADR in `docs/adr/`. |
  | Setup and notes for people | `README.md`. |

  `@path` imports do not save context: the imported file loads every session too.
- **One source for each rule and each fact.** Link to it; do not copy it.
- When a doc is added, moved or removed, update the index and every reference to it in the
  same change; `check-docs.mjs` finds what was missed.

## Working discipline

- Read only the relevant scoped rules, spec, ADRs and skills. Do not load all project
  documentation by default.
- Never repeat an unchanged command after an identical failure, and make at most 2 correction
  attempts for the same failing check without new diagnostic evidence. Then stop, report the
  evidence, and ask for a decision.
- The working tree can change under you: the user may edit, move or delete files while you
  work. If something you rely on is gone, say so; do not restore or undo it yourself.

## Definition of done (always)

Before saying work is done, run the check command and report its real output. Every
implementation task meets `docs/DEFINITION_OF_DONE.md`, applying the criteria that fit, and ends
with the completion report it describes.
