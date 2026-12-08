// Reads the specs, the glossary, the invariants and the tests that cite them, as plain data.
// Shared by check-specs.mjs and check-commit-message.mjs. No dependencies.
//
// The formats it reads are defined in docs/specs/CLAUDE.md (specs; the index is the table in
// docs/specs/README.md),
// docs/CONTEXT.md (the glossary) and CLAUDE.md, "Invariants".
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const SPEC_STATUSES = ["draft", "approved", "implemented", "superseded"];
/** Statuses under which code may be written and committed against a spec. */
export const BUILDABLE_STATUSES = new Set(["approved", "implemented"]);

export const SPECS_DIRECTORY = "docs/specs";
export const SPEC_FILE_NAME = /^SPEC-(\d{2,})-[\w.-]+\.md$/;
export const SPEC_ID = /\bSPEC-\d{2,}\b/g;
export const BEHAVIOUR_ID = /\bB-\d{2,}\.\d+\b/g;
export const INVARIANT_ID = /\bINV-\d+\b/g;
/** Any id a spec or a test may cite. */
export const CITED_ID = new RegExp(`${SPEC_ID.source}|${BEHAVIOUR_ID.source}|${INVARIANT_ID.source}`, "g");

/**
 * Which files are tests. Citations of behaviours and invariants count only in these.
 * Matches test folders (`tests/`, `test/`, `__tests__/`, `e2e/`) and test file names
 * (`*.test.ts`, `*.spec.js`, `*_test.go`, `test_*.py`, `OrderTest.java`). Adjust per project.
 */
export const TEST_FILE =
  /(^|\/)(tests?|__tests__|e2e)\/|[._-](test|spec)s?\.[^/]+$|(^|\/)test_[^/]+$|[a-z0-9](Test|Tests|Spec)\.[^/]+$/;

/** Folders never searched for tests: dependencies, build output, docs and the harness itself. */
const SKIPPED_DIRECTORIES = new Set([
  "node_modules", ".git", "dist", "build", "coverage", "vendor", "target", ".venv",
  "docs", ".claude", ".githooks",
]);
const LARGEST_SCANNED_FILE_BYTES = 1_000_000;

const BEHAVIOUR_DEFINITION = /^\s*[-*]\s+(B-(\d{2,})\.(\d+))\b(.*)$/;
const INVARIANT_DEFINITION = /^\s*[-*]\s+(INV-\d+):/;
const PLACEHOLDER = "<<";

/** Removes a trailing ` # comment` from a frontmatter value, ignoring `#` inside quotes. */
function withoutComment(rawValue) {
  let insideQuotes = false;
  for (let index = 0; index < rawValue.length; index += 1) {
    const character = rawValue[index];
    if (character === '"') insideQuotes = !insideQuotes;
    if (character === "#" && !insideQuotes && (index === 0 || /\s/.test(rawValue[index - 1]))) {
      return rawValue.slice(0, index).trim();
    }
  }
  return rawValue.trim();
}

/** Splits a markdown file into frontmatter fields and body lines (with their line numbers). */
function frontmatterAndBody(fileText) {
  const lines = fileText.split("\n");
  const fields = {};
  let bodyStart = 0;
  if (lines[0]?.trim() === "---") {
    const closingIndex = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (closingIndex > 0) {
      for (const line of lines.slice(1, closingIndex)) {
        const fieldMatch = line.match(/^([\w-]+):\s*(.*)$/);
        if (fieldMatch) fields[fieldMatch[1]] = withoutComment(fieldMatch[2]);
      }
      bodyStart = closingIndex + 1;
    }
  }
  return { fields, lines, bodyStart };
}

/** The lines of a file outside fenced code blocks, as `{ lineNumber, line }`. */
function proseLines(lines, firstIndex = 0) {
  const result = [];
  let insideFence = false;
  for (let index = firstIndex; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^\s*(```|~~~)/.test(line)) {
      insideFence = !insideFence;
      continue;
    }
    if (!insideFence) result.push({ lineNumber: index + 1, line });
  }
  return result;
}

/**
 * Every spec file in docs/specs, parsed. A behaviour is a list item that starts with its id,
 * `- B-NN.n ...`; it is withdrawn when the item says `(withdrawn ...)`.
 */
export function readSpecs(repositoryRoot) {
  const specsDirectory = join(repositoryRoot, SPECS_DIRECTORY);
  if (!existsSync(specsDirectory)) return [];
  return readdirSync(specsDirectory)
    .filter((fileName) => SPEC_FILE_NAME.test(fileName))
    .sort()
    .map((fileName) => {
      const specNumber = fileName.match(SPEC_FILE_NAME)[1];
      const fileText = readFileSync(join(specsDirectory, fileName), "utf8");
      const { fields, lines, bodyStart } = frontmatterAndBody(fileText);
      const body = proseLines(lines, bodyStart);
      const heading = body.find(({ line }) => line.startsWith("# "));
      const behaviours = [];
      for (const { lineNumber, line } of body) {
        const definition = line.match(BEHAVIOUR_DEFINITION);
        if (!definition) continue;
        behaviours.push({
          id: definition[1],
          specNumber: definition[2],
          sequence: Number(definition[3]),
          withdrawn: /\(withdrawn\b/i.test(definition[4]),
          lineNumber,
        });
      }
      return {
        id: `SPEC-${specNumber}`,
        number: specNumber,
        path: `${SPECS_DIRECTORY}/${fileName}`,
        fields,
        heading,
        behaviours,
        body,
      };
    });
}

/** The spec index rows in docs/specs/README.md, as `{ id, status, lineNumber }`. */
export function readSpecIndex(repositoryRoot) {
  const indexPath = join(repositoryRoot, SPECS_DIRECTORY, "README.md");
  if (!existsSync(indexPath)) return [];
  const rows = [];
  for (const { lineNumber, line } of proseLines(readFileSync(indexPath, "utf8").split("\n"))) {
    if (!line.trim().startsWith("|") || line.includes(PLACEHOLDER)) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const specId = cells[0]?.match(/^\[?(SPEC-\d{2,})\b/)?.[1];
    if (specId) rows.push({ id: specId, status: cells.at(-1) ?? "", lineNumber });
  }
  return rows;
}

/** The glossary terms: the bold first cells of the table in the "Language" section. */
export function readGlossaryTerms(repositoryRoot) {
  const glossaryPath = join(repositoryRoot, "docs/CONTEXT.md");
  if (!existsSync(glossaryPath)) return new Set();
  const terms = new Set();
  let insideLanguage = false;
  for (const { line } of proseLines(readFileSync(glossaryPath, "utf8").split("\n"))) {
    if (line.startsWith("## ")) insideLanguage = line.trim() === "## Language";
    if (!insideLanguage || line.includes(PLACEHOLDER)) continue;
    const termMatch = line.match(/^\|\s*\*\*([^*]+)\*\*\s*\|/);
    if (termMatch) terms.add(termMatch[1].trim().toLowerCase());
  }
  return terms;
}

/** True when a term written in a spec is a glossary term, or its plural. */
export function isGlossaryTerm(writtenTerm, glossaryTerms) {
  const normalisedTerm = writtenTerm.trim().toLowerCase();
  return [...glossaryTerms].some(
    (glossaryTerm) =>
      normalisedTerm === glossaryTerm ||
      normalisedTerm === `${glossaryTerm}s` ||
      normalisedTerm === `${glossaryTerm}es` ||
      (glossaryTerm.endsWith("y") && normalisedTerm === `${glossaryTerm.slice(0, -1)}ies`),
  );
}

/** The invariants in CLAUDE.md, written `- INV-n: statement`, as `{ id, lineNumber }`. */
export function readInvariants(repositoryRoot) {
  const rulesPath = join(repositoryRoot, "CLAUDE.md");
  if (!existsSync(rulesPath)) return [];
  const invariants = [];
  for (const { lineNumber, line } of proseLines(readFileSync(rulesPath, "utf8").split("\n"))) {
    if (line.includes(PLACEHOLDER)) continue;
    const definition = line.match(INVARIANT_DEFINITION);
    if (definition) invariants.push({ id: definition[1], lineNumber });
  }
  return invariants;
}

/** Every test file under the repository, as paths relative to it. */
function testFilesUnder(repositoryRoot, directory = repositoryRoot) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      return SKIPPED_DIRECTORIES.has(entry.name) ? [] : testFilesUnder(repositoryRoot, entryPath);
    }
    const relativePath = relative(repositoryRoot, entryPath).split("\\").join("/");
    if (!entry.isFile() || relativePath.endsWith(".md") || !TEST_FILE.test(relativePath)) return [];
    return statSync(entryPath).size <= LARGEST_SCANNED_FILE_BYTES ? [relativePath] : [];
  });
}

/** Every behaviour and invariant id cited in a test, as `{ id, path, lineNumber }`. */
export function readTestCitations(repositoryRoot) {
  const citations = [];
  for (const testPath of testFilesUnder(repositoryRoot).sort()) {
    const fileText = readFileSync(join(repositoryRoot, testPath), "utf8");
    if (fileText.includes("\u0000")) continue; // binary
    fileText.split("\n").forEach((line, lineIndex) => {
      for (const idMatch of line.matchAll(CITED_ID)) {
        if (idMatch[0].startsWith("SPEC-")) continue; // tests cite behaviours and invariants
        citations.push({ id: idMatch[0], path: testPath, lineNumber: lineIndex + 1 });
      }
    });
  }
  return citations;
}
