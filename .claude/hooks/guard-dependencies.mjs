#!/usr/bin/env node
// PreToolUse guard: no new dependency without the user's approval.
//
// Usage: guard-dependencies.mjs [ask|deny]
// - `ask` (the default, used for the main session in `.claude/settings.json`): the user gets a
//   permission prompt naming the packages, and decides.
// - `deny` (used by the subagents, in their frontmatter): the call is refused. The agent
//   reports the request and the main session takes it to the user.
//
// It acts on:
// - package-manager commands that add a package: `npm install x`, `npm i -D x`, `pnpm add x`,
//   `yarn add x`, `bun add x`, `pip install x`, `uv add x`, `poetry add x`, `cargo add x`,
//   `go get x`. Restoring what is already declared (`npm install`, `npm ci`,
//   `pip install -r requirements.txt`, `pip install -e .`) is allowed.
// - Write/Edit on `package.json` that adds a name to dependencies, devDependencies,
//   peerDependencies or optionalDependencies.
import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";

const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
];

/** Package manager -> the subcommands that add a package. */
const ADDING_SUBCOMMANDS = {
  npm: ["install", "i", "in", "add"],
  pnpm: ["install", "i", "add"],
  yarn: ["add"],
  bun: ["install", "i", "add"],
  pip: ["install"],
  pip3: ["install"],
  uv: ["add"],
  poetry: ["add"],
  cargo: ["add"],
  go: ["get"],
};
/** Options whose next word is a value, not a package name. */
const OPTIONS_WITH_VALUE = new Set(["-r", "--requirement", "-c", "--constraint", "-e", "--editable"]);

const decisionMode = process.argv[2] === "deny" ? "deny" : "ask";

function stop(what) {
  const reason =
    decisionMode === "deny"
      ? `${what} New dependencies need the user's approval. Do not work around this. Report ` +
        "the package, the version, why it is needed and the alternative without it under " +
        '"Needs from others".'
      : `${what} New dependencies need your approval.`;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: decisionMode,
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

/** The package names a command line would add, or an empty list. */
function packagesAddedBy(commandLine) {
  const addedPackages = [];
  for (const commandText of commandLine.split(/&&|\|\||;|\||\n/)) {
    const words = commandText.trim().split(/\s+/);
    const managerIndex = words.findIndex((word) => basename(word) in ADDING_SUBCOMMANDS);
    if (managerIndex === -1) continue;
    const manager = basename(words[managerIndex]);
    const subcommand = words[managerIndex + 1];
    if (!ADDING_SUBCOMMANDS[manager].includes(subcommand)) continue;
    const commandArguments = words.slice(managerIndex + 2);
    for (let i = 0; i < commandArguments.length; i += 1) {
      const word = commandArguments[i];
      if (OPTIONS_WITH_VALUE.has(word)) {
        i += 1; // skip the requirements file or the local path
        continue;
      }
      if (word === "" || word.startsWith("-") || word === ".") continue;
      addedPackages.push(word);
    }
  }
  return addedPackages;
}

/** The dependency names declared in a package.json text, or null when it is not valid JSON. */
function declaredDependencyNames(packageJsonText) {
  try {
    const manifest = JSON.parse(packageJsonText);
    return new Set(DEPENDENCY_FIELDS.flatMap((field) => Object.keys(manifest[field] ?? {})));
  } catch {
    return null;
  }
}

let hookInput = {};
try {
  hookInput = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  process.exit(0);
}
const toolName = hookInput.tool_name;
const toolInput = hookInput.tool_input ?? {};

if (toolName === "Bash" && typeof toolInput.command === "string") {
  const addedPackages = packagesAddedBy(toolInput.command);
  if (addedPackages.length > 0) stop(`This command adds ${addedPackages.join(", ")}.`);
  process.exit(0);
}

if ((toolName === "Write" || toolName === "Edit") && typeof toolInput.file_path === "string") {
  if (basename(toolInput.file_path) !== "package.json") process.exit(0);
  let currentText;
  try {
    currentText = readFileSync(resolve(toolInput.file_path), "utf8");
  } catch {
    currentText = "{}"; // a new package.json: every dependency in it counts as added
  }
  let nextText = currentText;
  if (toolName === "Write") {
    nextText = toolInput.content ?? "";
  } else if (
    typeof toolInput.old_string === "string" &&
    typeof toolInput.new_string === "string"
  ) {
    nextText = toolInput.replace_all
      ? currentText.split(toolInput.old_string).join(toolInput.new_string)
      : currentText.replace(toolInput.old_string, toolInput.new_string);
  }
  const namesBefore = declaredDependencyNames(currentText) ?? new Set();
  const namesAfter = declaredDependencyNames(nextText);
  if (namesAfter === null) process.exit(0); // the edit itself will fail; nothing to judge
  const addedNames = [...namesAfter].filter((name) => !namesBefore.has(name));
  if (addedNames.length > 0) stop(`This edit adds ${addedNames.join(", ")} to package.json.`);
}
process.exit(0);
