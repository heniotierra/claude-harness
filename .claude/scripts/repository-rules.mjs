// Facts about the repository that the git checks use: which paths are governed by the approval
// gate, which profile the project chose, and the commands to run before a commit. No dependencies.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Paths whose changes need a spec. Match the folders in CLAUDE.md, "Layout". */
export const GOVERNED_PATH_PREFIXES = ["backend/", "frontend/", "infra/"];

/** True when a change to this path needs a spec. */
export function isGovernedPath(repositoryPath) {
  return GOVERNED_PATH_PREFIXES.some((prefix) => repositoryPath.startsWith(prefix));
}

/**
 * The profile set in the "Project" section of CLAUDE.md (`- **Profile:** lightweight`), or
 * "full" when it is missing or still a placeholder.
 */
export function readProfile(repositoryRoot) {
  const rulesPath = join(repositoryRoot, "CLAUDE.md");
  if (!existsSync(rulesPath)) return "full";
  const profileLine = readFileSync(rulesPath, "utf8").match(/^- \*\*Profile:\*\*\s*(\w+)/m);
  return profileLine?.[1] === "lightweight" ? "lightweight" : "full";
}

/** A command line in the "Commands" block of CLAUDE.md whose comment ends "(pre-commit)". */
const PRE_COMMIT_LINE = /^(.*?)\s+#\s*(.*?)\s*\(pre-commit\)\s*$/;

/**
 * The commands the pre-commit hook runs, in the order CLAUDE.md lists them: each line whose
 * comment ends "(pre-commit)". Each entry has the command and its description (the comment);
 * `command` is undefined while it is still a `<<...>>` placeholder. Empty when CLAUDE.md or
 * such lines are missing.
 */
export function readPreCommitCommands(repositoryRoot) {
  const rulesPath = join(repositoryRoot, "CLAUDE.md");
  if (!existsSync(rulesPath)) return [];
  return readFileSync(rulesPath, "utf8")
    .split("\n")
    .map((line) => line.match(PRE_COMMIT_LINE))
    .filter(Boolean)
    .map(([, commandText, description]) => ({
      command: commandText.trim().includes("<<") ? undefined : commandText.trim(),
      description,
    }));
}
