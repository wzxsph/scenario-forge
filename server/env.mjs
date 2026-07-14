import { readFile } from "node:fs/promises";

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export async function loadEnvironmentFile(filePath) {
  if (!filePath) return { loaded: false, path: null, keys: [] };
  const content = await readFile(filePath, "utf8");
  const loadedKeys = [];
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const normalized = trimmed.startsWith("export ") ? trimmed.slice(7) : trimmed;
    const separator = normalized.indexOf("=");
    if (separator <= 0) continue;
    const key = normalized.slice(0, separator).trim();
    const value = unquote(normalized.slice(separator + 1));
    if (!/^[A-Z_][A-Z0-9_]*$/i.test(key)) continue;
    if (process.env[key] == null || process.env[key] === "") {
      process.env[key] = value;
      loadedKeys.push(key);
    }
  }
  return { loaded: true, path: filePath, keys: loadedKeys };
}
