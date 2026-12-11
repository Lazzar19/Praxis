# Praxis

**Status:** Experimental (0.1.0, pre-release). Not published to the Cursor marketplace.

Praxis is a Cursor plugin for chat-first learning. A student describes what they want to build in the Agent chat they already have open. The plugin asks them to choose, one decision at a time, before that choice becomes code.

The student states the architecture in their own words. Praxis names one problem in that sentence and puts one proposal beside it. The student then chooses, with **AskQuestion**: keep theirs, take the proposal, or mix the two. That choice is the decision.

Display name: **Praxis**. Package name: `learn-coach`. There is no setup command inside a student project.

## Quick start

The first successful result is the on-or-off question. These steps are enough. The source tree and the retired MCP path are for people changing this repository.

1. **Install.** From this repository, run `npm run plugin:install`. The manual copy is under [Try Praxis as a student](#try-praxis-as-a-student).
2. **Reload.** **Developer: Reload Window**.
3. **Enable.** **Customize** → enable **Praxis**.
4. **Open a new Agent chat** in a student project. This repository is not that project.
5. **Ask to build something.**
6. **See the first AskQuestion.** It offers two options: turn Praxis on for this project, or leave it off.

Choosing on starts the debate. Choosing off keeps no notes.

## Status and roadmap

| | |
|---|---|
| Status | Experimental, version 0.1.0, pre-release |
| Marketplace | Not available |

**What works.** A project turns Praxis on or off. A build request gets their architecture sentence, one problem, and one proposal, then an AskQuestion to keep theirs, take the proposal, or mix the two. While that decision is open, project edits are refused. After confirmation, a source edit waits until that decision is recorded with its prediction. One marked function is left for the student, as `TODO(praxis:storage-001)`; a topic string still resolves. An edit inside that function is refused while the marker stays. The review records `Matched`, decision alignment, prediction alignment, and evidence. An existing repository gets a map. `Tests: run` cites a bounded JavaScript test run (`.js`, `.mjs`, `.cjs`). Stop writes `.praxis/export/`, with `reviews` and `decisions` counted separately. The decision timeline is `.praxis/timeline.md`, opened beside the chat. A project that was left off turns on later with `/start-praxis`. Deleting `.praxis/` does not ask the on-or-off question again. `/stop-praxis` turns it off again and leaves the decision notes in place. After a review, a later chat asks one recall question: it holds, or it does not hold. A later yes overrides an earlier no, and a later decision can supersede an earlier one. If it does not hold, the next beat is their sentence about what changed. The next session names the goal and the architecture already in the tree, and that reading is not their sentence. Install, update, status, rollback, and uninstall are local commands.

**What is retired.** The MCP server, the question card, the YAML quiz, and `scaffold_todos` stay in the repository for tests. Students do not use them. See [Retired compatibility path](#retired-compatibility-path).

**What is planned.** [PLAN.md](PLAN.md) lists the rest under Later: publishing to the Cursor marketplace and fading hints across projects.

## Demo

A screen recording of a real Cursor session is not included yet. The **illustrative chat transcript** below shows the conversation, and the **captured hook run** shows what the plugin actually enforces on disk.

<!-- Owner: add a real session recording as docs/demo.gif when available. -->

### Illustrative chat transcript (not captured)

Family expense tracker — shapes match [`rules/praxis.mdc`](rules/praxis.mdc); wording is an example only.

| Turn | Who | Content |
|------|-----|---------|
| 1 | Student | "Build an expense tracker for our family. A JSON file on the laptop is enough, with no accounts." |
| 2 | Agent | Restates that sentence. One problem: someone else on that laptop can open the file and change an expense. |
| 3 | Student | "I would hide the file, but they can still find it." |
| 4 | Agent (AskQuestion) | Proposal beside that sentence: SQLite on the same laptop, still no accounts. Options: keep theirs, take the proposal, or mix the two. |
| 5 | Student | Takes the proposal. Reason: SQL queries and offline use for the family budget. |
| 6 | Agent | Asks for one prediction sentence before code. |
| 7 | Student | "It saves a new expense and returns its generated id." |
| 8 | Agent | Writes scaffolding and leaves `saveExpense` with `TODO(praxis:storage-001)` in the body. **Do not ask Praxis to remove or implement the marked function.** The marker is the boundary between generated scaffolding and the student's implementation. |
| 9 | Student | Implements `saveExpense` in the editor. |
| 10 | Agent | Reviews the chosen architecture and the prediction. Records `Matched: yes`, `partial`, `no`, or `blocked`, plus Decision alignment, Prediction alignment, and evidence. |

The marker uses the decision's Decision ID, as in `TODO(praxis:storage-001)`. A topic string still resolves.

### Captured hook run (real `node hooks/praxis.mjs …`)

Reproduce from the plugin root:

```bash
npm run demo
npm run demo -- --keep
```

The script creates a throwaway project under `/tmp`, drives `session`, `gate`, and `stop` with the same stdin JSON shapes as the tests, checks results, and cleans up. `--keep` leaves that directory. The full transcript is written to [`docs/demo-run.txt`](docs/demo-run.txt). Paths under `/tmp/…` vary per run. In a real session, **`Matched: yes` / `no` in `.praxis/review.md` is written by the model** ([`rules/praxis.mdc`](rules/praxis.mdc)); hooks only **read** `review.md` and may generate `.praxis/report.md` on `stop` / `session`. The demo driver **simulates** the model by writing `review.md` before the final `stop` — that step is not a hook.

Trimmed excerpts (from a real run; `…` omits the rest of the on/off guidance):

```
=== 1 session ===
stdout JSON keys: additional_context
...
This project has not chosen Praxis yet.
...
two options: turn Praxis on for this project, or leave it off.

=== 2 gate Write (leave Praxis off) ===
{"permission":"deny","user_message":"Praxis is off for this project. No notes are kept.",...}

=== 5 gate StrReplace (marker removal) ===
{"permission":"deny","user_message":"Praxis left TODO(praxis:Where the data lives) for you to write.",...}

=== 6 stop (report.md, after the driver wrote review.md and the student code) ===
# Review
...
Matched: yes
```

## Example session

The [Demo](#demo) table is the narrative version of one round: their sentence, one problem, one proposal, then the choice. The hook demo uses this stub (same pattern as [`src/review.test.ts`](src/review.test.ts)):

```typescript
export function saveExpense(): number {
  throw new Error("TODO(praxis:storage-001)");
}
```

## Try Praxis as a student

You need a **student project folder** (any workspace that is not this plugin repository). Do **not** run `npm install` in the student project.

### Install the plugin (copy, not symlink)

**Praxis can block project edits while a learning decision is open.**

From this repository, `npm run plugin:install` copies the plugin into place and keeps the previous copy for `npm run plugin:rollback`. `npm run plugin:update`, `plugin:status`, `plugin:uninstall`, and `plugin:package` are the other commands. Details are in [docs/distribution.md](docs/distribution.md).

Cursor loads local plugins from `~/.cursor/plugins/local/<name>/`. The tree must include [`.cursor-plugin/plugin.json`](.cursor-plugin/plugin.json), [`hooks/hooks.json`](hooks/hooks.json) with scripts under `hooks/`, and [`rules/praxis.mdc`](rules/praxis.mdc).

Copy the entire [Lazzar19/Praxis](https://github.com/Lazzar19/Praxis) clone (folder name is usually `Praxis`). Do not symlink a checkout that resolves outside `local/`: [Cursor docs](https://cursor.com/docs/plugins#test-plugins-locally).

`rsync --delete` and `robocopy /MIR` mirror into the destination and **remove extra files only under** `~/.cursor/plugins/local/praxis`, not your clone. **Prefer `robocopy /MIR` over `Copy-Item .\*` on Windows** — a plain copy would also drag `.git` and `node_modules` unless you exclude them by hand.

**Unix / macOS** (from clone root, or `SOURCE=/path/to/Praxis`):

```bash
SOURCE="${SOURCE:-$PWD}"
DEST="$HOME/.cursor/plugins/local/praxis"
mkdir -p "$DEST"
rsync -a --delete --exclude node_modules --exclude .git --exclude dist \
  "$SOURCE/" "$DEST/"
```

**Windows (PowerShell)** (from clone root, or `$Source = 'C:\path\to\Praxis'`):

```powershell
$Source = if ($Source) { $Source } else { (Get-Location).Path }
$Dest   = "$env:USERPROFILE\.cursor\plugins\local\praxis"
New-Item -ItemType Directory -Force -Path $Dest | Out-Null
robocopy $Source $Dest /MIR /XD node_modules .git dist
# exit codes 0–7 = success
```

`.cursor-plugin/plugin.json` must live at `local/praxis/.cursor-plugin/`, not `local/praxis/Praxis/.cursor-plugin/`.

### Enable and start

Follow [Quick start](#quick-start). Enable Praxis from **Customize** for the account, then open a different project and a new Agent chat. The first AskQuestion is on or off.

**Praxis does not run in this source repo.** Hooks detect `.cursor-plugin/plugin.json` plus `rules/praxis.mdc` and skip student map/export behavior here.

**Reset a session:** in the student project, delete `.praxis/`, optionally `DECISIONS.md`, then open a **new** Agent chat. Hooks do not delete stale `DECISIONS.md` when notes are gone. For a project that was left off, use `/start-praxis`. Deleting `.praxis/` does not re-ask.

## What the student meets

A build request starts a debate, one round at a time. Praxis takes their architecture sentence, names one problem in it, and puts one proposal beside that sentence. They keep theirs, take the proposal, or mix the two. Level is one short question and is not a debate. The stack, where data lives, who may see or change it, and how it ships are the other rounds, plus a decision their prompt opens. One answer does not close two topics.

Reasons, the reply to the problem, and the proposal are stored verbatim. A reason that fits another option gets one retry.

The first question in a new project is a choice: turn Praxis on, or leave it off. Off keeps no `.praxis` directory and no notes. Asking in chat to turn Praxis on is when that directory and the debate begin.

**Skips:** named small edits. These bypass scopes all expire at stop: `one-step`, `one-edit`, `one-file`, `one-build-step`, `documentation-only`, `test-only`.

Existing code triggers a map under `.praxis/map.md` before new questions (see [How it works](#how-it-works)).

After confirmation: one prediction sentence, then code with one `TODO(praxis:storage-001)` function for the student. A topic string still resolves. Review compares the implementation to the prediction.

## Session lifecycle

1. Student opens a **new** Agent chat and asks to build or change something substantial.
2. **sessionStart** hook runs. A project with no choice is asked on or off, and `.praxis` is not created yet. Off stays quiet with no notes. On writes `.praxis/progress.md` and the next beat is their sentence, before any option list.
3. Model runs one debate round, then **AskQuestion** for keep, take, or mix. Confirmed blocks go to `.praxis/decisions.md`.
4. While **`Status: pending`**, **preToolUse** denies project file edits (notes and one-step bypass excepted).
5. Student confirms a step; model records **Prediction** and sets progress to **`confirmed`** when appropriate.
6. Model writes the step and leaves the **TODO(praxis:…)** marker in one function.
7. **preToolUse** denies edits that drop marker substrings until the student implements.
8. Student implements the function (marker gone).
9. Model writes `.praxis/review.md` (`Matched: yes`, `partial`, `no`, or `blocked`, with Decision alignment and Prediction alignment); **stop** / **session** may refresh `.praxis/report.md` and root **DECISIONS.md**.
10. Next build request or chat continues from `.praxis/progress.md` and notes. `Level` sets explanation depth. Adaptation stays on until `Adapt: off`. Cross-project progress stays off until `Progress: on`. That record stays on this computer, and `Progress: clear` deletes it. `Tests: run` asks for a bounded test citation. Stop also writes `.praxis/export/`.

```mermaid
flowchart LR
  A[Build request] --> B{Skip debate?}
  B -->|no| C[Sentence, problem, proposal]
  C --> D[Confirm + prediction]
  D --> E[Scaffold + marker]
  E --> F[Student implements]
  F --> G[Review + export]
```

## What gets written

From [`docs/demo-session.mjs`](docs/demo-session.mjs) (expense tracker with existing `src/db.ts`):

**Before first hook run**

```text
student-project/
└── src/db.ts          # existing sample code (map scan finds it)
```

**After `session` once they turn Praxis on**

```text
student-project/
├── .praxis/
│   ├── progress.md    # Status: pending, open beat
│   ├── map.md         # Parts + Unknowns from listCodeFiles
│   └── state.json     # schema 1, refreshed from progress.md
└── src/db.ts
```

**After model writes decision + stub, then `stop`**

```text
student-project/
├── .praxis/
│   ├── progress.md    # often Status: confirmed
│   ├── decisions.md   # operational source of truth (append blocks)
│   ├── timeline.md    # confirmed decisions, in the order they were written
│   ├── map.md
│   ├── marks.md       # Topic / File / Function from TODO scan
│   ├── state.json
│   └── export/
│       ├── session.json
│       ├── review.json    # reviews empty until review.md exists
│       ├── stats.json     # reviews: review count; decisions: decision count
│       ├── stats.csv
│       ├── portfolio.md   # their words
│       └── summary.json   # reviews and decisions; omits reasons, predictions, and file paths
├── DECISIONS.md           # generated from decisions.md
└── src/
    ├── db.ts
    └── expenses.ts        # stub still contains TODO(praxis:…)
```

**After student implementation + `review.md` + `stop`**

```text
student-project/
├── .praxis/
│   ├── …              # progress, decisions, map, marks, state, export
│   ├── review.md      # Matched yes|partial|no|blocked — **model-written** (driver fakes this in the demo)
│   ├── report.md      # **hook-generated** on stop from review.md + decisions
│   └── recall.md      # Holds: yes or no, when a later chat answers
├── DECISIONS.md
└── src/expenses.ts    # marker removed — student implementation
```

`Tests: run` also writes `.praxis/tests.md`, then the line becomes `Tests: done`. The demo does not ask for that run.

Manual edits under `.praxis/` change what the **session** hook injects on the next chat (open `Topic`, `Bypass`, etc.). While `Status: pending`, edits outside `.praxis/` are refused except during `Bypass: one-step`.

## Troubleshooting

| Symptom | Things to check |
|---|---|
| No AskQuestion | Praxis enabled? **Reload Window**? Student project (not plugin repo)? **New** Agent chat? |
| Stale chat after reload | Chats started before reload — open a **new** Agent chat |
| Edit denied (`pending`) | Finish or confirm open topic in `.praxis/progress.md`, or valid one-step bypass |
| Leftover pending | [Reset a session](#try-praxis-as-a-student) |
| Plugin not loaded | `plugin.json` directly under `local/praxis/`, not nested `Praxis/` |
| Marker edit denied | Agent must not remove `TODO(praxis:…)`; student implements |
| Map duplicated paths | [Map behavior](#map-behavior) until Parts lines have descriptions |
| `DECISIONS.md` stale | Trigger **stop** / **session**; need `.praxis/decisions.md` blocks |
| Plugin changes ignored | Re-copy to `local/praxis` and reload |
| Hooks inactive | `node` on PATH for `hooks/hooks.json`; if missing, hooks do not run (undefined UI here) |

## How it works

| Piece | File | Role |
|---|---|---|
| Rule | [`rules/praxis.mdc`](rules/praxis.mdc) | Debate, prediction, marker contract |
| Session / gate | [`hooks/praxis.mjs`](hooks/praxis.mjs) | Context, `Status: pending` gate, one-step bypass |
| Record | [`hooks/record.mjs`](hooks/record.mjs) | `syncMap`, `DECISIONS.md` from notes |
| Review | [`hooks/review.mjs`](hooks/review.mjs) | Marker guard, `marks.md`, `report.md` |
| Export | [`hooks/export.mjs`](hooks/export.mjs) | `.praxis/export/` on stop |
| Tests | [`hooks/tests.mjs`](hooks/tests.mjs) | Bounded `node --test` for `.js`, `.mjs`, and `.cjs` when `Tests: run` |
| Learning | [`hooks/learn.mjs`](hooks/learn.mjs) | Level, adaptation, opt-in progress |

**Gate:** `Status: pending` blocks project edits; `.praxis/` allowed; `Bypass: one-step` allows one step; `confirmed` or empty progress does not block ([`gateEdit`](hooks/praxis.mjs)).

**Marker:** `TODO(praxis:storage-001)`, optionally `TODO(praxis:storage-001): the expected piece`. A topic string still resolves. One mark is the default. A step may leave more than one mark with the same topic, and each is counted, so removing one of them is denied. A function that still has the mark and already has some body is in progress: the mark stays, and the model is told to offer the next small step. [`protectMarkedEdit`](hooks/review.mjs) denies edits that remove a mark (see [`src/review.test.ts`](src/review.test.ts)). **Do not ask the agent to remove or finish the marked function** — that is the student's step.

### Map behavior

[`syncMap()`](hooks/record.mjs) adds each scanned file under **Parts** and also under **Unknowns** until Parts has a description that is not only a role hint. A known file gets a role hint such as `data access`, `API boundary`, `test`, `deployment`, or `package manager`. **Limits:** depth 12, max 40 files, with role files kept ahead of plain source; skips `node_modules`, `dist`, `.git`, `.praxis`. No map without matching files or in the plugin repo.

## Known limitations

- Pre-release and local install only. Marketplace distribution is not available ([PLAN.md](PLAN.md)).
- A screen recording is not in the repository. The chat table above is an example. [`docs/demo-run.txt`](docs/demo-run.txt) is the captured hook run.
- The map stops at depth 12 and 40 files. A file stays under Unknowns until its Parts line has a description.
- AskQuestion is asked by the model from the rule. The hook supplies the session note and enforces files and markers.
- Shell is not gated. A shell command can still write a file while a decision is open.
- Tests run only after `Tests: run`. The hook does not start them on its own. `Tests: run` supports plain JavaScript test files (`.js`, `.mjs`, `.cjs`) with `node --test`.
- Edits the student types in the editor, Tab completions, and inline edits do not pass through hooks.
- The search for marked functions stops at 5000 files or a depth of 20. The session says when it stops.
- [`src/path.test.ts`](src/path.test.ts): empty MCP wiring, hook sources omit retired symbols; integration without `session.json` / `questions/core.yaml`.

## Develop Praxis

Node **20+** required for `npm ci` / `npm test` and for hook scripts at runtime in Cursor.

```bash
npm ci
npm test              # shipping path, then the legacy path
npm run test:active   # rule and hooks
npm run test:legacy   # retired MCP, card, and YAML session
npm run build         # retired MCP + extension artifacts
```

No `.github` CI — run tests locally. [`package.json`](package.json): `engines.node >=20`, `vscode ^1.95.0` (extension only). Student apps need no Node.

Follow [PLAN.md](PLAN.md). Workspace rule [`.cursor/rules/no-code-before-export.mdc`](.cursor/rules/no-code-before-export.mdc): do not run the student interview against this repo.

## Retired compatibility path

These remain for **tests and compatibility only** and may be removed in a later cleanup. Students on the shipping path use the rule and hooks only. `npm run test:legacy` runs this path. `npm run test:active` runs the shipping path.

| Active | Retired |
|---|---|
| `rules/praxis.mdc` + `hooks/` | [`questions/core.yaml`](questions/core.yaml) |
| AskQuestion + `TODO(praxis:…)` | MCP [`src/server.ts`](src/server.ts): `start_session`, `next_question`, `record_answer`, `export_decisions`, `add_project_questions`, `scaffold_todos`, `review_todo` |
| Empty [`mcp.json`](mcp.json) / [`.cursor/mcp.json`](.cursor/mcp.json) | Question card [`src/extension/`](src/extension/) → `dist/extension.cjs` |
| Notes → `DECISIONS.md` via hooks | `TODO(learn-coach:…)` from `scaffold_todos`; `npm start` MCP server |
| | [`src/render.ts`](src/render.ts) **`writeExport`** writes `DECISIONS.md` and `PLAN.md` directly from YAML session state (old MCP flow only — not the hook export) |

## Repository map

| Path | Role |
|---|---|
| `.cursor-plugin/plugin.json` | Manifest |
| `rules/praxis.mdc` | Shipping rule |
| `hooks/` | Student hooks |
| `docs/demo-session.mjs` | Reproducible hook demo |
| `templates/` | `DECISIONS.md` templates for hook export |
| `src/` | Tests + retired MCP, flow, extension |
| `examples/student/` | Legacy fixture note |
| `.cursor/hooks.json` | Dev workspace hooks |
| `PLAN.md` | Plan |

## Plan

[Roadmap and locked decisions](PLAN.md).
