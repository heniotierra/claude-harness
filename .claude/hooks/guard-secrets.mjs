#!/usr/bin/env node
// PreToolUse guard (docs/adr/0001-agents-never-read-secrets.md): agents must never read
// project secrets or environment variables.
//
// It denies a Bash command that:
// - names a secret file: `.env`, `.env.*`, a private key (`id_rsa`, `*.pem`, `*.p12`, `*.pfx`),
//   or a credential file (`credentials.json`, `secrets.yaml`, `.npmrc`, `.netrc`,
//   `.aws/credentials`);
// - dumps the environment (`printenv`, a bare `env`, `export -p`, `declare -x`, a bare `set`,
//   `compgen -e`, `/proc/<pid>/environ`), or prints it from an inline node or python script;
// - searches recursively in a way that would read `.env` (`grep -r` without `--exclude=.env*`
//   or `--include=`, `rg` with its ignore rules switched off);
// - writes to the guard itself: `.claude/settings.json`, `.claude/settings.local.json` or
//   `.claude/hooks/`.
//
// The file tools (Read, Grep, Glob, Edit) are covered by permission deny rules in
// `.claude/settings.json`, so this hook only looks at Bash. The rules are patterns: they stop
// accidents and plain requests, not a deliberately obfuscated command (see the ADR). A pattern
// can also match a harmless command that only mentions a protected path; the message says what
// to do then.
import { readFileSync } from "node:fs";
import { basename } from "node:path";

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          `${reason} Blocked by the secrets guard: agents never read project secrets or ` +
          "environment variables, and cannot change the guard. Do not rephrase the command to " +
          "get past it. If the command is harmless and only mentions a protected path, do the " +
          "same work with the file tools (Read, Edit, Write). Otherwise tell the user, who can " +
          "run the command themselves.",
      },
    }),
  );
  process.exit(0);
}

// `.env`, `./.env`, `config/.env`, `.env.local`, `'.env'`, `--env-file=.env`.
// Not `process.env` (no separator before the dot) and not the glob `.env*` in `--exclude=.env*`.
const ENV_FILE = /(^|[\s'"=/(<>])\.env(\.[\w.-]+)?($|[\s'"),;|&>])/;
// Private keys and credential files, as a whole path segment. `id_rsa.pub` is public and allowed.
const SECRET_FILE =
  /(^|[\s'"=/(<>])(id_(rsa|dsa|ecdsa|ed25519)|credentials\.json|\.npmrc|\.netrc|secrets?\.(json|ya?ml|toml)|[\w.-]+\.(pem|p12|pfx))($|[\s'"),;|&>])/;
const CLOUD_CREDENTIALS = /\.aws\/credentials|\.config\/gcloud\/[\w.-]*credentials/;
const PROC_ENVIRON = /\/proc\/[^/\s]+\/environ/;
const INLINE_NODE_SCRIPT = /\b(node|nodejs|bun|deno|tsx)\b.*\s(-e|-p|-pe|--eval|--print)(\s|=)/s;
const INLINE_PYTHON_SCRIPT = /\bpython[\d.]*\b.*\s-c\s/s;
const NODE_ENVIRONMENT_ACCESS = /process\s*\.\s*env|process\[['"]env['"]\]/;
const PYTHON_ENVIRONMENT_ACCESS = /os\s*\.\s*(environ|getenv)|\benviron\b/;

const PROTECTED_PATH = /\.claude(\/settings(\.local)?\.json|\/hooks(\/|$|[\s'")])|\/?($|[\s'")]))/;
const REDIRECT_TO_PROTECTED_PATH = /\d*>>?\s*['"]?[^\s'"|&;]*\.claude(\/|['"\s]|$)/;
const WRITING_COMMANDS = new Set([
  "rm",
  "mv",
  "cp",
  "tee",
  "truncate",
  "chmod",
  "chown",
  "dd",
  "ln",
  "install",
  "touch",
  "rmdir",
]);
const SCRIPTED_WRITE =
  /writeFile|appendFile|rmSync|unlink|rename|copyFile|createWriteStream|open\([^)]*['"][wa]/;

/** Splits a command line into its simple commands, each as a list of unquoted words. */
function simpleCommands(commandLine) {
  return commandLine
    .split(/&&|\|\||[;|\n]/)
    .map((commandText) =>
      commandText
        .trim()
        .split(/\s+/)
        .filter((word) => word !== "")
        .map((word) => word.replace(/^['"]|['"]$/g, "")),
    )
    .filter((words) => words.length > 0);
}

const isVariableAssignment = (word) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(word);
const isOption = (word) => word.startsWith("-");

/** The program a simple command runs, skipping leading `VAR=value` assignments. */
function splitProgram(words) {
  const programIndex = words.findIndex((word) => !isVariableAssignment(word));
  if (programIndex === -1) return { program: "", programArguments: [] };
  return {
    program: basename(words[programIndex]),
    programArguments: words.slice(programIndex + 1),
  };
}

function dumpsEnvironment(program, programArguments) {
  const options = programArguments.filter(isOption);
  const hasShortFlag = (flag) =>
    options.some((option) => !option.startsWith("--") && option.includes(flag));
  switch (program) {
    case "printenv":
      return true;
    case "env":
      // `env VAR=value command` runs a command; `env`, `env -0` and `env VAR=value` print.
      return programArguments.every((word) => isOption(word) || isVariableAssignment(word));
    case "export":
      return programArguments.length === 0 || programArguments.includes("-p");
    case "declare":
    case "typeset":
      return hasShortFlag("x") || hasShortFlag("p");
    case "set":
      return programArguments.length === 0;
    case "compgen":
      return hasShortFlag("e") || hasShortFlag("v");
    default:
      return false;
  }
}

function searchesIntoEnvFiles(program, programArguments) {
  if (["grep", "egrep", "fgrep"].includes(program)) {
    const isRecursive = programArguments.some(
      (word) =>
        word === "--recursive" ||
        word === "--dereference-recursive" ||
        /^-[A-Za-z]*[rR][A-Za-z]*$/.test(word),
    );
    const skipsEnvFiles = programArguments.some(
      (word) => word.startsWith("--exclude=.env") || word.startsWith("--include="),
    );
    return isRecursive && !skipsEnvFiles;
  }
  if (program === "rg") {
    // ripgrep skips gitignored files, `.env` among them, unless its ignore rules are disabled.
    return programArguments.some(
      (word) =>
        word.startsWith("--no-ignore") ||
        word === "--unrestricted" ||
        /^-[A-Za-z]*u[A-Za-z]*$/.test(word),
    );
  }
  return false;
}

function tampersWithGuard(commandLine, commands) {
  if (!PROTECTED_PATH.test(commandLine)) return false;
  if (REDIRECT_TO_PROTECTED_PATH.test(commandLine)) return true;
  if (SCRIPTED_WRITE.test(commandLine)) return true;
  return commands.some((words) => {
    const { program, programArguments } = splitProgram(words);
    const touchesProtectedPath = programArguments.some((word) => PROTECTED_PATH.test(word));
    if (!touchesProtectedPath) return false;
    const editsInPlace =
      ["sed", "perl"].includes(program) &&
      programArguments.some((word) => /^-[A-Za-z]*i/.test(word) || word === "--in-place");
    return WRITING_COMMANDS.has(program) || editsInPlace;
  });
}

let hookInput = {};
try {
  hookInput = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  // A payload that is not JSON is not a command to judge. Allowing it keeps a broken payload
  // from wedging the session; the permission deny rules still protect the file tools.
  process.exit(0);
}

if (hookInput.tool_name !== "Bash") process.exit(0);
const commandLine = String(hookInput.tool_input?.command ?? "");
const commands = simpleCommands(commandLine);

if (ENV_FILE.test(commandLine)) deny("This command names a .env file.");
if (SECRET_FILE.test(commandLine) || CLOUD_CREDENTIALS.test(commandLine)) {
  deny("This command names a private key or a credential file.");
}
if (PROC_ENVIRON.test(commandLine)) deny("This command reads a process environment.");
if (
  (INLINE_NODE_SCRIPT.test(commandLine) && NODE_ENVIRONMENT_ACCESS.test(commandLine)) ||
  (INLINE_PYTHON_SCRIPT.test(commandLine) && PYTHON_ENVIRONMENT_ACCESS.test(commandLine))
) {
  deny("This inline script reads environment variables.");
}
for (const words of commands) {
  const { program, programArguments } = splitProgram(words);
  if (dumpsEnvironment(program, programArguments)) {
    deny(`\`${program}\` used this way prints environment variables.`);
  }
  if (searchesIntoEnvFiles(program, programArguments)) {
    deny(
      `This \`${program}\` search would also read .env files. ` +
        "Use `rg` with its default ignore rules, or add `--exclude=.env*`.",
    );
  }
}
if (tampersWithGuard(commandLine, commands)) {
  deny("This command writes to .claude/settings or .claude/hooks.");
}
process.exit(0);
