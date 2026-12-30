// composer.ts
// Pure Unicode code-point-safe multi-line composer editing, wrapping, undo/redo, smart paste & $EDITOR helpers

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { stripModelEffortLabel } from "./agy-bridge.ts";
import { monoSanitize } from "./frontend-modes.ts";

const SGR_MOUSE_ENABLE = "\x1b[?1000h\x1b[?1003h\x1b[?1006h";
const SGR_MOUSE_DISABLE = "\x1b[?1006l\x1b[?1003l\x1b[?1000l";

export type PromptFooterTargetKind = "mode" | "model" | "effort" | "badge" | "tab_mode" | "commands";

export interface PromptFooterTarget {
  kind: PromptFooterTargetKind;
}

export interface FooterSpan {
  start: number;
  end: number;
}

export interface PromptFooterLayout {
  mode: FooterSpan;
  model: FooterSpan | null;
  effort: FooterSpan | null;
  badge: FooterSpan | null;
  tabMode: FooterSpan | null;
  commands: FooterSpan | null;
  fittedMode: string;
  fittedMeta: string;
  fittedBadge: string;
  sep: string;
  metaModelText: string;
  metaEffortText: string;
  metaHasSepBeforeModel: boolean;
  metaHasSepBeforeEffort: boolean;
  rightHint: string;
  showRightHint: boolean;
  footerGap: number;
}

function fitFooterText(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  const chars = [...text];
  if (chars.length <= maxWidth) return text;
  if (maxWidth <= 3) return chars.slice(0, maxWidth).join("");
  return `${chars.slice(0, maxWidth - 3).join("")}...`;
}

/**
 * Pure layout & 0-based column hit-range computation for the PromptBox footer line.
 * Relative to the PromptBox left edge (includes `paddingLeft={1}` and spinner width).
 */
export function computePromptFooterLayout(opts: {
  effectiveWidth: number;
  modeLabel: string;
  modelLabel: string;
  effortLabel: string;
  statusBadge?: string;
  isBusy?: boolean;
  animations?: boolean;
  mono?: boolean;
}): PromptFooterLayout {
  const mono = opts.mono ?? false;
  const isBusy = opts.isBusy ?? false;
  const animations = opts.animations ?? true;
  const sep = mono ? "-" : "\u00b7";

  const safeModeLabel = mono ? monoSanitize(opts.modeLabel) : opts.modeLabel;
  const trimmedEffort = opts.effortLabel.trim();
  const cleanModelLabel = trimmedEffort ? stripModelEffortLabel(opts.modelLabel) : opts.modelLabel;
  const safeModelLabel = mono ? monoSanitize(cleanModelLabel) : cleanModelLabel;
  const safeEffortLabel = mono ? monoSanitize(trimmedEffort) : trimmedEffort;
  const safeStatusBadge = opts.statusBadge
    ? mono
      ? monoSanitize(opts.statusBadge)
      : opts.statusBadge
    : undefined;

  const effortPart = safeEffortLabel ? ` ${sep} ${safeEffortLabel}` : "";
  const modelPart = ` ${sep} ${safeModelLabel}`;
  const metaText = `${modelPart}${effortPart}`;
  const badgeText = safeStatusBadge ? ` [${safeStatusBadge}]` : "";
  const rightHint = `tab mode ${sep} ctrl+p commands`;
  const footerBudget = Math.max(8, opts.effectiveWidth - 1);
  const spinnerVisualWidth = isBusy && !animations ? (mono ? 5 : 3) : 1;
  const fittedMode = fitFooterText(safeModeLabel, Math.max(1, footerBudget - spinnerVisualWidth - 1));
  const modeLen = [...fittedMode].length;
  const metaLen = [...metaText].length;
  const badgeLen = [...badgeText].length;
  const rightHintLen = [...rightHint].length;
  const fullLeftWidth = spinnerVisualWidth + 1 + modeLen + metaLen + badgeLen;
  const showRightHint = fullLeftWidth + 2 + rightHintLen <= footerBudget;
  const footerGap = showRightHint ? Math.max(1, footerBudget - fullLeftWidth - rightHintLen) : 0;

  let fittedMeta: string;
  let fittedBadge: string;
  let metaModelText = "";
  let metaEffortText = "";
  let metaHasSepBeforeModel = false;
  let metaHasSepBeforeEffort = false;

  if (showRightHint) {
    fittedMeta = metaText;
    fittedBadge = badgeText;
    metaModelText = safeModelLabel;
    metaHasSepBeforeModel = true;
    if (safeEffortLabel) {
      metaEffortText = safeEffortLabel;
      metaHasSepBeforeEffort = true;
    }
  } else {
    const remaining = Math.max(0, footerBudget - spinnerVisualWidth - 1 - modeLen);
    fittedBadge = badgeLen > 0 ? fitFooterText(badgeText, remaining) : "";
    const metaBudget = Math.max(0, remaining - [...fittedBadge].length);
    const effortLen = [...effortPart].length;
    if (metaBudget < 4) {
      fittedMeta = "";
    } else if (metaLen <= metaBudget) {
      fittedMeta = metaText;
      metaModelText = safeModelLabel;
      metaHasSepBeforeModel = true;
      if (safeEffortLabel) {
        metaEffortText = safeEffortLabel;
        metaHasSepBeforeEffort = true;
      }
    } else if (effortLen > 0 && metaBudget >= effortLen) {
      const modelBudget = metaBudget - effortLen;
      const maxModelChars = modelBudget - 3;
      if (maxModelChars >= 1) {
        const clippedModel = fitFooterText(safeModelLabel, maxModelChars);
        fittedMeta = ` ${sep} ${clippedModel}${effortPart}`;
        metaModelText = clippedModel;
        metaHasSepBeforeModel = true;
        metaEffortText = safeEffortLabel;
        metaHasSepBeforeEffort = true;
      } else {
        fittedMeta = effortPart;
        metaEffortText = safeEffortLabel;
        metaHasSepBeforeEffort = true;
      }
    } else {
      const maxModelChars = metaBudget - 3;
      if (maxModelChars >= 1) {
        const clippedModel = fitFooterText(safeModelLabel, maxModelChars);
        fittedMeta = ` ${sep} ${clippedModel}`;
        metaModelText = clippedModel;
        metaHasSepBeforeModel = true;
      } else {
        fittedMeta = fitFooterText(metaText, metaBudget);
      }
    }
  }

  const modeStart = 1;
  const modeEnd = 1 + spinnerVisualWidth + 1 + modeLen;
  const modeSpan: FooterSpan = { start: modeStart, end: modeEnd };

  let modelSpan: FooterSpan | null = null;
  let effortSpan: FooterSpan | null = null;
  let cursor = modeEnd;
  if (metaModelText) {
    if (metaHasSepBeforeModel) cursor += 3;
    const mLen = [...metaModelText].length;
    modelSpan = { start: cursor, end: cursor + mLen };
    cursor += mLen;
  }
  if (metaEffortText) {
    if (metaHasSepBeforeEffort) cursor += 3;
    const eLen = [...metaEffortText].length;
    effortSpan = { start: cursor, end: cursor + eLen };
    cursor += eLen;
  }
  if (!metaModelText && !metaEffortText && fittedMeta) {
    cursor += [...fittedMeta].length;
  }

  let badgeSpan: FooterSpan | null = null;
  if (fittedBadge) {
    const bLen = [...fittedBadge].length;
    const bTrimStart = fittedBadge.startsWith(" ") ? 1 : 0;
    if (bLen > bTrimStart) {
      badgeSpan = { start: cursor + bTrimStart, end: cursor + bLen };
    }
    cursor += bLen;
  }

  let tabModeSpan: FooterSpan | null = null;
  let commandsSpan: FooterSpan | null = null;
  if (showRightHint) {
    const rightStart = 1 + fullLeftWidth + footerGap;
    const tabLabel = "tab mode";
    const tabOffset = rightHint.indexOf(tabLabel);
    if (tabOffset >= 0) {
      tabModeSpan = {
        start: rightStart + tabOffset,
        end: rightStart + tabOffset + tabLabel.length,
      };
    }
    const cmdLabel = "ctrl+p commands";
    const cmdOffset = rightHint.indexOf(cmdLabel);
    if (cmdOffset >= 0) {
      commandsSpan = {
        start: rightStart + cmdOffset,
        end: rightStart + cmdOffset + cmdLabel.length,
      };
    }
  }

  return {
    mode: modeSpan,
    model: modelSpan,
    effort: effortSpan,
    badge: badgeSpan,
    tabMode: tabModeSpan,
    commands: commandsSpan,
    fittedMode,
    fittedMeta,
    fittedBadge,
    sep,
    metaModelText,
    metaEffortText,
    metaHasSepBeforeModel,
    metaHasSepBeforeEffort,
    rightHint,
    showRightHint,
    footerGap,
  };
}

export interface PasteBlock {
  token: string;
  content: string;
  lineCount: number;
}

export interface EditResult {
  value: string;
  cursor: number;
}

export interface PromptLinesResult {
  rows: string[];
  totalRows: number;
  isPlaceholder: boolean;
  hiddenAbove: number;
  hiddenBelow: number;
}

/**
 * Process pasted text:
 * - Normalizes CRLF/CR to LF.
 * - <= 3 lines expand inline.
 * - >= 4 lines collapse into a unique `[Pasted N lines]` chip token.
 */
export function processPastedText(
  raw: string,
  existingBlocks: PasteBlock[],
): { insertText: string; block: PasteBlock | null } {
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!normalized) {
    return { insertText: "", block: null };
  }
  const lines = normalized.split("\n");
  if (lines.length <= 3) {
    return { insertText: normalized, block: null };
  }

  const usedTokens = new Set(existingBlocks.map((b) => b.token));
  let token = `[Pasted ${lines.length} lines]`;
  let suffix = 2;
  while (usedTokens.has(token)) {
    token = `[Pasted ${lines.length} lines #${suffix}]`;
    suffix += 1;
  }

  return {
    insertText: token,
    block: {
      token,
      content: normalized,
      lineCount: lines.length,
    },
  };
}

/**
 * Expand paste block tokens back into their raw multi-line content.
 * Uses split/join (never regex replace) so `$1` / `$$` sequences stay verbatim.
 */
export function expandPasteBlocks(text: string, blocks: PasteBlock[]): string {
  if (!text || blocks.length === 0) return text;
  let result = text;
  for (const block of blocks) {
    if (block.token) {
      result = result.split(block.token).join(block.content);
    }
  }
  return result;
}

export function insertTextAtCursor(value: string, cursor: number, text: string): EditResult {
  const chars = [...value];
  const pos = Math.max(0, Math.min(chars.length, cursor));
  const inserted = [...text];
  chars.splice(pos, 0, ...inserted);
  return { value: chars.join(""), cursor: pos + inserted.length };
}

/**
 * Delete backward one code point, or remove an entire `[Pasted N lines]` token atomically
 * when the cursor sits immediately at its closing bracket.
 */
export function deleteBackwardChar(
  value: string,
  cursor: number,
  blocks?: PasteBlock[],
): EditResult {
  const chars = [...value];
  const pos = Math.max(0, Math.min(chars.length, cursor));
  if (pos === 0) return { value, cursor: 0 };

  if (blocks && blocks.length > 0) {
    const before = chars.slice(0, pos).join("");
    for (const block of blocks) {
      if (block.token && before.endsWith(block.token)) {
        const tokenLen = [...block.token].length;
        const start = pos - tokenLen;
        chars.splice(start, tokenLen);
        return { value: chars.join(""), cursor: start };
      }
    }
  }

  chars.splice(pos - 1, 1);
  return { value: chars.join(""), cursor: pos - 1 };
}

function isWordChar(ch: string): boolean {
  return /[A-Za-z0-9_]/.test(ch);
}

function isHorizontalSpace(ch: string): boolean {
  return ch === " " || ch === "\t";
}

/** Move cursor left by one word, respecting newline boundaries. */
export function moveWordLeft(value: string, cursor: number): number {
  const chars = [...value];
  let i = Math.max(0, Math.min(chars.length, cursor));
  if (i === 0) return 0;

  if (chars[i - 1] === "\n") {
    return i - 1;
  }

  while (i > 0 && isHorizontalSpace(chars[i - 1])) {
    i -= 1;
  }
  if (i === 0 || chars[i - 1] === "\n") return i;

  if (isWordChar(chars[i - 1])) {
    while (i > 0 && chars[i - 1] !== "\n" && isWordChar(chars[i - 1])) {
      i -= 1;
    }
  } else {
    while (
      i > 0 &&
      chars[i - 1] !== "\n" &&
      !isHorizontalSpace(chars[i - 1]) &&
      !isWordChar(chars[i - 1])
    ) {
      i -= 1;
    }
  }
  return i;
}

/** Move cursor right by one word, respecting newline boundaries. */
export function moveWordRight(value: string, cursor: number): number {
  const chars = [...value];
  let i = Math.max(0, Math.min(chars.length, cursor));
  if (i >= chars.length) return chars.length;

  if (chars[i] === "\n") {
    return i + 1;
  }

  while (i < chars.length && isHorizontalSpace(chars[i])) {
    i += 1;
  }
  if (i >= chars.length || chars[i] === "\n") return i;

  if (isWordChar(chars[i])) {
    while (i < chars.length && chars[i] !== "\n" && isWordChar(chars[i])) {
      i += 1;
    }
  } else {
    while (
      i < chars.length &&
      chars[i] !== "\n" &&
      !isHorizontalSpace(chars[i]) &&
      !isWordChar(chars[i])
    ) {
      i += 1;
    }
  }
  return i;
}

/** Delete backward one word (`Ctrl+W` / `Ctrl+Backspace` / `Alt+Backspace`). */
export function deleteWordBackward(value: string, cursor: number): EditResult {
  const chars = [...value];
  const pos = Math.max(0, Math.min(chars.length, cursor));
  if (pos === 0) return { value, cursor: 0 };
  const target = moveWordLeft(value, pos);
  if (target === pos) return { value, cursor: pos };
  chars.splice(target, pos - target);
  return { value: chars.join(""), cursor: target };
}

/** Delete from start of current logical line (after previous `\n`) up to cursor (`Ctrl+U`). */
export function clearCurrentLine(value: string, cursor: number): EditResult {
  const chars = [...value];
  const pos = Math.max(0, Math.min(chars.length, cursor));
  if (pos === 0) return { value, cursor: 0 };
  let lineStart = pos;
  while (lineStart > 0 && chars[lineStart - 1] !== "\n") {
    lineStart -= 1;
  }
  if (lineStart === pos) return { value, cursor: pos };
  chars.splice(lineStart, pos - lineStart);
  return { value: chars.join(""), cursor: lineStart };
}

/**
 * Move cursor vertically across logical `\n` lines.
 * Returns `null` when already on the top line (`delta === -1`) or bottom line (`delta === 1`),
 * allowing `Up`/`Down` to fall through to prompt history.
 */
export function moveCursorVertical(
  value: string,
  cursor: number,
  delta: -1 | 1,
): number | null {
  const chars = [...value];
  const pos = Math.max(0, Math.min(chars.length, cursor));

  const lineStarts: number[] = [0];
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] === "\n") lineStarts.push(i + 1);
  }

  let currentLine = 0;
  for (let l = 0; l < lineStarts.length; l++) {
    if (lineStarts[l] <= pos) currentLine = l;
    else break;
  }

  const targetLine = currentLine + delta;
  if (targetLine < 0 || targetLine >= lineStarts.length) {
    return null;
  }

  const col = pos - lineStarts[currentLine];
  const targetStart = lineStarts[targetLine];
  const targetEnd =
    targetLine + 1 < lineStarts.length ? lineStarts[targetLine + 1] - 1 : chars.length;
  const targetLen = targetEnd - targetStart;
  return targetStart + Math.min(col, targetLen);
}

/**
 * Compute visible wrapped rows for a multi-line PromptBox composer.
 * Hard-wraps each logical line to `innerWidth` code points so zero overflow occurs,
 * and keeps the cursor row inside the `[0, maxVisibleLines)` slice.
 */
export function computePromptLines(opts: {
  value: string;
  cursorPos?: number;
  innerWidth: number;
  maxVisibleLines?: number;
  cursorGlyph?: string;
  mono?: boolean;
  placeholder?: string;
}): PromptLinesResult {
  const innerWidth = Math.max(1, opts.innerWidth);
  const maxVisibleLines = Math.max(1, opts.maxVisibleLines ?? 6);
  const cursorGlyph = opts.cursorGlyph ?? "";
  const mono = opts.mono ?? false;
  const placeholder = opts.placeholder ?? "";

  const padRow = (r: string) => {
    const len = [...r].length;
    return len < innerWidth ? r + " ".repeat(innerWidth - len) : r;
  };

  const rawChars = [...opts.value];
  if (rawChars.length === 0) {
    const safePlaceholder = (mono ? monoSanitize(placeholder) : placeholder).replace(/\t/g, "  ");
    const pChars = [...safePlaceholder];
    const fitted =
      pChars.length <= innerWidth
        ? safePlaceholder
        : innerWidth <= 3
          ? pChars.slice(0, innerWidth).join("")
          : `${pChars.slice(0, innerWidth - 3).join("")}...`;
    return {
      rows: [padRow(fitted)],
      totalRows: 1,
      isPlaceholder: true,
      hiddenAbove: 0,
      hiddenBelow: 0,
    };
  }

  const rawCursor = Math.max(0, Math.min(rawChars.length, opts.cursorPos ?? rawChars.length));
  const beforeRaw = rawChars.slice(0, rawCursor).join("");
  const afterRaw = rawChars.slice(rawCursor).join("");
  const beforeSafe = (mono ? monoSanitize(beforeRaw) : beforeRaw).replace(/\t/g, "  ");
  const afterSafe = (mono ? monoSanitize(afterRaw) : afterRaw).replace(/\t/g, "  ");
  const cursorChars = cursorGlyph ? [...cursorGlyph] : [];

  // Reconstruct logical lines while tracking exact code-point cursor row/col
  const fullChars = [...beforeSafe, ...cursorChars, ...afterSafe];
  const cursorIndex = [...beforeSafe].length;

  const logicalLines: string[][] = [[]];
  let cursorLogicalLine = 0;
  let cursorLogicalCol = 0;
  for (let i = 0; i < fullChars.length; i++) {
    const ch = fullChars[i];
    if (i === cursorIndex) {
      cursorLogicalLine = logicalLines.length - 1;
      cursorLogicalCol = logicalLines[cursorLogicalLine].length;
    }
    if (ch === "\n") {
      logicalLines.push([]);
    } else {
      logicalLines[logicalLines.length - 1].push(ch);
    }
  }
  if (cursorIndex === fullChars.length) {
    cursorLogicalLine = logicalLines.length - 1;
    cursorLogicalCol = logicalLines[cursorLogicalLine].length;
  }

  const wrappedRows: string[] = [];
  let cursorRow = 0;

  for (let lIdx = 0; lIdx < logicalLines.length; lIdx++) {
    const lineChars = logicalLines[lIdx];
    if (lineChars.length === 0) {
      if (lIdx === cursorLogicalLine) cursorRow = wrappedRows.length;
      wrappedRows.push("");
      continue;
    }
    for (let offset = 0; offset < lineChars.length; offset += innerWidth) {
      const chunk = lineChars.slice(offset, offset + innerWidth);
      if (
        lIdx === cursorLogicalLine &&
        cursorLogicalCol >= offset &&
        cursorLogicalCol < offset + innerWidth
      ) {
        cursorRow = wrappedRows.length;
      } else if (
        lIdx === cursorLogicalLine &&
        cursorLogicalCol === lineChars.length &&
        offset + innerWidth >= lineChars.length
      ) {
        cursorRow = wrappedRows.length;
      }
      wrappedRows.push(chunk.join(""));
    }
  }

  const totalRows = wrappedRows.length;
  if (totalRows <= maxVisibleLines) {
    return {
      rows: wrappedRows.map(padRow),
      totalRows,
      isPlaceholder: false,
      hiddenAbove: 0,
      hiddenBelow: 0,
    };
  }

  const startRow = Math.max(
    0,
    Math.min(cursorRow - maxVisibleLines + 1, totalRows - maxVisibleLines),
  );
  const clampedStart =
    cursorRow < startRow ? cursorRow : startRow;
  const visible = wrappedRows.slice(clampedStart, clampedStart + maxVisibleLines);

  return {
    rows: visible.map(padRow),
    totalRows,
    isPlaceholder: false,
    hiddenAbove: clampedStart,
    hiddenBelow: Math.max(0, totalRows - (clampedStart + visible.length)),
  };
}

// ============================================================
// Undo / Redo Stack Helpers (Ctrl+Z / Ctrl+Y)
// ============================================================

export const MAX_UNDO_SNAPSHOTS = 100;

export interface ComposerSnapshot {
  value: string;
  cursor: number;
}

export interface ComposerUndoStack {
  past: ComposerSnapshot[];
  future: ComposerSnapshot[];
}

export function createUndoStack(): ComposerUndoStack {
  return { past: [], future: [] };
}

export function pushUndoSnapshot(
  stack: ComposerUndoStack,
  snapshot: ComposerSnapshot,
): ComposerUndoStack {
  const top = stack.past[stack.past.length - 1];
  if (top && top.value === snapshot.value && top.cursor === snapshot.cursor) {
    return stack;
  }
  const past = [...stack.past, snapshot].slice(-MAX_UNDO_SNAPSHOTS);
  return { past, future: [] };
}

export function undoComposer(
  stack: ComposerUndoStack,
  current: ComposerSnapshot,
): { stack: ComposerUndoStack; state: ComposerSnapshot } | null {
  if (stack.past.length === 0) return null;
  const past = stack.past.slice(0, -1);
  const previous = stack.past[stack.past.length - 1];
  const future = [current, ...stack.future].slice(0, MAX_UNDO_SNAPSHOTS);
  return {
    stack: { past, future },
    state: previous,
  };
}

export function redoComposer(
  stack: ComposerUndoStack,
  current: ComposerSnapshot,
): { stack: ComposerUndoStack; state: ComposerSnapshot } | null {
  if (stack.future.length === 0) return null;
  const next = stack.future[0];
  const future = stack.future.slice(1);
  const past = [...stack.past, current].slice(-MAX_UNDO_SNAPSHOTS);
  return {
    stack: { past, future },
    state: next,
  };
}

// ============================================================
// Paste Chip Lookup & Single-Block Expansion
// ============================================================

/**
 * Find a `PasteBlock` whose token contains the given code-point `cursor` offset (inclusive).
 */
export function findPasteBlockAtCursor(
  value: string,
  cursor: number,
  blocks: PasteBlock[],
): PasteBlock | null {
  if (!value || blocks.length === 0) return null;
  const totalLen = [...value].length;
  const pos = Math.max(0, Math.min(totalLen, cursor));

  for (const block of blocks) {
    if (!block.token) continue;
    const tokenLen = [...block.token].length;
    let searchFrom = 0;
    while (searchFrom <= value.length) {
      const idx = value.indexOf(block.token, searchFrom);
      if (idx === -1) break;
      const startCp = [...value.slice(0, idx)].length;
      const endCp = startCp + tokenLen;
      if (pos >= startCp && pos <= endCp) {
        return block;
      }
      searchFrom = idx + Math.max(1, block.token.length);
    }
  }
  return null;
}

interface PromptVisualRow {
  cells: Array<{ ch: string; orig: number }>;
  lineStartOrig: number;
}

function buildPromptVisualMap(opts: {
  value: string;
  cursorPos?: number;
  innerWidth: number;
  maxVisibleLines?: number;
  cursorGlyph?: string;
  mono?: boolean;
}): { visibleRows: PromptVisualRow[]; rawCursor: number } {
  const innerWidth = Math.max(1, opts.innerWidth);
  const maxVisibleLines = Math.max(1, opts.maxVisibleLines ?? 6);
  const cursorGlyph = opts.cursorGlyph ?? "";
  const mono = opts.mono ?? false;
  const rawChars = [...opts.value];
  const rawCursor = Math.max(0, Math.min(rawChars.length, opts.cursorPos ?? rawChars.length));
  const cursorChars = cursorGlyph ? [...cursorGlyph] : [];

  // Track exact original code-point index for every visual char (-1 for inserted cursor glyph),
  // preserving 1-to-N mappings when monoSanitize expands a Unicode char (e.g. `→` -> `->`, `…` -> `...`).
  const fullChars: string[] = [];
  const origIndices: number[] = [];
  let cursorStart = 0;

  const expandVisualChar = (ch: string): string[] => {
    if (ch === "\t") return [" ", " "];
    return mono ? [...monoSanitize(ch)] : [ch];
  };

  for (let i = 0; i < rawCursor; i++) {
    const piece = expandVisualChar(rawChars[i]);
    for (const ch of piece) {
      fullChars.push(ch);
      origIndices.push(i);
    }
  }
  cursorStart = fullChars.length;
  for (const ch of cursorChars) {
    fullChars.push(ch);
    origIndices.push(-1);
  }
  for (let i = rawCursor; i < rawChars.length; i++) {
    const piece = expandVisualChar(rawChars[i]);
    for (const ch of piece) {
      fullChars.push(ch);
      origIndices.push(i);
    }
  }

  // Build logical lines preserving source indices & each line's starting offset
  const logicalLines: PromptVisualRow[] = [{ cells: [], lineStartOrig: 0 }];
  let cursorLogicalLine = 0;
  let cursorLogicalCol = 0;
  for (let i = 0; i < fullChars.length; i++) {
    const ch = fullChars[i];
    if (i === cursorStart) {
      cursorLogicalLine = logicalLines.length - 1;
      cursorLogicalCol = logicalLines[cursorLogicalLine].cells.length;
    }
    if (ch === "\n") {
      const nextStart = origIndices[i] >= 0 ? origIndices[i] + 1 : rawCursor;
      logicalLines.push({ cells: [], lineStartOrig: nextStart });
    } else {
      logicalLines[logicalLines.length - 1].cells.push({ ch, orig: origIndices[i] });
    }
  }
  if (cursorStart === fullChars.length) {
    cursorLogicalLine = logicalLines.length - 1;
    cursorLogicalCol = logicalLines[cursorLogicalLine].cells.length;
  }

  const wrappedRows: PromptVisualRow[] = [];
  let cursorRow = 0;
  for (let lIdx = 0; lIdx < logicalLines.length; lIdx++) {
    const line = logicalLines[lIdx];
    const lineCells = line.cells;
    if (lineCells.length === 0) {
      if (lIdx === cursorLogicalLine) cursorRow = wrappedRows.length;
      wrappedRows.push({ cells: [], lineStartOrig: line.lineStartOrig });
      continue;
    }
    for (let offset = 0; offset < lineCells.length; offset += innerWidth) {
      const chunk = lineCells.slice(offset, offset + innerWidth);
      if (
        lIdx === cursorLogicalLine &&
        ((cursorLogicalCol >= offset && cursorLogicalCol < offset + innerWidth) ||
          (cursorLogicalCol === lineCells.length && offset + innerWidth >= lineCells.length))
      ) {
        cursorRow = wrappedRows.length;
      }
      const firstOrig = chunk.find((c) => c.orig >= 0)?.orig ?? line.lineStartOrig;
      wrappedRows.push({ cells: chunk, lineStartOrig: firstOrig });
    }
  }

  const totalRows = wrappedRows.length;
  let clampedStart = 0;
  if (totalRows > maxVisibleLines) {
    const startRow = Math.max(0, Math.min(cursorRow - maxVisibleLines + 1, totalRows - maxVisibleLines));
    clampedStart = cursorRow < startRow ? cursorRow : startRow;
  }

  return {
    visibleRows: wrappedRows.slice(clampedStart, clampedStart + maxVisibleLines),
    rawCursor,
  };
}

/**
 * Map a clicked visual `(rowIndex, colIndex)` inside the PromptBox input rows
 * back to a `PasteBlock` if the clicked cell falls inside its `[Pasted N lines]` token.
 */
export function findPasteBlockAtVisualPos(opts: {
  value: string;
  cursorPos?: number;
  innerWidth: number;
  maxVisibleLines?: number;
  cursorGlyph?: string;
  mono?: boolean;
  rowIndex: number;
  colIndex: number;
  blocks: PasteBlock[];
}): PasteBlock | null {
  if (!opts.value || opts.blocks.length === 0 || opts.rowIndex < 0 || opts.colIndex < 0) {
    return null;
  }
  const { visibleRows } = buildPromptVisualMap(opts);
  const targetRow = visibleRows[opts.rowIndex];
  if (!targetRow || opts.colIndex >= targetRow.cells.length) return null;
  const origPos = targetRow.cells[opts.colIndex].orig;
  if (origPos < 0) return null;
  return findPasteBlockAtCursor(opts.value, origPos, opts.blocks);
}

/**
 * Map a clicked visual `(rowIndex, colIndex)` inside the PromptBox input box
 * to the corresponding Unicode code-point cursor offset.
 * Clamps `rowIndex` so clicks on paddingTop / bottom cap target the nearest edge row.
 */
export function resolveCursorPosAtVisualPos(opts: {
  value: string;
  cursorPos?: number;
  innerWidth: number;
  maxVisibleLines?: number;
  cursorGlyph?: string;
  mono?: boolean;
  rowIndex: number;
  colIndex: number;
}): number {
  if (!opts.value) return 0;
  const { visibleRows, rawCursor } = buildPromptVisualMap(opts);
  if (visibleRows.length === 0) return 0;

  const clampedRow = Math.max(0, Math.min(visibleRows.length - 1, opts.rowIndex));
  const targetRow = visibleRows[clampedRow];
  const cells = targetRow.cells;

  if (opts.colIndex <= 0) {
    const first = cells.find((c) => c.orig >= 0);
    return first ? first.orig : targetRow.lineStartOrig;
  }

  if (opts.colIndex < cells.length) {
    const cell = cells[opts.colIndex];
    return cell.orig >= 0 ? cell.orig : rawCursor;
  }

  for (let i = cells.length - 1; i >= 0; i--) {
    if (cells[i].orig >= 0) {
      return cells[i].orig + 1;
    }
  }
  if (cells.some((c) => c.orig < 0)) {
    return rawCursor;
  }
  return targetRow.lineStartOrig;
}

/**
 * Expand the first occurrence of a single `PasteBlock` token using indexOf + slice
 * so `$1` / `$$` sequences remain verbatim.
 */
export function expandSinglePasteBlock(
  value: string,
  block: PasteBlock,
): { value: string; cursor: number } {
  if (!block.token) {
    return { value, cursor: [...value].length };
  }
  const idx = value.indexOf(block.token);
  if (idx === -1) {
    return { value, cursor: [...value].length };
  }
  const before = value.slice(0, idx);
  const after = value.slice(idx + block.token.length);
  const expanded = before + block.content + after;
  const cursor = [...before].length + [...block.content].length;
  return { value: expanded, cursor };
}

// ============================================================
// External Editor Resolution & Runner (Ctrl+G / /edit)
// ============================================================

export interface ExternalEditorSpec {
  command: string;
  args: string[];
  display: string;
}

export interface ExternalEditorResult {
  ok: boolean;
  text: string;
  changed: boolean;
  editor: string;
  error?: string;
}

/** Parse a command string (supporting double/single quotes and arguments). */
export function parseCommandString(raw: string): { command: string; args: string[] } {
  const parts: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  const trimmed = raw.trim();

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === "\\" && quote === '"' && i + 1 < trimmed.length && (trimmed[i + 1] === '"' || trimmed[i + 1] === "\\")) {
        current += trimmed[++i];
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        parts.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) {
    parts.push(current);
  }
  return {
    command: parts[0] ?? "",
    args: parts.slice(1),
  };
}

function defaultHasCommand(cmd: string, platform: NodeJS.Platform): boolean {
  try {
    const checker = platform === "win32" ? "where" : "which";
    const res = spawnSync(checker, [cmd], {
      stdio: "ignore",
      windowsHide: true,
      timeout: 1500,
    });
    return res.status === 0;
  } catch {
    return false;
  }
}

/**
 * Resolve the external editor command:
 * `$VISUAL` -> `$EDITOR` -> `code --wait` (if on PATH) -> `notepad.exe` (win32) / `vi` (POSIX).
 */
export function resolveExternalEditorCommand(opts?: {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  hasCommand?: (cmd: string) => boolean;
}): ExternalEditorSpec {
  const env = opts?.env ?? process.env;
  const platform = opts?.platform ?? process.platform;
  const hasCommand = opts?.hasCommand ?? ((cmd: string) => defaultHasCommand(cmd, platform));

  const envCandidate = (env.VISUAL?.trim() || env.EDITOR?.trim() || "");
  if (envCandidate) {
    const parsed = parseCommandString(envCandidate);
    if (parsed.command) {
      return {
        command: parsed.command,
        args: parsed.args,
        display: envCandidate,
      };
    }
  }

  if (hasCommand("code")) {
    return { command: "code", args: ["--wait"], display: "code --wait" };
  }

  if (platform === "win32") {
    return { command: "notepad.exe", args: [], display: "notepad.exe" };
  }
  return { command: "vi", args: [], display: "vi" };
}

/**
 * Open the prompt text inside an external editor using a temporary `.md` file.
 * Cleanly suspends and restores alt-screen, SGR mouse tracking, and raw mode.
 */
export function openInExternalEditor(
  initialText: string,
  opts?: {
    stdout?: Partial<NodeJS.WriteStream>;
    stdin?: NodeJS.ReadStream & { setRawMode?: (mode: boolean) => void };
    useAltScreen?: boolean;
    mouseEnabled?: boolean;
    editorSpec?: ExternalEditorSpec;
  },
): ExternalEditorResult {
  const spec = opts?.editorSpec ?? resolveExternalEditorCommand();
  const stdout = opts?.stdout ?? process.stdout;
  const stdin = opts?.stdin ?? (process.stdin as NodeJS.ReadStream & { setRawMode?: (mode: boolean) => void });
  const useAltScreen = opts?.useAltScreen ?? false;
  const mouseEnabled = opts?.mouseEnabled ?? false;
  const tmpFile = path.join(os.tmpdir(), `agyui-prompt-${process.pid}-${Date.now()}.md`);

  try {
    fs.writeFileSync(tmpFile, initialText, "utf8");
  } catch (err) {
    return {
      ok: false,
      text: initialText,
      changed: false,
      editor: spec.display,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  const isTTY = Boolean(stdout?.isTTY);
  if (isTTY && stdout.write) {
    if (mouseEnabled) stdout.write(SGR_MOUSE_DISABLE);
    if (useAltScreen) stdout.write("\x1b[?1049l");
    stdout.write("\x1b[?25h");
  }
  try {
    stdin?.setRawMode?.(false);
  } catch {
    // Ignore if stdin doesn't support raw mode toggle
  }

  const quoteWinCmdArg = (s: string) => `"${s.replace(/"/g, '""')}"`;

  const resolveWindowsBatchShim = (cmd: string): string | null => {
    if (/\.(cmd|bat)$/i.test(cmd)) {
      if (path.isAbsolute(cmd) || fs.existsSync(cmd)) return cmd;
    }
    try {
      const whereRes = spawnSync("where", [cmd], {
        stdio: "pipe",
        windowsHide: true,
        encoding: "utf8",
        timeout: 1500,
      });
      if (whereRes.status !== 0 || !whereRes.stdout) return null;
      const lines = whereRes.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      return lines.find((p) => /\.(cmd|bat)$/i.test(p)) ?? null;
    } catch {
      return null;
    }
  };

  const spawnWindowsBatch = (batchPath: string, args: string[]) => {
    const cmdLine = `"${[quoteWinCmdArg(batchPath), ...args.map(quoteWinCmdArg)].join(" ")}"`;
    return spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", cmdLine], {
      stdio: "inherit",
      windowsVerbatimArguments: true,
    });
  };

  let res: ReturnType<typeof spawnSync>;
  try {
    const allArgs = [...spec.args, tmpFile];
    if (process.platform === "win32" && /\.(cmd|bat)$/i.test(spec.command)) {
      const resolved = resolveWindowsBatchShim(spec.command) ?? spec.command;
      res = spawnWindowsBatch(resolved, allArgs);
    } else {
      res = spawnSync(spec.command, allArgs, {
        stdio: "inherit",
      });
      const errCode = (res.error as NodeJS.ErrnoException | undefined)?.code;
      if (
        process.platform === "win32" &&
        (errCode === "ENOENT" || errCode === "EINVAL")
      ) {
        const batchShim = resolveWindowsBatchShim(spec.command);
        if (batchShim) {
          res = spawnWindowsBatch(batchShim, allArgs);
        }
      }
    }
  } catch (err) {
    res = { error: err instanceof Error ? err : new Error(String(err)), status: 1 } as ReturnType<typeof spawnSync>;
  } finally {
    if (isTTY && stdout.write) {
      if (useAltScreen) stdout.write("\x1b[?1049h\x1b[H");
      if (mouseEnabled) stdout.write(SGR_MOUSE_ENABLE);
    }
    try {
      stdin?.setRawMode?.(true);
    } catch {
      // Ignore if stdin doesn't support raw mode toggle
    }
  }

  let updated = initialText;
  try {
    updated = fs.readFileSync(tmpFile, "utf8").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  } catch {
    // Keep initial text if temp file couldn't be read back
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // Ignore cleanup errors
    }
  }

  const ok = res.status === 0 && !res.error;
  return {
    ok,
    text: ok ? updated : initialText,
    changed: ok && updated !== initialText,
    editor: spec.display,
    error: ok
      ? undefined
      : res.error
        ? res.error.message
        : `Editor exited with status ${res.status ?? "null"}`,
  };
}
