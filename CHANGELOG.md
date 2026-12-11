# Changelog

## 0.1.0

Experimental pre-release. The shipping path is the always-on rule and the hooks. The MCP server, the question card, and the YAML session stay only as the legacy test path.

Praxis can block project edits while a learning decision is open.

Confirmed decisions are listed in `.praxis/timeline.md`, in the order they were written. Ask to see the timeline and that file opens beside the chat.

`/start-praxis` turns Praxis on after it was left off. The session then names the goal and the architecture already in the tree before asking for their sentence.

`/stop-praxis` turns Praxis off while it is on. Decision notes stay in `.praxis`.

After a review, a later chat asks one recall question. If the answer does not hold, the next beat is their sentence about what changed. A later yes overrides an earlier no. A later decision with `Supersedes:` closes the earlier one, and the timeline and portfolio name what replaced it.

The rule shows the `## Review` and `## Recall` blocks the hooks read. `Level`, `Adapt`, `Progress`, and `Tests` are named on `progress.md`.

An agent edit inside a marked function is refused while the marker stays. `ApplyPatch` and a notebook edit cannot drop a marker. The path is taken from the known path fields and from patch headers.

After confirmation, a source edit waits until the current decision has the debate fields and a prediction. A level decision is exempt. A `Status` line that cannot be read stays closed.

A marked function is found past the map's 40-file cap, including in a `.vue` file. A review whose topic is the Decision ID is attached to that decision. Renaming the function keeps the mark.

Choosing off writes a marker under `~/.local/state/praxis/declined/`, or in `PRAXIS_STATE_DIR` when that variable is set. Deleting `.praxis/` does not ask again; `/start-praxis` turns Praxis on. `Tests: run` runs plain JavaScript tests (`.js`, `.mjs`, `.cjs`) and does not report a failure for another extension. `stats.json` and `summary.json` count `reviews` and `decisions` separately. The marker example is `TODO(praxis:storage-001)`, and a topic still resolves.
