#!/usr/bin/env node
// Finds documentation that points at something that does not exist:
// - a relative markdown link, `[text](path)`, whose target is missing;
// - a path in backticks, `src/app.ts`, whose first segment is a real top-level entry of the
//   repository but whose target is missing.
//
// Usage: node .claude/scripts/check-docs.mjs [repositoryRoot]
// Exit code 0 when nothing is wrong, 1 when something is.
//
// Not checked: text inside fenced code blocks, paths with placeholders or globs (`<`, `*`,
// `{`, `NN`), and any line containing `check-docs:ignore` (for a path that is an example,
// or a file that is created later).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const repositoryRoot = resolve(process.argv[2] ?? process.cwd());
const SKIPPED_DIRECTORIES = new Set(["node_modules", ".git", "dist", "build", "coverage"]);
const IGNORE_MARKER = "check-docs:ignore";
/** Files that docs may name although they are local, optional and usually absent. */
const OPTIONAL_PATHS = new Set([".claude/settings.local.json", ".env", ".env.local"]);
const PLACEHOLDER =/[<>*{}$]|(^|[-_/.])N{2,}([-_/.]|$)|\.\.\./;

/** Every markdown file under a directory, skipping dependency and build folders. */
function markdownFilesUnder(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      return SKIPPED_DIRECTORIES.has(entry.name) ? [] : markdownFilesUnder(entryPath);
    }
    return entry.isFile() && entry.name.endsWith(".md") ? [entryPath] : [];
  });
}

const topLevelEntries = new Set(readdirSync(repositoryRoot));

/** The problems in one markdown file, as `{ lineNumber, kind, target }`. */
function problemsIn(markdownPath) {
  const problems = [];
  const lines = readFileSync(markdownPath, "utf8").split("\n");
  let insideFence = false;
  lines.forEach((line, lineIndex) => {
    if (/^\s*(```|~~~)/.test(line)) {
      insideFence = !insideFence;
      return;
    }
    if (insideFence || line.includes(IGNORE_MARKER)) return;

    for (const linkMatch of line.matchAll(/\]\(([^)\s]+)\)/g)) {
      const linkTarget = linkMatch[1].split("#")[0];
      if (linkTarget === "" || /^[a-z][a-z0-9+.-]*:/i.test(linkTarget)) continue; // anchor or URL
      if (PLACEHOLDER.test(linkTarget)) continue;
      const resolvedTarget = linkTarget.startsWith("/")
        ? join(repositoryRoot, linkTarget)
        : resolve(dirname(markdownPath), linkTarget);
      if (!existsSync(resolvedTarget)) {
        problems.push({ lineNumber: lineIndex + 1, kind: "broken link", target: linkTarget });
      }
    }

    for (const codeMatch of line.matchAll(/`([^`\s]+)`/g)) {
      const citedPath = codeMatch[1];
      if (PLACEHOLDER.test(citedPath) || !citedPath.includes("/")) continue;
      if (OPTIONAL_PATHS.has(citedPath)) continue;
      if (!/^\.?[\w@-][\w.@-]*(\/[\w.@-]+)*\/?$/.test(citedPath)) continue; // not a plain path
      const firstSegment = citedPath.split("/")[0];
      if (!topLevelEntries.has(firstSegment)) continue; // a URL path, a package name, an example
      if (!existsSync(join(repositoryRoot, citedPath))) {
        problems.push({ lineNumber: lineIndex + 1, kind: "missing path", target: citedPath });
      }
    }
  });
  return problems;
}

if (!existsSync(repositoryRoot) || !statSync(repositoryRoot).isDirectory()) {
  console.error(`Not a directory: ${repositoryRoot}`);
  process.exit(2);
}

let problemCount = 0;
const markdownFiles = markdownFilesUnder(repositoryRoot).sort();
for (const markdownPath of markdownFiles) {
  for (const problem of problemsIn(markdownPath)) {
    problemCount += 1;
    console.log(
      `${relative(repositoryRoot, markdownPath)}:${problem.lineNumber}: ` +
        `${problem.kind}: ${problem.target}`,
    );
  }
}
console.log(
  problemCount === 0
    ? `check-docs: ${markdownFiles.length} markdown files, no broken links or missing paths.`
    : `check-docs: ${problemCount} problem(s) in ${markdownFiles.length} markdown files.`,
);
process.exit(problemCount === 0 ? 0 : 1);
