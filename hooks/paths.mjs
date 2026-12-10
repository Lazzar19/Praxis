const PATH_KEYS = ["path", "file_path", "target_file", "filePath", "target_notebook"];
const PATCH_HEADER = /^\*\*\* (?:Update|Add|Delete) File:[ \t]*(.*?)\s*$/;

export function editPaths(input) {
  const toolInput = toolBag(input?.tool_input);
  if (!toolInput) return [];
  const found = [];
  const add = (value) => {
    if (typeof value !== "string") return;
    const trimmed = value.trim();
    if (trimmed.length === 0 || found.includes(trimmed)) return;
    found.push(trimmed);
  };
  for (const key of PATH_KEYS) add(toolInput[key]);
  if (isPatchTool(input)) {
    for (const value of collectStrings(toolInput)) {
      for (const line of value.split(/\r?\n/)) {
        const header = PATCH_HEADER.exec(line.trim());
        if (header) add(unquote(header[1]));
      }
    }
  }
  return found;
}

function isPatchTool(input) {
  const name = typeof input?.tool_name === "string" ? input.tool_name : "";
  return name === "ApplyPatch" || name === "apply_patch";
}

function toolBag(value) {
  if (typeof value === "string") {
    const parsed = parseBag(value);
    return parsed ?? { patch: value };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function parseBag(value) {
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch {
    return null;
  }
  return null;
}

function unquote(value) {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const quote = trimmed[0];
    if ((quote === "\"" || quote === "'") && trimmed.endsWith(quote)) return trimmed.slice(1, -1);
  }
  return trimmed;
}

function collectStrings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}
