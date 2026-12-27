// diff-parser.ts
// Parser unified diff untuk Split Diff (> 120 col) & Unified Diff (<= 120 col)

import type { DiffViewMode } from "./layout.ts";

export interface DiffLine {
  kind: "add" | "remove" | "context" | "hunk";
  oldLine?: number;
  newLine?: number;
  text: string;
}

export interface SplitDiffRow {
  left?: DiffLine;
  right?: DiffLine;
  hunkHeader?: string;
}

export interface ParsedDiff {
  path: string;
  additions: number;
  deletions: number;
  lines: DiffLine[];
}

const HUNK_RE = /^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@(.*)$/;

export function parseUnifiedDiff(diffText: string, fallbackPath = "file"): ParsedDiff {
  const lines: DiffLine[] = [];
  let filePath = fallbackPath;
  let oldNum = 1;
  let newNum = 1;
  let additions = 0;
  let deletions = 0;

  for (const raw of diffText.split(/\r?\n/)) {
    if (raw.startsWith("+++ ")) {
      const candidate = raw.slice(4).trim().replace(/^b\//, "");
      if (candidate && candidate !== "/dev/null") filePath = candidate;
      continue;
    }
    if (raw.startsWith("--- ") || raw.startsWith("diff --git") || raw.startsWith("index ")) {
      continue;
    }
    const hunk = HUNK_RE.exec(raw);
    if (hunk) {
      oldNum = Number.parseInt(hunk[1], 10) || 1;
      newNum = Number.parseInt(hunk[2], 10) || 1;
      lines.push({ kind: "hunk", text: raw });
      continue;
    }
    if (raw.startsWith("+")) {
      additions++;
      lines.push({ kind: "add", newLine: newNum++, text: raw.slice(1) });
    } else if (raw.startsWith("-")) {
      deletions++;
      lines.push({ kind: "remove", oldLine: oldNum++, text: raw.slice(1) });
    } else if (raw.startsWith(" ")) {
      lines.push({ kind: "context", oldLine: oldNum++, newLine: newNum++, text: raw.slice(1) });
    } else if (raw.length > 0) {
      lines.push({ kind: "context", oldLine: oldNum++, newLine: newNum++, text: raw });
    }
  }

  return { path: filePath, additions, deletions, lines };
}

/** Bangun baris berdampingan untuk mode Split Diff (> 120 col) */
export function buildSplitDiffRows(parsed: ParsedDiff): SplitDiffRow[] {
  const rows: SplitDiffRow[] = [];
  const removedBuf: DiffLine[] = [];
  const addedBuf: DiffLine[] = [];

  const flushPending = () => {
    const count = Math.max(removedBuf.length, addedBuf.length);
    for (let i = 0; i < count; i++) {
      rows.push({ left: removedBuf[i], right: addedBuf[i] });
    }
    removedBuf.length = 0;
    addedBuf.length = 0;
  };

  for (const line of parsed.lines) {
    if (line.kind === "hunk") {
      flushPending();
      rows.push({ hunkHeader: line.text });
    } else if (line.kind === "remove") {
      removedBuf.push(line);
    } else if (line.kind === "add") {
      addedBuf.push(line);
    } else {
      flushPending();
      rows.push({ left: line, right: line });
    }
  }
  flushPending();
  return rows;
}

/**
 * Auto-switch pure-add or pure-delete diffs (new/deleted files) to full-width unified mode
 * instead of wasting half the screen on an empty column in split mode.
 */
export function resolveEffectiveDiffMode(
  parsed: ParsedDiff,
  requestedMode: DiffViewMode,
): DiffViewMode {
  if (
    requestedMode === "split" &&
    ((parsed.additions > 0 && parsed.deletions === 0) ||
      (parsed.deletions > 0 && parsed.additions === 0))
  ) {
    return "unified";
  }
  return requestedMode;
}

/** Potong teks secara aman pada batas lebar kolom eksak */
export function clipCell(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  const clean = text.replace(/\t/g, "  ");
  const chars = [...clean];
  if (chars.length <= maxWidth) return clean;
  if (maxWidth <= 1) return chars.slice(0, maxWidth).join("");
  return `${chars.slice(0, maxWidth - 1).join("")}~`;
}
