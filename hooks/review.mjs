import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { findDecision, reviewDecisionKey } from "./match.mjs";
import { editPaths } from "./paths.mjs";
import { findMarkedFiles, parseDecisions } from "./record.mjs";

const MARKER = /TODO\(praxis:([^)]+)\)(?::[ \t]*([^\n]*))?/g;

export function protectMarkedEdit(root, input) {
  const paths = editPaths(input);
  for (const filePath of paths) {
    const decision = protectMarkedPath(root, input, filePath);
    if (decision.permission === "deny") return decision;
  }
  return { permission: "allow" };
}

function protectMarkedPath(root, input, filePath) {
  if (filePath.length === 0 || isNotes(root, filePath) || !guardedPath(filePath)) return { permission: "allow" };
  const absolute = path.resolve(root, filePath);
  let current = "";
  try {
    current = readFileSync(absolute, "utf8");
  } catch {
    return { permission: "allow" };
  }
  const markers = markersIn(current);
  if (markers.length === 0) return { permission: "allow" };
  const located = markersInSource(current);
  const next = nextContents(input, current);
  if (spanTouched(input, current, next, located, filePath)) {
    return {
      permission: "deny",
      user_message: `Praxis left ${markers[0]} for you to write.`,
      agent_message: "The marked function is the student's. Edit outside its body, or ask them to write it.",
    };
  }
  if (next === null || markers.some((marker) => occurrences(next, marker) < occurrences(current, marker))) {
    const marker = markers[0];
    return {
      permission: "deny",
      user_message: `Praxis left ${marker} for you to write.`,
      agent_message: `The marked function is the student's. Do not remove ${marker} and do not rewrite their function.`,
    };
  }
  return { permission: "allow" };
}

function spanTouched(input, current, next, located, filePath) {
  if (next === null) return false;
  const tool = typeof input.tool_name === "string" ? input.tool_name : "";
  const toolInput = input.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  for (const marker of located) {
    const span = functionSpan(current, marker.index, filePath);
    if (!span) continue;
    if (tool === "Write") {
      const text = current.slice(span.start, span.end + 1);
      if (!next.includes(text)) return true;
      continue;
    }
    if (tool !== "StrReplace" && tool !== "Edit") continue;
    const oldString = firstString(toolInput, ["old_string", "old_str"]);
    if (oldString === null || oldString.length === 0) continue;
    const ranges = matchRanges(current, oldString, toolInput.replace_all === true);
    if (ranges.some((range) => overlaps(range, span))) return true;
  }
  return false;
}

function matchRanges(source, needle, all) {
  const ranges = [];
  let from = 0;
  while (from <= source.length) {
    const at = source.indexOf(needle, from);
    if (at === -1) return ranges;
    ranges.push({ start: at, end: at + needle.length - 1 });
    if (!all) return ranges;
    from = at + needle.length;
  }
  return ranges;
}

function overlaps(range, span) {
  return range.start <= span.end && range.end >= span.start;
}

const DOCUMENT_EXT = new Set([".md", ".mdc", ".txt", ".rst", ".adoc"]);

function guardedPath(filePath) {
  return !DOCUMENT_EXT.has(path.extname(filePath).toLowerCase());
}

export function recordPractice(root) {
  if (isPluginProject(root)) return "";
  const truncated = rememberMarks(root);
  const review = publishReview(root);
  const limit = truncated ? "Praxis stopped looking for marked functions at the file limit." : "";
  return [review, limit].filter((part) => part.length > 0).join("\n\n");
}

function rememberMarks(root) {
  const scanned = scanMarks(root);
  const merged = mergeMarks(readMarks(root), scanned.found);
  if (merged.length > 0) {
    mkdirNotes(root);
    writeFileSync(path.join(root, ".praxis", "marks.md"), renderMarks(merged));
  }
  return scanned.truncated;
}

function publishReview(root) {
  const notes = readNotes(root);
  const decisions = notes.length > 0 ? parseDecisions(notes).decisions : [];
  const verdicts = readVerdicts(root);
  const sections = [];
  const waiting = [];
  const marks = readMarks(root);
  for (const mark of marks) {
    const decision = decisionFor(decisions, mark);
    if (!decision) continue;
    let source = "";
    try {
      source = readFileSync(path.resolve(root, mark.file), "utf8");
    } catch {
      continue;
    }
    // This source names the marker so the guard in this repository still sees one.
    const markerText = `TODO(praxis:${mark.topic})`;
    const live = markersInSource(source).find((item) => sameMark(item, mark));
    if (live && markerText.startsWith("TODO(praxis:")) {
      if (isPartialBody(source, live.index, mark.file)) {
        const name = mark.functionName.length > 0 ? mark.functionName : "the marked function";
        waiting.push(`The student implementation of ${name} in ${mark.file} is in progress. The marker remains, so the learning boundary is still active. Offer the next small step. Do not write the rest of the function.`);
      }
      continue;
    }
    if (decision.prediction.length === 0) {
      waiting.push(`The decision "${decision.topic}" has no prediction. Ask for one sentence about what they expect the code to do before reviewing ${mark.functionName}.`);
      continue;
    }
    const verdict = verdictFor(verdicts, mark, marks, decision);
    if (!verdict) {
      const name = mark.functionName.length > 0 ? mark.functionName : "the marked function";
      waiting.push(`Review ${name} in ${mark.file} against the decision "${decision.topic}". Quote the choice, the reason, and the prediction. Say whether the result matched their sentence. Record it in .praxis/review.md as Matched: yes, partial, no, or blocked. Record Decision alignment and Prediction alignment. List the evidence from the code. When Matched is partial, no, or blocked, add one Next question. Do not rewrite the function. Write the result to .praxis/review.md as a ## Review block with Topic, Decision ID, Function, both alignments, Matched, Evidence, and Next question, then ## End.`);
      continue;
    }
    sections.push(renderSection(decision, mark, verdict));
  }
  if (sections.length > 0) {
    mkdirNotes(root);
    writeFileSync(path.join(root, ".praxis", "report.md"), `# Review\n\n${sections.join("\n\n")}\n`);
  }
  const published = sections.length > 0
    ? `A review is in .praxis/report.md. Tell the student whether the result matched their sentence, and quote the decision and the prediction. Do not rewrite the function.\n\n${sections.join("\n\n")}`
    : "";
  return [published, ...waiting].filter((part) => part.length > 0).join("\n\n");
}

function renderSection(decision, mark, verdict) {
  const name = mark.functionName.length > 0 ? mark.functionName : "the marked function";
  const lines = [
    `## ${decision.topic}`,
    `Choice: ${decision.choice}`,
    `Reason: ${decision.reason}`,
    `Prediction: ${decision.prediction}`,
    `Function: ${name} in ${mark.file}`,
  ];
  if (verdict.decision.length > 0) lines.push(`Decision alignment: ${verdict.decision}`);
  if (verdict.prediction.length > 0) lines.push(`Prediction alignment: ${verdict.prediction}`);
  lines.push(`Matched: ${verdict.matched}`);
  if (verdict.evidence.length > 0) lines.push(`Evidence:\n${verdict.evidence.map((item) => `- ${item}`).join("\n")}`);
  if (verdict.next.length > 0) lines.push(`Next question:\n${verdict.next.map((item) => `- ${item}`).join("\n")}`);
  return lines.join("\n");
}

function scanMarks(root) {
  const listed = findMarkedFiles(root);
  const found = [];
  for (const file of listed.files) {
    let source = "";
    try {
      source = readFileSync(path.join(root, file), "utf8");
    } catch {
      continue;
    }
    for (const mark of markersInSource(source)) found.push({ ...mark, file });
  }
  return { found, truncated: listed.truncated };
}

function markersInSource(source) {
  const found = [];
  const seen = new Map();
  for (const match of source.matchAll(MARKER)) {
    const topic = match[1];
    const description = cleanDescription(match[2] ?? "");
    const identity = `${topic}\0${description}`;
    const occurrence = seen.get(identity) ?? 0;
    seen.set(identity, occurrence + 1);
    found.push({
      topic,
      description,
      functionName: functionNameBefore(source, match.index ?? 0),
      index: match.index ?? 0,
      occurrence,
    });
  }
  return found;
}

function cleanDescription(raw) {
  return raw.trim().replace(/["'`)\];,]+$/g, "").trim();
}

function sameMark(live, mark) {
  return live.topic === mark.topic
    && live.description === (mark.description ?? "")
    && (live.occurrence ?? 0) === (mark.occurrence ?? 0);
}

const BRACE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".java", ".go", ".rs", ".cs", ".cpp", ".cc", ".c", ".h", ".hpp", ".swift", ".kt", ".php"]);

export function functionSpan(source, markerIndex, filePath) {
  const ext = path.extname(String(filePath ?? "")).toLowerCase();
  if (ext === ".py") return pythonSpan(source, markerIndex);
  if (BRACE_EXT.has(ext)) return braceSpan(source, markerIndex);
  return null;
}

function braceSpan(source, markerIndex) {
  const open = source.lastIndexOf("{", markerIndex);
  if (open === -1) return null;
  let depth = 0;
  for (let cursor = open; cursor < source.length; cursor += 1) {
    if (source[cursor] === "{") depth += 1;
    else if (source[cursor] === "}") {
      depth -= 1;
      if (depth === 0) return { start: open, end: cursor };
    }
  }
  return null;
}

function pythonSpan(source, markerIndex) {
  const starts = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === "\n") starts.push(index + 1);
  }
  let markerLine = starts.length - 1;
  for (let index = 0; index < starts.length; index += 1) {
    const next = index + 1 < starts.length ? starts[index + 1] : source.length + 1;
    if (markerIndex < next) {
      markerLine = index;
      break;
    }
  }
  const lineText = (index) => source.slice(starts[index], starts[index + 1] ?? source.length).replace(/\r?\n$/, "");
  let defLine = -1;
  for (let index = markerLine; index >= 0; index -= 1) {
    if (/^[ \t]*(?:async[ \t]+)?def[ \t]+/.test(lineText(index))) {
      defLine = index;
      break;
    }
  }
  if (defLine === -1) return null;
  const indent = (/^[ \t]*/.exec(lineText(defLine)) ?? [""])[0].length;
  let last = defLine;
  for (let index = defLine + 1; index < starts.length; index += 1) {
    const text = lineText(index);
    if (text.trim().length === 0) continue;
    const lineIndent = (/^[ \t]*/.exec(text) ?? [""])[0].length;
    if (lineIndent > indent) last = index;
    else break;
  }
  const endExclusive = last + 1 < starts.length ? starts[last + 1] : source.length;
  const end = endExclusive - 1;
  if (end < starts[defLine]) return null;
  return { start: starts[defLine], end };
}

function bodyInside(source, span, filePath) {
  if (path.extname(String(filePath ?? "")).toLowerCase() === ".py") {
    const text = source.slice(span.start, span.end + 1);
    const newline = text.indexOf("\n");
    return newline === -1 ? "" : text.slice(newline + 1);
  }
  return source.slice(span.start + 1, span.end);
}

function isPartialBody(source, index, filePath) {
  const span = functionSpan(source, index, filePath);
  if (!span) return false;
  const ext = path.extname(String(filePath ?? "")).toLowerCase();
  const comments = ext === ".py" ? /#[^\n]*/g : /\/\/[^\n]*/g;
  const stripped = bodyInside(source, span, filePath)
    .replace(/throw\s+new\s+Error\(\s*(["'`])TODO\(praxis:[^)]+\)(?::[^\n]*?)?\1\s*\)\s*;?/g, "")
    .replace(/raise\s+NotImplementedError\(\s*(["'`])TODO\(praxis:[^)]+\)(?::[^\n]*?)?\1\s*\)/g, "")
    .replace(/panic\(\s*(["'`])TODO\(praxis:[^)]+\)(?::[^\n]*?)?\1\s*\)/g, "")
    .replace(/TODO\(praxis:[^)]+\)(?::[^\n]*)?/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(comments, "")
    .replace(/[{}()\s;]/g, "");
  return stripped.length > 0;
}

const SKIP_NAMES = new Set(["if", "for", "while", "switch", "catch", "function", "with", "do"]);

function functionNameBefore(source, index) {
  const lines = source.slice(0, index).split(/\r?\n/).slice(-30).reverse();
  for (const line of lines) {
    const declared = /(?:async[ \t]+)?(?:function|func|def|fn|fun)\s+([A-Za-z_][\w]*)/.exec(line);
    if (declared) return declared[1];
    if (line.includes("=>")) {
      const arrow = /\b(?:const|let)\s+([A-Za-z_][\w]*)\s*=/.exec(line);
      if (arrow) return arrow[1];
    }
    const header = /^[ \t]*(?:export[ \t]+)?(?:public[ \t]+|private[ \t]+|protected[ \t]+|static[ \t]+)*(async[ \t]+)?([A-Za-z_][\w]*)\s*\([^)]*\)/.exec(line);
    if (!header || SKIP_NAMES.has(header[2])) continue;
    if (header[1] || /\)[ \t]*\{/.test(line)) return header[2];
  }
  return "";
}

function mergeMarks(previous, found) {
  const byKey = new Map();
  for (const mark of previous) byKey.set(markKey(mark), mark);
  for (const mark of found) byKey.set(markKey(mark), { ...mark, description: mark.description ?? "" });
  return [...byKey.values()].sort((left, right) => markKey(left).localeCompare(markKey(right)));
}

function markKey(mark) {
  return `${mark.topic}\0${mark.file}\0${mark.description ?? ""}\0${mark.occurrence ?? 0}`;
}

function readMarks(root) {
  let text = "";
  try {
    text = readFileSync(path.join(root, ".praxis", "marks.md"), "utf8");
  } catch {
    return [];
  }
  return text.split(/^## Mark[ \t]*$/m).slice(1).map(parseMark).filter((mark) => mark !== null);
}

function parseMark(block) {
  const body = block.split(/^## End[ \t]*$/m)[0] ?? "";
  const field = (name) => {
    const match = new RegExp(`^${name}:[ \t]*(.*)$`, "m").exec(body);
    return match ? match[1] : "";
  };
  const topic = field("Topic");
  const file = field("File");
  if (topic.length === 0 || file.length === 0) return null;
  const occurrence = Number(field("Occurrence"));
  return {
    topic,
    file,
    functionName: field("Function"),
    description: field("Description"),
    occurrence: Number.isInteger(occurrence) && occurrence >= 0 ? occurrence : 0,
  };
}

function renderMarks(marks) {
  const blocks = marks.map((mark) => {
    const description = mark.description && mark.description.length > 0 ? `\nDescription: ${mark.description}` : "";
    return `## Mark
Topic: ${mark.topic}
File: ${mark.file}
Function: ${mark.functionName}${description}
Occurrence: ${mark.occurrence ?? 0}
## End`;
  });
  return `${blocks.join("\n\n")}\n`;
}

function readVerdicts(root) {
  let text = "";
  try {
    text = readFileSync(path.join(root, ".praxis", "review.md"), "utf8");
  } catch {
    return new Map();
  }
  const verdicts = new Map();
  for (const block of text.split(/^## Review[ \t]*$/m).slice(1)) {
    const body = block.split(/^## End[ \t]*$/m)[0] ?? "";
    const key = reviewDecisionKey(block);
    const functionName = /^Function:[ \t]*(.*)$/m.exec(body)?.[1] ?? "";
    const verdict = readVerdictBlock(body);
    const tokens = [...new Set([key.topic, key.decisionId].filter((item) => item.length > 0))];
    if (tokens.length === 0 || !verdict) continue;
    for (const token of tokens) {
      verdicts.set(functionName.length > 0 ? `${token}\0${functionName}` : `${token}\0`, verdict);
    }
  }
  return verdicts;
}

const VERDICT = "yes|partial|no|blocked";

function readVerdictBlock(body) {
  const matched = new RegExp(`^Matched:[ \\t]*(${VERDICT})[ \\t]*$`, "im").exec(body)?.[1]?.toLowerCase() ?? "";
  const decision = new RegExp(`^Decision alignment:[ \\t]*(${VERDICT})[ \\t]*$`, "im").exec(body)?.[1]?.toLowerCase() ?? "";
  const prediction = new RegExp(`^Prediction alignment:[ \\t]*(${VERDICT})[ \\t]*$`, "im").exec(body)?.[1]?.toLowerCase() ?? "";
  const overall = matched || prediction;
  if (overall.length === 0 && decision.length === 0) return null;
  return {
    matched: overall || decision,
    decision,
    prediction,
    evidence: listUnder(body, "Evidence"),
    next: listUnder(body, "Next question"),
  };
}

function listUnder(body, name) {
  const match = new RegExp(`^${name}:[ \\t]*$`, "m").exec(body);
  if (!match) return [];
  const lines = [];
  for (const line of body.slice(match.index + match[0].length).split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    const item = /^- (.*)$/.exec(line);
    if (item) {
      lines.push(item[1]);
      continue;
    }
    break;
  }
  return lines;
}

function decisionFor(decisions, mark) {
  return findDecision(decisions, mark.topic);
}

function verdictFor(verdicts, mark, marks, decision) {
  const names = [mark.topic, decision.topic, decision.decisionId].filter((item) => item.length > 0);
  for (const name of names) {
    if (mark.functionName.length > 0) {
      const specific = verdicts.get(`${name}\0${mark.functionName}`);
      if (specific) return specific;
    }
  }
  const siblings = marks.filter((item) => item.topic === mark.topic);
  if (siblings.length !== 1) return undefined;
  for (const name of names) {
    const general = verdicts.get(`${name}\0`);
    if (general) return general;
  }
  return undefined;
}

function readNotes(root) {
  try {
    return readFileSync(path.join(root, ".praxis", "decisions.md"), "utf8");
  } catch {
    return "";
  }
}

function markersIn(source) {
  return [...source.matchAll(MARKER)].map((match) => match[0]);
}

function occurrences(source, marker) {
  let count = 0;
  let from = 0;
  while (from <= source.length) {
    const at = source.indexOf(marker, from);
    if (at === -1) return count;
    count += 1;
    from = at + marker.length;
  }
  return count;
}

function nextContents(input, current) {
  const tool = typeof input.tool_name === "string" ? input.tool_name : "";
  const toolInput = input.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  if (tool === "Delete") return "";
  if (tool === "Write") return firstString(toolInput, ["contents", "content"]);
  if (tool === "StrReplace" || tool === "Edit") {
    const oldString = firstString(toolInput, ["old_string", "old_str"]);
    const newString = firstString(toolInput, ["new_string", "new_str"]);
    if (oldString === null || newString === null) return null;
    if (!current.includes(oldString)) return current;
    return toolInput.replace_all === true ? current.replaceAll(oldString, newString) : current.replace(oldString, newString);
  }
  return null;
}

function firstString(toolInput, keys) {
  for (const key of keys) {
    const value = toolInput[key];
    if (typeof value === "string") return value;
  }
  return null;
}

function isNotes(root, filePath) {
  const notes = path.resolve(root, ".praxis");
  const resolved = path.resolve(root, filePath);
  return resolved === notes || resolved.startsWith(`${notes}${path.sep}`);
}

function isPluginProject(root) {
  return existsSync(path.join(root, ".cursor-plugin", "plugin.json"))
    && existsSync(path.join(root, "rules", "praxis.mdc"));
}

function mkdirNotes(root) {
  mkdirSync(path.join(root, ".praxis"), { recursive: true });
}
