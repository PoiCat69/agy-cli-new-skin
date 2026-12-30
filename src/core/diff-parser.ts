// diff-parser.ts
// Parser unified diff untuk Split Diff (> 120 col) & Unified Diff (<= 120 col)

import type { DiffViewMode } from "./layout.ts";
import { fitDisplayWidth } from "./text-width.ts";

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

const HUNK_RE = /^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@(.*)$/;
const GIT_DIFF_HEADER_RE = /^diff --git a\/(.+?) b\/(.+)$/;
const GIT_META_RE =
  /^(?:old mode |new mode |deleted file mode |new file mode |copy from |copy to |rename from |rename to |similarity index |dissimilarity index |index |GIT binary patch$|literal \d+|delta \d+)/;

export function parseUnifiedDiff(diffText: string, fallbackPath = "file"): ParsedDiff {
  const lines: DiffLine[] = [];
  let filePath = fallbackPath;
  let oldHeaderPath: string | null = null;
  let oldNum = 1;
  let newNum = 1;
  let additions = 0;
  let deletions = 0;
  let inHunk = false;
  let sawHunk = false;
  let oldRemaining = 0;
  let newRemaining = 0;

  for (const raw of diffText.split(/\r?\n/)) {
    if (raw.startsWith("diff --git")) {
      inHunk = false;
      sawHunk = false;
      oldRemaining = 0;
      newRemaining = 0;
      oldHeaderPath = null;
      const gm = GIT_DIFF_HEADER_RE.exec(raw);
      if (gm && filePath === fallbackPath) {
        filePath = gm[2].trim();
      }
      continue;
    }
    if (!inHunk && !sawHunk && GIT_META_RE.test(raw)) {
      if (raw.startsWith("rename to ")) {
        const renamed = raw.slice("rename to ".length).trim();
        if (renamed) filePath = renamed;
      } else if (raw.startsWith("rename from ") && !oldHeaderPath) {
        oldHeaderPath = raw.slice("rename from ".length).trim();
      }
      continue;
    }
    if (!inHunk && !sawHunk && raw.startsWith("Binary files ")) {
      lines.push({ kind: "hunk", text: raw });
      continue;
    }
    const hunk = HUNK_RE.exec(raw);
    if (hunk) {
      oldNum = Number.parseInt(hunk[1], 10) || 1;
      oldRemaining = hunk[2] !== undefined ? Number.parseInt(hunk[2], 10) : 1;
      newNum = Number.parseInt(hunk[3], 10) || 1;
      newRemaining = hunk[4] !== undefined ? Number.parseInt(hunk[4], 10) : 1;
      inHunk = true;
      sawHunk = true;
      lines.push({ kind: "hunk", text: raw });
      continue;
    }
    const isFileHeader =
      !inHunk &&
      (!sawHunk ||
        raw.startsWith("+++ b/") ||
        raw === "+++ /dev/null" ||
        raw.startsWith("--- a/") ||
        raw === "--- /dev/null");
    if (isFileHeader) {
      if (raw.startsWith("+++ ")) {
        const candidate = raw.slice(4).trim().replace(/^b\//, "");
        if (candidate && candidate !== "/dev/null") {
          filePath = candidate;
        } else if (candidate === "/dev/null" && oldHeaderPath) {
          filePath = oldHeaderPath;
        }
        continue;
      }
      if (raw.startsWith("--- ")) {
        const candidate = raw.slice(4).trim().replace(/^a\//, "");
        if (candidate && candidate !== "/dev/null") {
          oldHeaderPath = candidate;
        }
        continue;
      }
    }
    if (raw.startsWith("+")) {
      additions++;
      lines.push({ kind: "add", newLine: newNum++, text: raw.slice(1) });
      if (inHunk && newRemaining > 0) newRemaining--;
    } else if (raw.startsWith("-")) {
      deletions++;
      lines.push({ kind: "remove", oldLine: oldNum++, text: raw.slice(1) });
      if (inHunk && oldRemaining > 0) oldRemaining--;
    } else if (raw.startsWith(" ")) {
      lines.push({ kind: "context", oldLine: oldNum++, newLine: newNum++, text: raw.slice(1) });
      if (inHunk) {
        if (oldRemaining > 0) oldRemaining--;
        if (newRemaining > 0) newRemaining--;
      }
    } else if (raw === "\\ No newline at end of file") {
      continue;
    } else if (raw.length > 0) {
      lines.push({ kind: "context", oldLine: oldNum++, newLine: newNum++, text: raw });
    }
    if (inHunk && oldRemaining === 0 && newRemaining === 0) {
      inHunk = false;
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

/** Potong teks secara aman pada batas lebar kolom eksak (display-width & grapheme aware) */
export function clipCell(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  const clean = text.replace(/\t/g, "  ");
  return fitDisplayWidth(clean, maxWidth, "~");
}
