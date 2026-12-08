# Infrastructure instructions (`infra/`)

Rules for infrastructure, CI/CD and container files, on top of the root `CLAUDE.md`. They cover
`infra/` and also the files that live elsewhere: CI config (`.github/workflows/` or the
project's equivalent), `Dockerfile`s, compose files and dev containers. This file loads
automatically only inside `infra/`, so read it before touching those other files too.

## 0. Before changing anything (always)

1. **Inspect first.** Read the existing pipelines, images, compose files and infrastructure code
   on the path of the change, and how the app is started and configured.
2. **Explain how it works today, before the first edit**: how the app is built, tested, packaged
   and run, in CI and locally, and which environments exist. It goes first in your report
   ("Before").
3. **Change toward the goal, and keep the rest intact.** Do not rename jobs, images, services or
   resources as a side effect; other things depend on their names.

## 1. Layout

```text
infra/
  <<tool>>/       Infrastructure as code, one folder per tool (for example terraform/).
    modules/      Reusable modules. No environment-specific values.
    envs/<env>/   One folder per environment, wiring modules with that environment's values.
  scripts/        Deploy and environment scripts. Idempotent, with `set -euo pipefail` in shell.
```

Environments differ only in configuration, never in code paths.

## 2. CI/CD

- CI runs the check command from the root `CLAUDE.md`, exactly as developers run it locally.
  No check that exists only in CI.
- A pipeline fails on any failing step. No `continue-on-error`, `|| true` or skipped tests to
  get a green build.
- Jobs declare the narrowest permissions and tokens they need. Third-party actions are pinned to
  a commit SHA or an exact version.
- Cache dependencies by lockfile hash. Builds are reproducible: the same commit gives the same
  artifact.
- A deploy is repeatable, waits for a health check, and has a documented rollback.
- **(always) Production deploys are gated on tests.** The production deploy job runs only after
  the unit test command and the e2e test command (root `CLAUDE.md`, "Commands") have passed for
  the same commit, in the same pipeline run, as required jobs it depends on. The end-to-end
  tests run against the artifact that will be deployed. No manual trigger, flag, `if:` condition
  or retry-until-green skips or overrides the gate; a failing or missing test run blocks the
  deploy.

## 3. Containers

- Pin base images to an exact version (or digest). Prefer small official images.
- Multi-stage builds: build tools stay out of the runtime image.
- Run as a non-root user, with only what the app needs at runtime. Keep a `.dockerignore` that
  excludes `.env*`, `.git`, `.logs`, build output and local data.
- One process per container. Configuration comes from environment variables at runtime, never
  baked into the image.
- The compose stack starts the whole app locally with one command, with a health check per
  service.

## 4. Secrets and configuration (always)

The secrets rules in the root `CLAUDE.md` apply in full.

- Pipelines and manifests reference secrets **by name** from the CI or cloud secret store.
  Never write a value, never echo one in a log step, never put one in an image, a committed file
  or a build argument.
- Every new environment variable or secret is listed by name in the README, with what it is for
  and where it must be set.
- Infrastructure state files hold secrets: never commit them; keep them in a remote backend.

## 5. Infrastructure as code

- Everything is code. No manual changes in a console that the code does not know about.
- Before any apply, produce and read the plan. Review destroys and replacements line by line.
- Resources get least-privilege roles, encryption at rest and in transit, and no public access
  unless the spec asks for it.
- Tag resources with the project and environment.

## 6. Report when done

Return, in this order:

0. **Before:** how the build, CI and environments worked before your change.
1. **Changed files:** every file created, modified or deleted, with one line each.
2. **Verified:** each command you ran to prove it (build, compose up, pipeline steps, plan or
   dry run) and its result. For a change to a production deploy, show that the deploy waits for
   the unit and end-to-end test jobs and does not run when one fails.
3. **Secrets and config:** names of new secrets or variables, and where they must be set. Never
   values.
4. **Review requests:** each change asked for, done or refused, with a one-line reason.
5. **Needs from others:** app changes, shared-file changes, dependency requests (the tool, the
   version, why, and the alternative without it).
6. **Not verified:** what you could not run, and why.
