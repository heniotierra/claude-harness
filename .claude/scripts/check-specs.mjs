#!/usr/bin/env node
// Checks that the specs, their index, the glossary, the invariants and the tests agree:
// - each spec has a valid status, and the approval, implementation or replacement it records;
// - its heading and behaviour ids match its file number, ids are unique and none is missing;
// - every bold term in a spec is a glossary term in docs/CONTEXT.md;
// - every SPEC, B- and INV- id cited in a spec exists;
// - the index in docs/specs/README.md lists each spec once, with its status;
// - tests cite only behaviours of approved or implemented specs that are not withdrawn;
// - every behaviour of an `implemented` spec, and every invariant, is cited by a test.
// Behaviours of an `approved` spec without a test are listed as pending, not as problems.
//
// Usage: node .claude/scripts/check-specs.mjs [repositoryRoot]
// Exit code 0 when nothing is wrong, 1 when something is, 2 on a bad argument.
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import {
  BUILDABLE_STATUSES,
  CITED_ID,
  SPEC_STATUSES,
  SPECS_DIRECTORY,
  isGlossaryTerm,
  readGlossaryTerms,
  readInvariants,
  readSpecIndex,
  readSpecs,
  readTestCitations,
} from "./spec-model.mjs";

const repositoryRoot = resolve(process.argv[2] ?? process.cwd());
if (!existsSync(repositoryRoot) || !statSync(repositoryRoot).isDirectory()) {
  console.error(`Not a directory: ${repositoryRoot}`);
  process.exit(2);
}

const specs = readSpecs(repositoryRoot);
const glossaryTerms = readGlossaryTerms(repositoryRoot);
const invariants = readInvariants(repositoryRoot);
const citations = readTestCitations(repositoryRoot);
const specIndex = readSpecIndex(repositoryRoot);

const problems = [];
const report = (path, lineNumber, kind, detail) => problems.push({ path, lineNumber, kind, detail });

const specsById = new Map(specs.map((spec) => [spec.id, spec]));
const behavioursById = new Map(
  specs.flatMap((spec) => spec.behaviours.map((behaviour) => [behaviour.id, { behaviour, spec }])),
);
const invariantIds = new Set(invariants.map((invariant) => invariant.id));
const DATED_APPROVAL = /^\d{4}-\d{2}-\d{2}\s+".+"$/;
const DATED_IMPLEMENTATION = /^\d{4}-\d{2}-\d{2}\b/;

for (const spec of specs) {
  const { status } = spec.fields;
  if (!SPEC_STATUSES.includes(status)) {
    report(spec.path, 2, "bad status", `"${status ?? ""}", expected one of ${SPEC_STATUSES.join(", ")}`);
  }
  if (BUILDABLE_STATUSES.has(status) && !DATED_APPROVAL.test(spec.fields.approved ?? "")) {
    report(spec.path, 1, "approval not recorded", 'add `approved: YYYY-MM-DD "<the user\'s words>"`');
  }
  if (status === "implemented" && !DATED_IMPLEMENTATION.test(spec.fields.implemented ?? "")) {
    report(spec.path, 1, "implementation not recorded", "add `implemented: YYYY-MM-DD <branch>`");
  }
  if (status === "superseded") {
    const replacementId = spec.fields["superseded-by"];
    if (!replacementId || !specsById.has(replacementId) || replacementId === spec.id) {
      report(spec.path, 1, "replacement missing", `superseded-by "${replacementId ?? ""}" is not another spec`);
    }
  }

  if (!spec.heading || !spec.heading.line.startsWith(`# ${spec.id} `)) {
    report(spec.path, spec.heading?.lineNumber ?? 1, "heading mismatch", `the title must start with "# ${spec.id} "`);
  }
  if (status !== "draft" && spec.behaviours.length === 0) {
    report(spec.path, 1, "no behaviours", "a spec past draft needs at least one `- B-NN.n` behaviour");
  }

  const seenSequences = new Set();
  for (const behaviour of spec.behaviours) {
    if (behaviour.specNumber !== spec.number) {
      report(spec.path, behaviour.lineNumber, "wrong spec number", `${behaviour.id} in ${spec.id}`);
    }
    if (seenSequences.has(behaviour.sequence)) {
      report(spec.path, behaviour.lineNumber, "duplicate behaviour", behaviour.id);
    }
    seenSequences.add(behaviour.sequence);
  }
  for (let sequence = 1; sequence <= Math.max(0, ...seenSequences); sequence += 1) {
    if (!seenSequences.has(sequence)) {
      report(spec.path, 1, "missing behaviour", `B-${spec.number}.${sequence}: mark a behaviour "(withdrawn ...)" instead of deleting it`);
    }
  }

  for (const { lineNumber, line } of spec.body) {
    for (const boldMatch of line.matchAll(/\*\*([^*]+)\*\*/g)) {
      if (!isGlossaryTerm(boldMatch[1], glossaryTerms)) {
        report(spec.path, lineNumber, "term not in glossary", `"${boldMatch[1]}": define it in docs/CONTEXT.md, or do not bold it`);
      }
    }
    for (const idMatch of line.matchAll(CITED_ID)) {
      const citedId = idMatch[0];
      const known = citedId.startsWith("SPEC-")
        ? specsById.has(citedId)
        : citedId.startsWith("INV-")
          ? invariantIds.has(citedId)
          : behavioursById.has(citedId);
      if (!known) report(spec.path, lineNumber, "unknown id", citedId);
    }
  }
}

const indexPath = `${SPECS_DIRECTORY}/README.md`;
const indexedIds = new Set();
for (const row of specIndex) {
  const spec = specsById.get(row.id);
  if (indexedIds.has(row.id)) report(indexPath, row.lineNumber, "listed twice", row.id);
  indexedIds.add(row.id);
  if (!spec) {
    report(indexPath, row.lineNumber, "no such spec", `${row.id} has no file in ${SPECS_DIRECTORY}/`);
  } else if (!row.status.toLowerCase().startsWith(spec.fields.status ?? "")) {
    report(indexPath, row.lineNumber, "status mismatch", `${row.id} is "${spec.fields.status}" but listed as "${row.status}"`);
  }
}
for (const spec of specs) {
  if (!indexedIds.has(spec.id)) report(indexPath, 1, "not in index", spec.id);
}

const citedIds = new Set();
for (const citation of citations) {
  citedIds.add(citation.id);
  if (citation.id.startsWith("INV-")) {
    if (!invariantIds.has(citation.id)) {
      report(citation.path, citation.lineNumber, "unknown invariant", citation.id);
    }
    continue;
  }
  const cited = behavioursById.get(citation.id);
  if (!cited) {
    report(citation.path, citation.lineNumber, "unknown behaviour", citation.id);
  } else if (cited.behaviour.withdrawn) {
    report(citation.path, citation.lineNumber, "withdrawn behaviour", citation.id);
  } else if (!BUILDABLE_STATUSES.has(cited.spec.fields.status)) {
    report(citation.path, citation.lineNumber, `behaviour of a ${cited.spec.fields.status} spec`, `${citation.id}: tests are written only against approved specs`);
  }
}

const pendingBehaviours = [];
for (const spec of specs) {
  for (const behaviour of spec.behaviours) {
    if (behaviour.withdrawn || citedIds.has(behaviour.id)) continue;
    if (spec.fields.status === "implemented") {
      report(spec.path, behaviour.lineNumber, "no test", `${behaviour.id}: no test cites it`);
    } else if (spec.fields.status === "approved") {
      pendingBehaviours.push(behaviour.id);
    }
  }
}
for (const invariant of invariants) {
  if (!citedIds.has(invariant.id)) {
    report("CLAUDE.md", invariant.lineNumber, "no test", `${invariant.id}: no test cites it`);
  }
}

for (const problem of problems) {
  console.log(`${problem.path}:${problem.lineNumber}: ${problem.kind}: ${problem.detail}`);
}
if (pendingBehaviours.length > 0) {
  console.log(`pending (approved, no test yet): ${pendingBehaviours.join(", ")}`);
}
const behaviourCount = specs.reduce((total, spec) => total + spec.behaviours.length, 0);
const totals = `${specs.length} specs, ${behaviourCount} behaviours, ${invariants.length} invariants`;
console.log(
  problems.length === 0
    ? `check-specs: ${totals}, no problems.`
    : `check-specs: ${problems.length} problem(s); ${totals}.`,
);
process.exit(problems.length === 0 ? 0 : 1);
