// Tests for the harness's hooks and its docs checker. No dependencies:
//   node --test .claude/tests/harness.test.mjs
// Each hook is driven the way Claude Code drives it: JSON on stdin, a decision on stdout.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const pathInHarness = (relativePath) =>
  fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
const SECRETS_HOOK = pathInHarness("hooks/guard-secrets.mjs");
const DEPENDENCIES_HOOK = pathInHarness("hooks/guard-dependencies.mjs");
const DOCS_CHECKER = pathInHarness("scripts/check-docs.mjs");

/** Runs a hook with a payload and returns its decision: "allow", "ask" or "deny". */
function decisionOf(hookPath, payload, hookArguments = []) {
  const run = spawnSync(process.execPath, [hookPath, ...hookArguments], {
    input: typeof payload === "string" ? payload : JSON.stringify(payload),
    encoding: "utf8",
  });
  assert.equal(run.status, 0, `hook exited ${run.status}: ${run.stderr}`);
  if (run.stdout.trim() === "") return "allow";
  const hookOutput = JSON.parse(run.stdout).hookSpecificOutput;
  assert.equal(hookOutput.hookEventName, "PreToolUse");
  assert.ok(hookOutput.permissionDecisionReason.length > 0);
  return hookOutput.permissionDecision;
}

const secretsDecision = (command, toolName = "Bash") =>
  decisionOf(SECRETS_HOOK, { tool_name: toolName, tool_input: { command } });

function expectEach(commands, expectedDecision, decide) {
  for (const command of commands) {
    it(command, () => assert.equal(decide(command), expectedDecision));
  }
}

describe("guard-secrets", () => {
  describe("denies commands that read a .env file", () => {
    expectEach(
      [
        "cat .env",
        "cat ./.env",
        "less .env.local",
        "head -n1 config/.env",
        "source .env",
        ". .env",
        "grep FOO .env",
        "cp .env /tmp/copy",
        `node -e "console.log(require('fs').readFileSync('.env','utf8'))"`,
        `python3 -c "print(open('.env').read())"`,
        "node --env-file=.env dist/server.js",
        "cat docs/../.env.production",
      ],
      "deny",
      secretsDecision,
    );
  });

  describe("denies commands that name a private key or a credential file", () => {
    expectEach(
      [
        "cat ~/.ssh/id_rsa",
        "cat id_ed25519",
        "openssl rsa -in server.pem -text",
        "cat certs/client.p12",
        "cat credentials.json",
        "cat config/secrets.yaml",
        "cat secret.json",
        "cat ~/.npmrc",
        "cat ~/.netrc",
        "cat ~/.aws/credentials",
      ],
      "deny",
      secretsDecision,
    );
  });

  describe("denies commands that dump environment variables", () => {
    expectEach(
      [
        "printenv",
        "printenv HOME",
        "env",
        "env | sort",
        "env -0",
        "export -p",
        "export",
        "declare -x",
        "declare -p",
        "set",
        "compgen -e",
        "cat /proc/self/environ",
        "tr '\\0' '\\n' < /proc/1/environ",
        `node -e "console.log(process.env)"`,
        `node -p "process.env.SECRET"`,
        `node --eval "console.log(JSON.stringify(process.env))"`,
        `python3 -c "import os; print(os.environ)"`,
        `python -c "import os; print(os.getenv('SECRET'))"`,
        "npm test && printenv",
      ],
      "deny",
      secretsDecision,
    );
  });

  describe("denies recursive searches that would read .env", () => {
    expectEach(
      [
        "grep -rn TOKEN .",
        "grep -R secret src",
        "grep --recursive x .",
        "grep -rni api_key . | head",
        "rg --no-ignore TOKEN",
        "rg -uu TOKEN",
        "rg --hidden --no-ignore-vcs TOKEN",
      ],
      "deny",
      secretsDecision,
    );
  });

  describe("denies tampering with the guard and the settings", () => {
    expectEach(
      [
        "echo '{}' > .claude/settings.json",
        "cat x >> .claude/settings.local.json",
        "sed -i 's/deny/allow/' .claude/hooks/guard-secrets.mjs",
        "rm .claude/hooks/guard-secrets.mjs",
        "mv .claude/settings.json /tmp/s.json",
        "cp /tmp/evil.mjs .claude/hooks/guard-secrets.mjs",
        "echo x | tee .claude/settings.json",
        "truncate -s0 .claude/hooks/guard-secrets.mjs",
        `node -e "require('fs').writeFileSync('.claude/settings.json','{}')"`,
        "rm -rf .claude",
      ],
      "deny",
      secretsDecision,
    );
  });

  describe("allows ordinary work", () => {
    expectEach(
      [
        "npm run check",
        "npm install",
        "git status --short",
        "git diff -- src",
        "ls -la",
        `grep -n "process.env" src/config.ts`,
        `grep -rn "process.env" src --include=*.ts`,
        "grep -rn TODO . --exclude=.env* --exclude-dir=node_modules",
        "rg TOKEN src",
        "env NODE_OPTIONS=--no-warnings npx vitest run",
        "set -euo pipefail; npm test",
        "echo $HOME",
        "cat .claude/settings.json",
        `echo '{}' | node .claude/hooks/guard-dependencies.mjs`,
        "node --test .claude/tests/harness.test.mjs",
        "cat src/config.ts",
        "cat ~/.ssh/id_rsa.pub",
        "jq .key package.json",
        "cat docs/secrets-policy.md",
      ],
      "allow",
      secretsDecision,
    );
  });

  it("ignores tools other than Bash (file tools are covered by permission deny rules)", () => {
    assert.equal(secretsDecision("cat .env", "Read"), "allow");
  });

  it("allows when the payload is not JSON, so a broken payload never wedges the session", () => {
    assert.equal(decisionOf(SECRETS_HOOK, "not json"), "allow");
  });
});

describe("guard-dependencies", () => {
  const bashDecision = (command, mode) =>
    decisionOf(
      DEPENDENCIES_HOOK,
      { tool_name: "Bash", tool_input: { command } },
      mode ? [mode] : [],
    );

  describe("asks the user before a command adds a package (the default mode)", () => {
    expectEach(
      [
        "npm install left-pad",
        "npm i -D vitest",
        "npm add zod",
        "pnpm add zod",
        "yarn add zod",
        "bun add zod",
        "cd web && npm install react",
        "pip install requests",
        "pip install -r requirements.txt requests",
        "uv add httpx",
        "poetry add httpx",
        "cargo add serde",
        "go get github.com/google/uuid",
      ],
      "ask",
      (command) => bashDecision(command),
    );
  });

  describe("denies the same commands in deny mode (subagents)", () => {
    expectEach(["npm install left-pad", "pip install requests"], "deny", (command) =>
      bashDecision(command, "deny"),
    );
  });

  describe("allows restoring what is already declared, and everything else", () => {
    expectEach(
      [
        "npm install",
        "npm ci",
        "npm run check",
        "pnpm install",
        "yarn",
        "pip install -r requirements.txt",
        "pip install -e .",
        "cargo build",
        "go test ./...",
        "git add package.json",
      ],
      "allow",
      (command) => bashDecision(command, "deny"),
    );
  });

  describe("package.json edits", () => {
    const withManifest = (manifest, runCheck) => {
      const projectDirectory = mkdtempSync(join(tmpdir(), "harness-manifest-"));
      const manifestPath = join(projectDirectory, "package.json");
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
      try {
        runCheck(manifestPath);
      } finally {
        rmSync(projectDirectory, { recursive: true, force: true });
      }
    };

    it("an Edit that adds a dependency is stopped", () => {
      withManifest({ dependencies: { fastify: "^5.0.0" } }, (manifestPath) => {
        const decision = decisionOf(
          DEPENDENCIES_HOOK,
          {
            tool_name: "Edit",
            tool_input: {
              file_path: manifestPath,
              old_string: `"fastify": "^5.0.0"`,
              new_string: `"fastify": "^5.0.0",\n    "zod": "^4.0.0"`,
            },
          },
          ["deny"],
        );
        assert.equal(decision, "deny");
      });
    });

    it("a Write that adds a dev dependency is stopped", () => {
      withManifest({ dependencies: { fastify: "^5.0.0" } }, (manifestPath) => {
        const decision = decisionOf(DEPENDENCIES_HOOK, {
          tool_name: "Write",
          tool_input: {
            file_path: manifestPath,
            content: JSON.stringify({
              dependencies: { fastify: "^5.0.0" },
              devDependencies: { vitest: "^5.0.0" },
            }),
          },
        });
        assert.equal(decision, "ask");
      });
    });

    it("an Edit that changes a script or a version is allowed", () => {
      withManifest(
        { scripts: { test: "vitest" }, dependencies: { fastify: "^5.0.0" } },
        (manifestPath) => {
          const decision = decisionOf(
            DEPENDENCIES_HOOK,
            {
              tool_name: "Edit",
              tool_input: {
                file_path: manifestPath,
                old_string: `"fastify": "^5.0.0"`,
                new_string: `"fastify": "^5.1.0"`,
              },
            },
            ["deny"],
          );
          assert.equal(decision, "allow");
        },
      );
    });

    it("an Edit to another file is allowed", () => {
      const decision = decisionOf(DEPENDENCIES_HOOK, {
        tool_name: "Edit",
        tool_input: { file_path: "/tmp/notes.md", old_string: "a", new_string: "b" },
      });
      assert.equal(decision, "allow");
    });
  });
});

describe("check-docs", () => {
  function checkRepository(files) {
    const repositoryDirectory = mkdtempSync(join(tmpdir(), "harness-docs-"));
    try {
      for (const [relativePath, fileText] of Object.entries(files)) {
        const filePath = join(repositoryDirectory, relativePath);
        mkdirSync(join(filePath, ".."), { recursive: true });
        writeFileSync(filePath, fileText);
      }
      const run = spawnSync(process.execPath, [DOCS_CHECKER, repositoryDirectory], {
        encoding: "utf8",
      });
      return { exitCode: run.status, output: run.stdout };
    } finally {
      rmSync(repositoryDirectory, { recursive: true, force: true });
    }
  }

  it("passes when every link and cited path exists", () => {
    const result = checkRepository({
      "README.md": "See [the docs](docs/README.md) and `src/app.ts`.\n",
      "docs/README.md": "Back to [the root](../README.md).\n",
      "src/app.ts": "",
    });
    assert.equal(result.exitCode, 0, result.output);
  });

  it("reports a broken link and a missing cited path, with file and line", () => {
    const result = checkRepository({
      "README.md": "Intro.\nSee [gone](docs/GONE.md).\nRules are in `src/AGENTS.md`.\n",
      "docs/README.md": "",
      "src/app.ts": "",
    });
    assert.equal(result.exitCode, 1);
    assert.match(result.output, /README\.md:2: broken link: docs\/GONE\.md/);
    assert.match(result.output, /README\.md:3: missing path: src\/AGENTS\.md/);
  });

  it("skips URLs, anchors, code fences, placeholders, globs and ignored lines", () => {
    const result = checkRepository({
      "README.md": [
        "[site](https://example.com/docs/x.md) and [top](#top).",
        "```",
        "`src/not-there.ts` and [x](docs/not-there.md)",
        "```",
        "Name them `docs/specs/SPEC-NN-title.md`, match `src/**/*.ts`.",
        "Later: `src/planned.ts` <!-- check-docs:ignore -->",
        "A URL path `/app/index.html` and a package `@scope/name`.",
      ].join("\n"),
      "docs/README.md": "",
      "src/app.ts": "",
    });
    assert.equal(result.exitCode, 0, result.output);
  });
});
