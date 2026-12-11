export function decisionMatches(decision, token) {
  const value = typeof token === "string" ? token.trim() : "";
  if (value.length === 0 || decision === null || typeof decision !== "object") return false;
  if (decision.topic === value) return true;
  return typeof decision.decisionId === "string" && decision.decisionId.length > 0 && decision.decisionId === value;
}

export function findDecision(decisions, token) {
  if (!Array.isArray(decisions)) return null;
  return decisions.find((decision) => decisionMatches(decision, token)) ?? null;
}

export function reviewDecisionKey(block) {
  const body = String(block ?? "").split(/^## End[ \t]*$/m)[0] ?? "";
  return {
    topic: field(body, "Topic"),
    decisionId: field(body, "Decision ID"),
  };
}

function field(body, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}:[ \\t]*(.*)$`, "m").exec(body)?.[1]?.trim() ?? "";
}
