// composer.ts
// Pure Unicode code-point-safe multi-line composer editing, wrapping & smart paste helpers

import { stripModelEffortLabel } from "./agy-bridge.ts";
import { monoSanitize } from "./frontend-modes.ts";

export type PromptFooterTargetKind = "mode" | "model" | "effort" | "commands";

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
      fittedMeta = fitFooterText(metaText, metaBudget);
    }
  }

  const modeStart = 1 + spinnerVisualWidth + 1;
  const modeEnd = modeStart + modeLen;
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

  let commandsSpan: FooterSpan | null = null;
  if (showRightHint) {
    const rightStart = 1 + fullLeftWidth + footerGap;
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

  const rawChars = [...opts.value];
  if (rawChars.length === 0) {
    const safePlaceholder = mono ? monoSanitize(placeholder) : placeholder;
    const pChars = [...safePlaceholder];
    const fitted =
      pChars.length <= innerWidth
        ? safePlaceholder
        : innerWidth <= 3
          ? pChars.slice(0, innerWidth).join("")
          : `${pChars.slice(0, innerWidth - 3).join("")}...`;
    return {
      rows: [fitted.padEnd(innerWidth, " ")],
      totalRows: 1,
      isPlaceholder: true,
      hiddenAbove: 0,
      hiddenBelow: 0,
    };
  }

  const rawCursor = Math.max(0, Math.min(rawChars.length, opts.cursorPos ?? rawChars.length));
  const beforeRaw = rawChars.slice(0, rawCursor).join("");
  const afterRaw = rawChars.slice(rawCursor).join("");
  const beforeSafe = mono ? monoSanitize(beforeRaw) : beforeRaw;
  const afterSafe = mono ? monoSanitize(afterRaw) : afterRaw;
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
      rows: wrappedRows.map((r) => r.padEnd(innerWidth, " ")),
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
    rows: visible.map((r) => r.padEnd(innerWidth, " ")),
    totalRows,
    isPlaceholder: false,
    hiddenAbove: clampedStart,
    hiddenBelow: Math.max(0, totalRows - (clampedStart + visible.length)),
  };
}
