#!/usr/bin/env node
// Runs the project's pre-commit checks (lint, typecheck, build, unit tests) and refuses the commit if one
// fails. Run by .githooks/pre-commit, for whoever commits, person or agent, in both profiles.
// The checks are the lines in the "Commands" block of CLAUDE.md commented "... (pre-commit)",
// run in that order; the first failure stops the rest.
//
// Usage: node .claude/scripts/run-pre-commit-checks.mjs [repositoryRoot]
// Exit code 0 when the commit may go ahead, 1 when it may not.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { readPreCommitCommands } from "./repository-rules.mjs";

const repositoryRoot = resolve(process.argv[2] ?? process.cwd());
const preCommitChecks = readPreCommitCommands(repositoryRoot);

if (preCommitChecks.length === 0) {
  console.error('pre-commit: no pre-commit commands in the "Commands" block of CLAUDE.md, so no checks ran.');
  process.exit(0);
}

const unfilledChecks = preCommitChecks.filter((check) => !check.command);
if (unfilledChecks.length > 0) {
  const unfilledNames = unfilledChecks.map((check) => `"${check.description}"`).join(", ");
  console.error(`pre-commit: not filled in yet in CLAUDE.md, "Commands", so not run: ${unfilledNames}.`);
}

for (const check of preCommitChecks.filter((candidate) => candidate.command)) {
  console.error(`pre-commit: ${check.description}: ${check.command}`);
  const checkRun = spawnSync(check.command, { cwd: repositoryRoot, shell: true, stdio: ["ignore", "inherit", "inherit"] });
  if (checkRun.status !== 0) {
    console.error(
      `\npre-commit: "${check.description}" failed, so the commit was refused. Fix the cause and commit\n` +
        'again until this passes; never weaken, skip or delete a test or a lint rule to get past it\n' +
        '(CLAUDE.md, "Git" and "Tests").',
    );
    process.exit(1);
  }
}
