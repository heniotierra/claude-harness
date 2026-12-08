#!/usr/bin/env node
// The approval gate at commit time: a commit that changes governed code must name the approved
// spec it serves in a trailer, `Spec: SPEC-03` (behaviour ids may follow: `Spec: SPEC-03
// B-03.2`), or declare itself mechanical, `Spec: mechanical`. Run by .githooks/commit-msg.
// Works for whoever makes the commit, person or agent. The lightweight profile needs no trailer.
//
// Usage: node .claude/scripts/check-commit-message.mjs <commitMessageFile> [repositoryRoot]
// Exit code 0 when the commit may go ahead, 1 when it may not, 2 on a bad argument.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isGovernedPath, readProfile } from "./repository-rules.mjs";
import { BEHAVIOUR_ID, BUILDABLE_STATUSES, SPEC_ID, readSpecs } from "./spec-model.mjs";

const SPEC_TRAILER = /^spec:\s*(.+)$/i;

const [commitMessageFile, rootArgument] = process.argv.slice(2);
if (!commitMessageFile || !existsSync(commitMessageFile)) {
  console.error("Usage: check-commit-message.mjs <commitMessageFile> [repositoryRoot]");
  process.exit(2);
}
const repositoryRoot = resolve(rootArgument ?? process.cwd());

function git(...gitArguments) {
  return spawnSync("git", ["-C", repositoryRoot, ...gitArguments], { encoding: "utf8" });
}

// A merge brings in commits that were each checked already.
if (git("rev-parse", "-q", "--verify", "MERGE_HEAD").status === 0) process.exit(0);
if (readProfile(repositoryRoot) === "lightweight") process.exit(0);

const stagedPaths = git("diff", "--cached", "--name-only").stdout.split("\n").filter(Boolean);
const governedPaths = stagedPaths.filter(isGovernedPath);
if (governedPaths.length === 0) process.exit(0);

const messageLines = readFileSync(commitMessageFile, "utf8")
  .split("\n")
  .filter((line) => !line.startsWith("#"));
const trailerValues = messageLines
  .map((line) => line.match(SPEC_TRAILER)?.[1].trim())
  .filter(Boolean);

const refusals = [];
if (trailerValues.length === 0) {
  refusals.push(
    `This commit changes ${governedPaths[0]}${governedPaths.length > 1 ? ` and ${governedPaths.length - 1} more` : ""}, ` +
      "but its message names no spec. Add a trailer line: `Spec: SPEC-NN` (the approved spec it " +
      "serves) or `Spec: mechanical` (a change that needs no spec, as defined in CLAUDE.md, \"Approval gate and development method\").",
  );
}

const specsById = new Map(readSpecs(repositoryRoot).map((spec) => [spec.id, spec]));
const behaviourIds = new Map(
  [...specsById.values()].flatMap((spec) => spec.behaviours.map((behaviour) => [behaviour.id, behaviour])),
);
for (const trailerValue of trailerValues) {
  if (trailerValue.toLowerCase() === "mechanical") continue;
  const citedSpecIds = trailerValue.match(SPEC_ID) ?? [];
  if (citedSpecIds.length === 0) {
    refusals.push(`"Spec: ${trailerValue}" names no spec. Write \`Spec: SPEC-NN\` or \`Spec: mechanical\`.`);
  }
  for (const specId of citedSpecIds) {
    const spec = specsById.get(specId);
    if (!spec) {
      refusals.push(`${specId} does not exist in docs/specs/.`);
    } else if (!BUILDABLE_STATUSES.has(spec.fields.status)) {
      refusals.push(`${specId} is "${spec.fields.status}". Code is committed only against an approved spec.`);
    }
  }
  for (const behaviourId of trailerValue.match(BEHAVIOUR_ID) ?? []) {
    const behaviour = behaviourIds.get(behaviourId);
    if (!behaviour) refusals.push(`${behaviourId} does not exist.`);
    else if (behaviour.withdrawn) refusals.push(`${behaviourId} was withdrawn.`);
  }
}

if (refusals.length > 0) {
  console.error(["Commit refused by the spec check (.githooks/commit-msg):", ...refusals].join("\n- "));
  process.exit(1);
}
process.exit(0);
