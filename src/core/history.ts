// history.ts
// Persistent prompt history stored at ~/.config/agyui/history.json (capped at 100 entries)

import fs from "node:fs";
import path from "node:path";
import { getConfigDir } from "./config.ts";

export const MAX_PROMPT_HISTORY = 100;

export function getHistoryFilePath(overrideDir?: string): string {
  return path.join(getConfigDir(overrideDir), "history.json");
}

/** Load persisted prompt history safely; returns `[]` on missing or corrupt file. */
export function loadPromptHistory(overrideDir?: string): string[] {
  const filePath = getHistoryFilePath(overrideDir);
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!Array.isArray(raw)) return [];
    const cleaned = raw
      .filter((item): item is string => typeof item === "string")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return cleaned.slice(-MAX_PROMPT_HISTORY);
  } catch {
    return [];
  }
}

/**
 * Append a prompt entry to history, deduplicating consecutive repeats and capping to 100 entries.
 * Persists atomically to disk when `persistToDisk` is true.
 */
export function appendPromptHistory(
  entry: string,
  current: string[],
  overrideDir?: string,
  persistToDisk = true,
): string[] {
  const trimmed = entry.trim();
  if (!trimmed) return current;
  if (current.length > 0 && current[current.length - 1] === trimmed) {
    return current;
  }
  const next = [...current, trimmed].slice(-MAX_PROMPT_HISTORY);
  if (persistToDisk) {
    const dir = getConfigDir(overrideDir);
    const filePath = getHistoryFilePath(overrideDir);
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n", "utf8");
      fs.renameSync(tmp, filePath);
    } catch {
      // Ignore write failures on read-only config directories
    }
  }
  return next;
}
