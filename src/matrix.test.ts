import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

const directories: string[] = [];
const hook = path.resolve("hooks/praxis.mjs");

function tempProject(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "praxis-matrix-"));
  directories.push(directory);
  mkdirSync(path.join(directory, ".praxis"));
  mkdirSync(path.join(directory, "src"));
  return directory;
}

function note(project: string, body: string): void {
  writeFileSync(path.join(project, ".praxis", "progress.md"), body);
}

function confirm(project: string): void {
  note(project, "Status: confirmed\nTopic: where the data lives\nBypass: none\n");
  writeFileSync(path.join(project, ".praxis", "decisions.md"), `## Decision
Topic: where the data lives
Their sentence:
One file on this computer.
Problem:
The file can be overwritten.
Reply:
I would keep a copy.
Proposal:
A database next to the app.
Options: keep theirs | take the proposal | mix the two
Choice: keep theirs
Reason:
One file is enough for now.
Prediction:
It writes the note to a file.
## End
`);
}

function gate(project: string, input: unknown): { permission: string } {
  const result = spawnSync(process.execPath, [hook, "gate"], {
    input: JSON.stringify(input),
    encoding: "utf8",
    env: { ...process.env, CURSOR_PROJECT_DIR: project, PRAXIS_STATE_DIR: path.join(project, ".praxis-state") },
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout) as { permission: string };
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("hook edit matrix", () => {
  it("follows the pending, bypass, confirmed, and marker rows", () => {
    const project = tempProject();
    note(project, "Status: pending\nTopic: where the data lives\nBypass: none\n");
    assert.equal(gate(project, { tool_name: "Write", tool_input: { path: "src/app.ts", contents: "export const started = true;\n" } }).permission, "deny");
    assert.equal(gate(project, { tool_name: "Write", tool_input: { path: ".praxis/map.md", contents: "# Map\n" } }).permission, "allow");

    note(project, "Status: pending\nTopic: where the data lives\nBypass: one-step\n");
    assert.equal(gate(project, { tool_name: "Write", tool_input: { path: "src/app.ts", contents: "export const started = true;\n" } }).permission, "allow");

    confirm(project);
    writeFileSync(path.join(project, "src", "store.ts"), "export const mark = \"TODO(praxis:Where the data lives)\";\n");
    assert.equal(gate(project, { tool_name: "Write", tool_input: { path: "src/plain.ts", contents: "export const plain = true;\n" } }).permission, "allow");
    assert.equal(gate(project, {
      tool_name: "StrReplace",
      tool_input: { path: "src/store.ts", old_string: "export const mark", new_string: "export const mark" },
    }).permission, "allow");
    assert.equal(gate(project, {
      tool_name: "StrReplace",
      tool_input: { path: "src/store.ts", old_string: "TODO(praxis:Where the data lives)", new_string: "done" },
    }).permission, "deny");
  });

  it("covers paths, missing input, new files, delete, and marker shapes", () => {
    const project = tempProject();
    note(project, "Status: pending\nTopic: where the data lives\nBypass: none\n");
    assert.equal(gate(project, { tool_name: "Write", tool_input: { path: "src\\app.ts", contents: "export const started = true;\n" } }).permission, "deny");
    assert.equal(gate(project, { tool_name: "Write", tool_input: { path: path.join(project, "src", "app.ts"), contents: "export const started = true;\n" } }).permission, "deny");
    assert.equal(gate(project, { tool_name: "Write" }).permission, "deny");
    assert.equal(gate(project, { tool_name: "StrReplace", tool_input: { path: "src/missing.ts", old_string: "a", new_string: "b" } }).permission, "deny");
    assert.equal(gate(project, { tool_name: "Write", tool_input: { path: "src/new.ts", contents: "export const created = true;\n" } }).permission, "deny");

    confirm(project);
    assert.equal(gate(project, { tool_name: "Write", tool_input: { path: "src/new.ts", contents: "export const created = true;\n" } }).permission, "allow");
    assert.equal(gate(project, { tool_name: "Write", tool_input: { path: "src/Store.ts", contents: "export const other = true;\n" } }).permission, "allow");
    writeFileSync(path.join(project, "src", "store.ts"), `export function saveNote(): string {
  // TODO(praxis:Where the data lives)
  return "";
}
`);
    assert.equal(gate(project, {
      tool_name: "StrReplace",
      tool_input: { path: "src/store.ts", old_string: "return \"\";", new_string: "return \"notes\";" },
    }).permission, "deny");
    assert.equal(gate(project, { tool_name: "Delete", tool_input: { path: "src/store.ts" } }).permission, "deny");
    assert.equal(gate(project, { tool_name: "Delete", tool_input: { path: "src/Store.ts" } }).permission, "allow");

    writeFileSync(path.join(project, "src", "quoted.ts"), "export const mark = \"TODO(praxis:where's-data)\";\n");
    assert.equal(gate(project, {
      tool_name: "StrReplace",
      tool_input: { path: "src/quoted.ts", old_string: "TODO(praxis:where's-data)", new_string: "done" },
    }).permission, "deny");
    writeFileSync(path.join(project, "src", "both.ts"), `export function saveNote(): string {
  throw new Error("TODO(praxis:Where the data lives)");
}
export function listNotes(): string {
  throw new Error("TODO(praxis:Where the data lives)");
}
`);
    assert.equal(gate(project, {
      tool_name: "StrReplace",
      tool_input: {
        path: "src/both.ts",
        old_string: "export function listNotes(): string {\n  throw new Error(\"TODO(praxis:Where the data lives)\");\n}",
        new_string: "export function listNotes(): string {\n  return \"\";\n}",
      },
    }).permission, "deny");
  });

  it("denies a patch or notebook edit that hits a marker", () => {
    const project = tempProject();
    confirm(project);
    writeFileSync(path.join(project, "src", "store.ts"), "export const mark = \"TODO(praxis:Where the data lives)\";\n");
    const remove = [
      "*** Begin Patch",
      "*** Update File: src/store.ts",
      "@@",
      "-export const mark = \"TODO(praxis:Where the data lives)\";",
      "+export const mark = \"done\";",
      "*** End Patch",
    ].join("\n");
    assert.equal(gate(project, { tool_name: "ApplyPatch", tool_input: { command: remove } }).permission, "deny");

    writeFileSync(path.join(project, "src", "plain.ts"), "export const plain = true;\n");
    const elsewhere = [
      "*** Begin Patch",
      "*** Update File: src/plain.ts",
      "@@",
      "-export const plain = true;",
      "+export const plain = false;",
      "*** End Patch",
    ].join("\n");
    assert.equal(gate(project, { tool_name: "ApplyPatch", tool_input: { patch: elsewhere } }).permission, "allow");

    writeFileSync(path.join(project, "notes.ipynb"), "{\"cells\":[{\"source\":[\"# TODO(praxis:Where the data lives)\\n\"]}]}\n");
    assert.equal(gate(project, {
      tool_name: "EditNotebook",
      tool_input: {
        target_notebook: "notes.ipynb",
        cell_idx: 0,
        is_new_cell: false,
        cell_language: "python",
        old_string: "# TODO(praxis:Where the data lives)\n",
        new_string: "print('done')\n",
      },
    }).permission, "deny");
  });

  it("appends raw hook input only when PRAXIS_DEBUG_INPUT is a file", () => {
    const project = tempProject();
    note(project, "Status: confirmed\nTopic: where the data lives\nBypass: none\n");
    const capture = path.join(project, "capture.log");
    const input = { tool_name: "Write", tool_input: { path: "src/plain.ts", contents: "export const plain = true;\n" } };
    const result = spawnSync(process.execPath, [hook, "gate"], {
      input: JSON.stringify(input),
      encoding: "utf8",
      env: { ...process.env, CURSOR_PROJECT_DIR: project, PRAXIS_STATE_DIR: path.join(project, ".praxis-state"), PRAXIS_DEBUG_INPUT: capture },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(capture, "utf8"), /"tool_name":"Write"/);
  });
});
