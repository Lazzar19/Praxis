import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { practiceTotals } from "./learn.mjs";
import { decisionMatches, findDecision, reviewDecisionKey } from "./match.mjs";
import { isPluginProject, parseDecisions } from "./record.mjs";

const VERDICT = "yes|partial|no|blocked";

export function writeExports(root, progress) {
  if (isPluginProject(root)) return false;
  const notes = readText(path.join(root, ".praxis", "decisions.md"));
  const parsed = notes.length > 0 ? parseDecisions(notes) : { goal: "", decisions: [] };
  if (parsed.decisions.length === 0) return false;
  const reviews = readReviews(readText(path.join(root, ".praxis", "review.md")), parsed.decisions);
  const tests = readTests(readText(path.join(root, ".praxis", "tests.md")));
  const directory = path.join(root, ".praxis", "export");
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, "session.json"), json(sessionExport(progress, parsed)));
  writeFileSync(path.join(directory, "review.json"), json({ reviews, tests }));
  const decisionCount = parsed.decisions.length;
  const stats = statsExport(reviews, tests, progress, decisionCount);
  writeFileSync(path.join(directory, "stats.json"), json(stats));
  writeFileSync(path.join(directory, "stats.csv"), statsCsv(reviews));
  writeFileSync(path.join(directory, "portfolio.md"), portfolio(parsed, reviews));
  writeFileSync(path.join(directory, "summary.json"), json(summary(reviews, decisionCount)));
  return true;
}

function sessionExport(progress, parsed) {
  return {
    schemaVersion: 1,
    status: progress.status,
    topic: progress.topic,
    decisionId: progress.decisionId,
    goal: parsed.goal,
    decisions: parsed.decisions.map((decision) => ({
      decisionId: decision.decisionId,
      topic: decision.topic,
      choice: decision.choice,
    })),
  };
}

function statsExport(reviews, tests, progress, decisionCount) {
  const stats = { reviews: reviews.length, decisions: decisionCount, matched: tally(reviews), tests };
  if (progress.track === "on") stats.acrossProjects = practiceTotals();
  return stats;
}

function summary(reviews, decisionCount) {
  return {
    reviews: reviews.length,
    decisions: decisionCount,
    matched: tally(reviews),
    topics: reviews.map((review) => review.topic),
  };
}

function tally(reviews) {
  const matched = { yes: 0, partial: 0, no: 0, blocked: 0 };
  for (const review of reviews) {
    if (matched[review.matched] !== undefined) matched[review.matched] += 1;
  }
  return matched;
}

function portfolio(parsed, reviews) {
  const entries = parsed.decisions.map((decision, index) => {
    const review = reviews.find((item) => decisionMatches(decision, item.topic) || decisionMatches(decision, item.decisionId));
    const matched = review ? `\nMatched: ${review.matched}` : "";
    const later = parsed.decisions.slice(index + 1).find((item) => decisionMatches(decision, item.supersedes));
    const replaced = later ? `\nSuperseded by: ${later.topic}` : "";
    return `## ${decision.topic}\nChoice: ${decision.choice}\nReason: ${decision.reason}${matched}${replaced}`;
  });
  return `# Portfolio\n\nGoal: ${parsed.goal}\n\n${entries.join("\n\n")}\n`;
}

function statsCsv(reviews) {
  const lines = ["topic,decision_id,decision_alignment,prediction_alignment,matched"];
  for (const review of reviews) {
    lines.push([review.topic, review.decisionId, review.decisionAlignment, review.predictionAlignment, review.matched].map(csvCell).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replaceAll("\"", "\"\"")}"` : text;
}

function readReviews(text, decisions) {
  return text.split(/^## Review[ \t]*$/m).slice(1).map((block) => {
    const body = block.split(/^## End[ \t]*$/m)[0] ?? "";
    const key = reviewDecisionKey(block);
    const matched = value(body, "Matched");
    if ((key.topic.length === 0 && key.decisionId.length === 0) || matched.length === 0) return null;
    const decision = findDecision(decisions, key.topic) ?? findDecision(decisions, key.decisionId);
    return {
      decisionId: decision?.decisionId ?? "",
      topic: decision?.topic ?? (key.topic.length > 0 ? key.topic : key.decisionId),
      decisionAlignment: value(body, "Decision alignment"),
      predictionAlignment: value(body, "Prediction alignment"),
      matched,
      evidence: listUnder(body, "Evidence"),
    };
  }).filter((review) => review !== null);
}

function readTests(text) {
  return {
    passed: Number(/^-\s+(\d+)\s+passed/m.exec(text)?.[1] ?? 0),
    failed: Number(/^-\s+(\d+)\s+failed/m.exec(text)?.[1] ?? 0),
  };
}

function value(body, name) {
  const match = new RegExp(`^${name}:[ \\t]*(${VERDICT})[ \\t]*$`, "im").exec(body);
  return match ? match[1].toLowerCase() : "";
}

function listUnder(body, name) {
  const match = new RegExp(`^${name}:[ \\t]*$`, "m").exec(body);
  if (!match) return [];
  const lines = [];
  for (const line of body.slice(match.index + match[0].length).split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    const item = /^- (.*)$/.exec(line);
    if (!item) break;
    lines.push(item[1]);
  }
  return lines;
}

function json(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function readText(file) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}
