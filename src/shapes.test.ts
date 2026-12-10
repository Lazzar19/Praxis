import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

const directories: string[] = [];
const hook = path.resolve("hooks/praxis.mjs");
const rule = readFileSync(new URL("../rules/praxis.mdc", import.meta.url), "utf8");

function fenced(heading: string): string[] {
  const blocks: string[] = [];
  for (const match of rule.matchAll(/```[a-z]*\n([\s\S]*?)```/g)) {
    const body = match[1].replace(/^\n/, "");
    if (body.startsWith(heading)) blocks.push(body.trimEnd());
  }
  return blocks;
}

function fill(block: string): string {
  return block
    .replaceAll("what the code does", "The function returns the id.")
    .replaceAll("one question", "Where is the id generated?")
    .replaceAll("their answer, unchanged", "The id still comes back.");
}

function tempProject(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "praxis-shapes-"));
  directories.push(directory);
  mkdirSync(path.join(directory, ".praxis"), { recursive: true });
  mkdirSync(path.join(directory, "src"), { recursive: true });
  return directory;
}

function run(command: string, project: string): { additional_context?: string } {
  const result = spawnSync(process.execPath, [hook, command], {
    input: "{}",
    encoding: "utf8",
    env: { ...process.env, CURSOR_PROJECT_DIR: project, PRAXIS_STATE_DIR: path.join(project, ".praxis-state") },
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout || "{}") as { additional_context?: string };
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("note shapes in the rule", () => {
  it("reads a review and a recall copied from the rule", () => {
    const reviews = fenced("## Review");
    const recalls = fenced("## Recall");
    assert.equal(reviews.length, 1, "rules/praxis.mdc has no fenced ## Review block");
    assert.equal(recalls.length, 1, "rules/praxis.mdc has no fenced ## Recall block");

    const project = tempProject();
    writeFileSync(path.join(project, ".praxis", "decisions.md"), `## Decision
Topic: Where the data lives
Decision ID: storage-001
Context: Where notes are stored.
Options: keep theirs | take the proposal | mix the two
Choice: take the proposal
Date: 2026-11-13
Reason:
SQL on the laptop
Prediction:
It returns the generated id.
## End
`);
    writeFileSync(path.join(project, ".praxis", "progress.md"), "Status: confirmed\nTopic: Where the data lives\nDecision ID: storage-001\nBypass: none\n");
    writeFileSync(path.join(project, ".praxis", "marks.md"), `## Mark
Topic: Where the data lives
File: src/expenses.ts
Function: saveExpense
## End
`);
    writeFileSync(path.join(project, "src", "expenses.ts"), `export function saveExpense(): string {
  return "saved";
}
`);
    writeFileSync(path.join(project, ".praxis", "review.md"), `${fill(reviews[0])}\n`);
    run("stop", project);
    const started = run("session", project);
    const report = readFileSync(path.join(project, ".praxis", "report.md"), "utf8");
    assert.match(report, /Matched:/);
    const exported = JSON.parse(readFileSync(path.join(project, ".praxis", "export", "review.json"), "utf8")) as { reviews: unknown[] };
    assert.equal(exported.reviews.length, 1);
    assert.doesNotMatch(started.additional_context ?? "", /Review .+ against the decision/);

    writeFileSync(path.join(project, ".praxis", "recall.md"), `${fill(recalls[0])}\n`);
    const again = run("session", project);
    assert.doesNotMatch(again.additional_context ?? "", /Recall one decision/);
  });
});
