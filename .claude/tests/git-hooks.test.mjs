// Tests for the checks the git hooks run, in real temporary repositories. No dependencies:
//   node --test .claude/tests/*.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const COMMIT_CHECKER = fileURLToPath(new URL("../scripts/check-commit-message.mjs", import.meta.url));
const PRE_COMMIT_RUNNER = fileURLToPath(new URL("../scripts/run-pre-commit-checks.mjs", import.meta.url));

/** A shell command that runs Node with a one-line script. */
const nodeCommand = (script) => `"${process.execPath}" -e "${script}"`;

/** CLAUDE.md text whose "Commands" block holds these lint, typecheck, build and unit test commands. */
function rulesWithCommands({ lint, typecheck, build, unitTests }) {
  return [
    "## Project",
    "",
    "### Commands",
    "",
    "```bash",
    "<<install command>>  # install dependencies",
    `${lint}  # lint and format check (pre-commit)`,
    `${typecheck}  # typecheck only (pre-commit)`,
    `${build}  # build (pre-commit)`,
    `${unitTests}  # run all unit tests (pre-commit)`,
    "```",
    "",
  ].join("\n");
}

/** A temporary git repository, with helpers to write files and run git in it. */
function temporaryGitRepository() {
  const repositoryDirectory = mkdtempSync(join(tmpdir(), "harness-git-"));
  const git = (...gitArguments) =>
    spawnSync("git", ["-C", repositoryDirectory, "-c", "user.name=Harness", "-c", "user.email=harness@example.com", ...gitArguments], { encoding: "utf8" });
  const writeFiles = (files) => {
    for (const [relativePath, fileText] of Object.entries(files)) {
      const filePath = join(repositoryDirectory, relativePath);
      mkdirSync(join(filePath, ".."), { recursive: true });
      writeFileSync(filePath, fileText);
    }
  };
  git("init", "-q");
  return {
    git,
    writeFiles,
    remove: () => rmSync(repositoryDirectory, { recursive: true, force: true }),
    path: repositoryDirectory,
  };
}

describe("check-commit-message in the lightweight profile", () => {
  it("allows a commit to governed code without a Spec trailer", () => {
    const repository = temporaryGitRepository();
    try {
      repository.writeFiles({
        "CLAUDE.md": "## Project\n\n- **Profile:** lightweight\n",
        "backend/app.ts": "code",
        "MESSAGE": "Add payments\n",
      });
      repository.git("add", "backend/app.ts");
      const run = spawnSync(process.execPath, [COMMIT_CHECKER, join(repository.path, "MESSAGE"), repository.path], { encoding: "utf8" });
      assert.equal(run.status, 0, run.stderr);
    } finally {
      repository.remove();
    }
  });
});

describe("run-pre-commit-checks", () => {
  /** Runs the pre-commit checks in a repository whose CLAUDE.md has the given text. */
  function runPreCommit(rulesText) {
    const repository = temporaryGitRepository();
    try {
      repository.writeFiles({ "CLAUDE.md": rulesText });
      return spawnSync(process.execPath, [PRE_COMMIT_RUNNER, repository.path], { encoding: "utf8" });
    } finally {
      repository.remove();
    }
  }
  const passing = nodeCommand("process.exit(0)");
  const failing = nodeCommand("process.exit(3)");

  it("allows the commit when lint, typecheck, build and unit tests all pass", () => {
    const run = runPreCommit(rulesWithCommands({ lint: passing, typecheck: passing, build: passing, unitTests: passing }));
    assert.equal(run.status, 0, run.stderr);
  });

  for (const failingCheck of ["lint", "typecheck", "build", "unitTests"]) {
    it(`refuses the commit when ${failingCheck} fails, and names the failed check`, () => {
      const commands = { lint: passing, typecheck: passing, build: passing, unitTests: passing, [failingCheck]: failing };
      const run = runPreCommit(rulesWithCommands(commands));
      assert.equal(run.status, 1);
      const failedDescription = { lint: "lint and format check", typecheck: "typecheck only", build: "build", unitTests: "run all unit tests" }[failingCheck];
      assert.match(run.stderr, new RegExp(`"${failedDescription}" failed`));
    });
  }

  it("stops at the first failure, so later checks do not run", () => {
    const run = runPreCommit(rulesWithCommands({ lint: failing, typecheck: passing, build: passing, unitTests: nodeCommand("console.error('UNIT TESTS RAN')") }));
    assert.equal(run.status, 1);
    assert.doesNotMatch(run.stderr, /UNIT TESTS RAN/);
  });

  it("runs the filled-in checks and names the ones still a placeholder", () => {
    const run = runPreCommit(rulesWithCommands({ lint: passing, typecheck: passing, build: "<<build command>>", unitTests: passing }));
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stderr, /not filled in.*build/is);
  });

  it("allows the commit with a notice when CLAUDE.md marks no pre-commit command", () => {
    const run = runPreCommit("## Project\n");
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stderr, /no pre-commit commands/i);
  });
});
