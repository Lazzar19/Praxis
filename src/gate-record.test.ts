import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

const directories: string[] = [];
const hook = path.resolve("hooks/praxis.mjs");

function tempProject(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "praxis-gate-record-"));
  directories.push(directory);
  mkdirSync(path.join(directory, ".praxis"));
  mkdirSync(path.join(directory, "src"));
  return directory;
}

function gate(project: string, input: unknown): { permission: string; agent_message?: string } {
  const result = spawnSync(process.execPath, [hook, "gate"], {
    input: JSON.stringify(input),
    encoding: "utf8",
    env: { ...process.env, CURSOR_PROJECT_DIR: project, PRAXIS_STATE_DIR: path.join(project, ".praxis-state") },
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout) as { permission: string; agent_message?: string };
}

function sourceEdit(project: string) {
  return gate(project, { tool_name: "Write", tool_input: { path: "src/app.ts", contents: "export const started = true;\n" } });
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("recorded decision gate", () => {
  it("denies a confirmed edit until the decision has a prediction, and allows a level decision", () => {
    const project = tempProject();
    writeFileSync(path.join(project, ".praxis", "progress.md"), "Status: confirmed\nTopic: Where the data lives\nBypass: none\n");
    const absent = sourceEdit(project);
    assert.equal(absent.permission, "deny");
    assert.match(absent.agent_message ?? "", /Record the decision in \.praxis\/decisions\.md first/);
    writeFileSync(path.join(project, ".praxis", "decisions.md"), `## Decision
Topic: Where the data lives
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
## End
`);
    const missing = sourceEdit(project);
    assert.equal(missing.permission, "deny");
    assert.match(missing.agent_message ?? "", /Prediction/);
    const notes = gate(project, { tool_name: "Write", tool_input: { path: ".praxis/map.md", contents: "# Map\n" } });
    assert.equal(notes.permission, "allow");

    writeFileSync(path.join(project, ".praxis", "decisions.md"), `## Decision
Topic: Where the data lives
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
    assert.equal(sourceEdit(project).permission, "allow");

    writeFileSync(path.join(project, ".praxis", "progress.md"), "Status: confirmed\nTopic: Their level\nBypass: none\n");
    writeFileSync(path.join(project, ".praxis", "decisions.md"), `## Decision
Topic: Their level
Their sentence:
none
Problem:
none
Reply:
none
Proposal:
none
Choice: first time
Reason:
I have not built an API before.
## End
`);
    assert.equal(sourceEdit(project).permission, "allow");
  });

  it("denies a source edit when Status cannot be read", () => {
    const project = tempProject();
    writeFileSync(path.join(project, ".praxis", "progress.md"), "Praxis: on\nStatus: pending - waiting on x\nBypass: none\n");
    assert.equal(sourceEdit(project).permission, "deny");
  });
});
