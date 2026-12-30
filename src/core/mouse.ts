// mouse.ts
// SGR 1006 terminal mouse reporting parser + exact hit-testing for Sidebar & ModalPicker

import { StringDecoder } from "node:string_decoder";
import { monoSanitize } from "./frontend-modes.ts";
import { getDialogTopOffset, getDialogWidth, type DialogSize } from "./layout.ts";
import { displayWidth, fitDisplayWidth } from "./text-width.ts";
import type { AgyConversationItem, AgyMcpItem, AgyUsageGroup } from "./agy-control.ts";
import type { PromptFooterLayout, PromptFooterTarget } from "./composer.ts";
import type { ActiveRightPane, ModifiedFileStat } from "../components/Sidebar.tsx";

/** Enable basic click + all-motion hover + SGR 1006 extended coordinate reporting */
export const ENABLE_SGR_MOUSE = "\x1b[?1000h\x1b[?1003h\x1b[?1006h";
/** Disable SGR 1006 + all-motion + basic click tracking */
export const DISABLE_SGR_MOUSE = "\x1b[?1006l\x1b[?1003l\x1b[?1000l";

export type MouseAction = "move" | "down" | "up" | "wheelUp" | "wheelDown";
export type MouseButton = "left" | "middle" | "right" | "none";

export interface MouseEvent {
  action: MouseAction;
  button: MouseButton;
  /** 1-based terminal column */
  x: number;
  /** 1-based terminal row */
  y: number;
  shift: boolean;
  meta: boolean;
  ctrl: boolean;
}

const SGR_MOUSE_RE = /^(?:\x1b)?\[<(\d+);(\d+);(\d+)([Mm])$/;
const SGR_MOUSE_CHUNK_RE = /^(?:\x1b)?\[<[0-9;]*[Mm]?$/;

/**
 * Parse SGR 1006 mouse sequence delivered by Ink v8 `useInput`
 * (Ink strips the leading `\x1b`, so sequences typically arrive as `[<Cb;Cx;CyM`).
 */
export function parseSgrMouseInput(input: string): MouseEvent | null {
  const m = SGR_MOUSE_RE.exec(input);
  if (!m) return null;

  const cb = Number.parseInt(m[1], 10);
  const x = Number.parseInt(m[2], 10);
  const y = Number.parseInt(m[3], 10);
  const suffix = m[4];

  if (!Number.isFinite(cb) || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  const shift = (cb & 4) !== 0;
  const meta = (cb & 8) !== 0;
  const ctrl = (cb & 16) !== 0;
  const lowBits = cb & 3;

  const decodeButton = (): MouseButton => {
    if (lowBits === 0) return "left";
    if (lowBits === 1) return "middle";
    if (lowBits === 2) return "right";
    return "none";
  };

  if ((cb & 64) !== 0) {
    if (lowBits === 0) {
      return { action: "wheelUp", button: "none", x, y, shift, meta, ctrl };
    }
    if (lowBits === 1) {
      return { action: "wheelDown", button: "none", x, y, shift, meta, ctrl };
    }
    return null;
  }

  if ((cb & 32) !== 0) {
    return { action: "move", button: decodeButton(), x, y, shift, meta, ctrl };
  }

  if (suffix === "m") {
    return { action: "up", button: decodeButton(), x, y, shift, meta, ctrl };
  }

  return { action: "down", button: decodeButton(), x, y, shift, meta, ctrl };
}

/**
 * Guard helper to prevent partial/unhandled SGR or legacy X10 mouse chunks
 * from leaking into prompt, modal, or shell text inputs.
 */
export function isMouseEscapeChunk(input: string): boolean {
  if (!input) return false;
  if (SGR_MOUSE_CHUNK_RE.test(input)) return true;
  if (input.startsWith("[M") && input.length >= 5) return true;
  return false;
}

export type SidebarHoverTarget =
  | { kind: "tab"; pane: ActiveRightPane }
  | { kind: "tab_cycle" }
  | { kind: "close" }
  | { kind: "title" }
  | { kind: "mode" }
  | { kind: "effort" }
  | { kind: "diff" }
  | { kind: "model" }
  | { kind: "transport" }
  | { kind: "thinking" }
  | { kind: "context" }
  | { kind: "quota_header" }
  | { kind: "quota_bucket"; groupIndex: number; bucketIndex: number; label: string; pct: number }
  | { kind: "sparkline"; col: number; value: number }
  | { kind: "mcp_header" }
  | { kind: "mcp_item"; index: number; name: string }
  | { kind: "modified_item"; index: number; path: string }
  | { kind: "conversation"; index: number; id: string }
  | { kind: "shell_area" };

export function sameSidebarHoverTarget(
  a: SidebarHoverTarget | null,
  b: SidebarHoverTarget | null,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  switch (a.kind) {
    case "tab":
      return a.pane === (b as Extract<SidebarHoverTarget, { kind: "tab" }>).pane;
    case "quota_bucket": {
      const bb = b as Extract<SidebarHoverTarget, { kind: "quota_bucket" }>;
      return a.groupIndex === bb.groupIndex && a.bucketIndex === bb.bucketIndex;
    }
    case "sparkline":
      return a.col === (b as Extract<SidebarHoverTarget, { kind: "sparkline" }>).col;
    case "mcp_item":
      return a.index === (b as Extract<SidebarHoverTarget, { kind: "mcp_item" }>).index;
    case "modified_item":
      return a.index === (b as Extract<SidebarHoverTarget, { kind: "modified_item" }>).index;
    case "conversation":
      return a.index === (b as Extract<SidebarHoverTarget, { kind: "conversation" }>).index;
    default:
      return true;
  }
}

export interface SidebarLayoutSpec {
  width: number;
  height: number;
  paneMode: ActiveRightPane;
  agyMode: string;
  effortLabel: string;
  diffMode: string;
  hasContext: boolean;
  usageGroups: AgyUsageGroup[];
  usageHistory: number[];
  mcpServers: AgyMcpItem[];
  modifiedFiles: ModifiedFileStat[];
  conversations: AgyConversationItem[];
  selectedConversationIdx?: number;
  isFullscreen?: boolean;
}

/**
 * Compute visible conversation slice for the Sidebar `agentview` pane.
 * Each conversation renders 2 rows (title + metadata) below a 6-row header + 1-row bottom padding.
 */
export function computeAgentViewWindow(
  selectedIdx: number,
  total: number,
  height: number,
): { start: number; visibleCount: number } {
  const visibleCount = Math.max(1, Math.floor((height - 7) / 2));
  if (total <= visibleCount) {
    return { start: 0, visibleCount };
  }
  const safeSel = Math.max(0, Math.min(total - 1, selectedIdx));
  const half = Math.floor(visibleCount / 2);
  let start = Math.max(0, safeSel - half);
  if (start + visibleCount > total) {
    start = Math.max(0, total - visibleCount);
  }
  return { start, visibleCount };
}

function sampleSparklineValue(values: number[], col: number, width: number): number {
  if (values.length === 0 || width <= 0) return 0;
  const idx = Math.min(values.length - 1, Math.floor((col / width) * values.length));
  const v = values[idx];
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

/**
 * Exact 0-based local coordinate hit-test against `Sidebar.tsx`.
 * `localX` and `localY` are relative to the Sidebar top-left corner.
 */
export function hitTestSidebar(
  localX: number,
  localY: number,
  spec: SidebarLayoutSpec,
): SidebarHoverTarget | null {
  if (localX < 0 || localX >= spec.width || localY < 0 || localY >= spec.height) {
    return null;
  }

  const padX = spec.width >= 16 ? 2 : 1;
  const innerW = Math.max(1, spec.width - padX * 2);
  const contentX = localX - padX;

  // Row 1: Tab bar (`paddingY={1}` occupies row 0)
  if (localY === 1) {
    const compactTabs = innerW < 26;
    const tabs: Array<{ id: ActiveRightPane; text: string }> = compactTabs
      ? [
          { id: "sidebar", text: "inf " },
          { id: "agentview", text: "agt " },
          { id: "shell", text: "sh " },
        ]
      : [
          { id: "sidebar", text: " info " },
          { id: "agentview", text: " agents " },
          { id: "shell", text: " shell " },
        ];
    const gap = compactTabs ? 0 : 1;
    let cursor = 0;
    for (const tab of tabs) {
      const start = cursor;
      const end = cursor + tab.text.length;
      if (contentX >= start && contentX < end) {
        return { kind: "tab", pane: tab.id };
      }
      cursor = end + gap;
    }
    if (spec.isFullscreen && innerW >= 24) {
      if (contentX >= innerW - 3 && contentX < innerW) {
        return { kind: "close" };
      }
      if (contentX >= innerW - 6 && contentX < innerW - 4) {
        return { kind: "tab_cycle" };
      }
    } else if (spec.isFullscreen && innerW >= 18) {
      if (contentX >= innerW - 3 && contentX < innerW) {
        return { kind: "close" };
      }
    } else if (innerW >= 18 && contentX >= innerW - 2 && contentX < innerW) {
      return { kind: "tab_cycle" };
    }
    return null;
  }

  if (spec.paneMode === "agentview") {
    if (localY >= 6) {
      const { start, visibleCount } = computeAgentViewWindow(
        spec.selectedConversationIdx ?? 0,
        spec.conversations.length,
        spec.height,
      );
      const rowIdx = Math.floor((localY - 6) / 2);
      const realIdx = start + rowIdx;
      if (rowIdx >= 0 && rowIdx < visibleCount && realIdx < spec.conversations.length) {
        return { kind: "conversation", index: realIdx, id: spec.conversations[realIdx].id };
      }
    }
    return null;
  }

  if (spec.paneMode === "shell") {
    if (localY >= 3) {
      return { kind: "shell_area" };
    }
    return null;
  }

  // Default paneMode === "sidebar" (`info`)
  if (contentX < 0 || contentX >= innerW) return null;

  if (localY === 3) return { kind: "title" };

  if (localY === 4) {
    const modeLen = [...spec.agyMode].length;
    const effortLen = [...spec.effortLabel].length;
    const diffLen = [...spec.diffMode].length;
    const sepLen = 3; // " · " or " - "
    const modeEnd = modeLen;
    if (contentX < modeEnd) return { kind: "mode" };
    if (effortLen > 0) {
      const effortStart = modeEnd + sepLen;
      const effortEnd = effortStart + effortLen;
      const diffStart = effortEnd + sepLen;
      const diffEnd = diffStart + diffLen;
      if (contentX >= effortStart && contentX < effortEnd) return { kind: "effort" };
      if (contentX >= diffStart && contentX < diffEnd) return { kind: "diff" };
      return null;
    }
    const diffStart = modeEnd + sepLen;
    const diffEnd = diffStart + diffLen;
    if (contentX >= diffStart && contentX < diffEnd) return { kind: "diff" };
    return null;
  }

  if (localY === 5) return { kind: "model" };
  if (localY === 6) return { kind: "transport" };
  if (localY === 7) return { kind: "thinking" };

  let nextY = 8;
  if (spec.hasContext) {
    if (localY === 8) return { kind: "context" };
    nextY = 9;
  }

  // Blank line (`marginTop={1}`) before Quota section
  nextY += 1;
  if (localY === nextY) return { kind: "quota_header" };
  nextY += 1;

  if (spec.usageGroups.length === 0) {
    nextY += 1; // "Loading agy usage..."
  } else {
    const groups = spec.usageGroups.slice(0, 2);
    for (let gIdx = 0; gIdx < groups.length; gIdx++) {
      nextY += 1; // group name
      const g = groups[gIdx];
      for (let bIdx = 0; bIdx < g.buckets.length; bIdx++) {
        if (localY === nextY) {
          const b = g.buckets[bIdx];
          return {
            kind: "quota_bucket",
            groupIndex: gIdx,
            bucketIndex: bIdx,
            label: b.window || b.name,
            pct: Math.round(b.remainingFraction * 100),
          };
        }
        nextY += 1;
      }
    }
  }

  // Sparkline row
  const sparkWidth = Math.max(1, Math.min(23, innerW >= 12 ? innerW - 2 : innerW));
  if (localY === nextY) {
    if (contentX >= 0 && contentX < sparkWidth) {
      return {
        kind: "sparkline",
        col: contentX,
        value: sampleSparklineValue(spec.usageHistory, contentX, sparkWidth),
      };
    }
    return null;
  }
  nextY += 1;

  // Blank line (`marginTop={1}`) before MCP section
  nextY += 1;
  if (localY === nextY) return { kind: "mcp_header" };
  nextY += 1;

  if (spec.mcpServers.length === 0) {
    nextY += 1; // "No MCP servers"
  } else {
    const servers = spec.mcpServers.slice(0, 5);
    for (let mIdx = 0; mIdx < servers.length; mIdx++) {
      if (localY === nextY) {
        return { kind: "mcp_item", index: mIdx, name: servers[mIdx].name };
      }
      nextY += 1;
    }
  }

  // Modified files section
  if (spec.modifiedFiles.length > 0) {
    nextY += 1; // marginTop={1}
    nextY += 1; // "Modified (N)" header
    const files = spec.modifiedFiles.slice(0, 5);
    for (let fIdx = 0; fIdx < files.length; fIdx++) {
      if (localY === nextY) {
        return { kind: "modified_item", index: fIdx, path: files[fIdx].path };
      }
      nextY += 1;
    }
  }

  return null;
}

export interface ModalPickerHitSpec {
  terminalWidth: number;
  terminalHeight: number;
  size: DialogSize;
  hasSubtitle: boolean;
  visibleCount: number;
  closeLabel?: string;
  mono?: boolean;
}

export type ModalPickerHitResult =
  | { kind: "outside" }
  | { kind: "close" }
  | { kind: "option"; visibleIndex: number }
  | { kind: "inside" };

/**
 * Exact 1-based terminal coordinate hit-test against Fullscreen `ModalPicker`.
 */
export function hitTestModalPicker(
  x: number,
  y: number,
  spec: ModalPickerHitSpec,
): ModalPickerHitResult {
  const col = x - 1;
  const row = y - 1;
  const modalWidth = Math.max(20, Math.min(getDialogWidth(spec.size), spec.terminalWidth - 2));
  const modalX = Math.floor((spec.terminalWidth - modalWidth) / 2);
  const modalY = Math.max(0, Math.floor(getDialogTopOffset(spec.terminalHeight, false)));
  const border = spec.mono ? 1 : 0;
  const closeLen = (spec.closeLabel ?? "esc").length;
  const subtitleRows = spec.hasSubtitle ? 2 : 0;
  const listRows = Math.max(1, spec.visibleCount);
  const modalHeight = border * 2 + 1 + 1 + subtitleRows + 1 + 1 + 1 + 1 + listRows + 1 + 1 + 1;

  if (col < modalX || col >= modalX + modalWidth || row < modalY || row >= modalY + modalHeight) {
    return { kind: "outside" };
  }

  const titleRow = modalY + border + 1;
  const closeEnd = modalX + modalWidth - border - 2;
  const closeStart = closeEnd - closeLen;
  if (row === titleRow && col >= closeStart && col < closeEnd) {
    return { kind: "close" };
  }

  const optionsStartRow = modalY + border + 5 + subtitleRows;
  if (spec.visibleCount > 0 && row >= optionsStartRow && row < optionsStartRow + spec.visibleCount) {
    return { kind: "option", visibleIndex: row - optionsStartRow };
  }

  return { kind: "inside" };
}

const SGR_MOUSE_GLOBAL_RE = /\x1b\[<(\d+);(\d+);(\d+)([Mm])/g;
const INCOMPLETE_SGR_TAIL_RE = /\x1b\[<[0-9;]*$/;
const F1_KEY_GLOBAL_RE = /\x1b(?:OP|\[11~|\[\[A|\[P)/g;

/**
 * Extract terminal F1 escape sequences (`\x1bOP`, `\x1b[11~`, `\x1b[[A`, `\x1b[P`)
 * before Ink v8 strips `f1` as a non-alphanumeric key with no `key.f1` flag.
 */
export function extractF1KeyEvents(chunk: string): { passthrough: string; count: number } {
  let count = 0;
  F1_KEY_GLOBAL_RE.lastIndex = 0;
  const passthrough = chunk.replace(F1_KEY_GLOBAL_RE, () => {
    count += 1;
    return "";
  });
  return { passthrough, count };
}

export interface ElementRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ModalRectHitResult =
  | { kind: "outside" }
  | { kind: "close" }
  | { kind: "option"; visibleIndex: number }
  | { kind: "action"; action: "expand_paste" | "picker_footer" }
  | { kind: "inside" };

/**
 * Exact 1-based terminal coordinate hit-test against a Yoga-measured modal dialog box rect.
 */
export function hitTestModalRect(
  x: number,
  y: number,
  rect: ElementRect,
  spec: {
    closeLabel?: string;
    mono?: boolean;
    tight?: boolean;
    kind: "picker" | "keys" | "preview";
    hasSubtitle?: boolean;
    visibleCount?: number;
    footerActionSpan?: { start: number; end: number } | null;
  },
): ModalRectHitResult {
  const col = x - 1;
  const row = y - 1;
  if (
    rect.width <= 0 ||
    rect.height <= 0 ||
    col < rect.x ||
    col >= rect.x + rect.width ||
    row < rect.y ||
    row >= rect.y + rect.height
  ) {
    return { kind: "outside" };
  }

  const border = spec.mono ? 1 : 0;
  const padTop = spec.tight ? 0 : 1;
  const titleRow = rect.y + border + padTop;
  const closeLen = [...(spec.closeLabel ?? "esc")].length;
  const closeEnd = rect.x + rect.width - border - 2;
  const closeStart = closeEnd - closeLen;
  if (row === titleRow && col >= closeStart && col < closeEnd) {
    return { kind: "close" };
  }

  if (spec.kind === "picker" && (spec.visibleCount ?? 0) > 0) {
    const optionsStartRow = rect.y + border + (padTop + 4) + (spec.hasSubtitle ? 2 : 0);
    if (row >= optionsStartRow && row < optionsStartRow + (spec.visibleCount ?? 0)) {
      return { kind: "option", visibleIndex: row - optionsStartRow };
    }
  }

  if ((spec.kind === "preview" || spec.kind === "picker") && spec.footerActionSpan) {
    const footerRow = rect.y + rect.height - border - 2;
    const localContentX = col - (rect.x + border + 2);
    if (
      row === footerRow &&
      localContentX >= spec.footerActionSpan.start &&
      localContentX < spec.footerActionSpan.end
    ) {
      return {
        kind: "action",
        action: spec.kind === "picker" ? "picker_footer" : "expand_paste",
      };
    }
  }

  return { kind: "inside" };
}

export type BottomBarTargetKind = "git" | "cwd" | "theme" | "transport" | "diff" | "update";

export interface BottomBarSpan {
  kind: BottomBarTargetKind;
  start: number;
  end: number;
  text: string;
}

export interface BottomBarLayout {
  leftText: string;
  rightText: string;
  gitSpan: BottomBarSpan | null;
  cwdSpan: BottomBarSpan | null;
  themeSpan: BottomBarSpan | null;
  transportSpan: BottomBarSpan | null;
  diffSpan: BottomBarSpan | null;
  updateSpan: BottomBarSpan | null;
  sep: string;
}

function clipBottomBarText(s: string, max: number): string {
  if (max <= 0) return "";
  const chars = [...s];
  if (chars.length <= max) return s;
  if (max <= 3) return chars.slice(0, max).join("");
  return `${chars.slice(0, max - 3).join("")}...`;
}

/**
 * Shared layout & 0-based terminal column hit-spans for the Fullscreen bottom status bar.
 */
export function computeBottomBarLayout(opts: {
  cols: number;
  padX: number;
  gitBranch?: string | null;
  gitDirtyCount?: number;
  cwd: string;
  themeName: string;
  transportLabel: string;
  diffMode: string;
  updateHint?: string | null;
  mono?: boolean;
}): BottomBarLayout {
  const mono = opts.mono ?? false;
  const footerBudget = Math.max(12, opts.cols - opts.padX * 2);
  const sep = mono ? "-" : "\u00b7";
  const sepFull = ` ${sep} `;
  const updatePart = opts.updateHint ? `${sepFull}${opts.updateHint}` : "";
  const rightMetaRaw = `${opts.themeName}${sepFull}${opts.transportLabel}${sepFull}${opts.diffMode} diff${updatePart}`;
  const rightMeta = mono ? monoSanitize(rightMetaRaw) : rightMetaRaw;
  const gitPill = opts.gitBranch
    ? `${mono ? "git:" : "\u2387 "}${mono ? monoSanitize(opts.gitBranch) : opts.gitBranch}${(opts.gitDirtyCount ?? 0) > 0 ? ` *${opts.gitDirtyCount}` : ""}`
    : "";
  const cwdRaw = mono ? monoSanitize(opts.cwd) : opts.cwd;
  const maxLeft = Math.max(0, footerBudget - [...rightMeta].length - 2);
  const leftRaw = gitPill ? `${gitPill}${sepFull}${cwdRaw}` : cwdRaw;
  const leftText = clipBottomBarText(leftRaw, maxLeft);
  const rightText = clipBottomBarText(rightMeta, footerBudget);

  const leftStart = opts.padX;
  const leftLen = [...leftText].length;
  let gitSpan: BottomBarSpan | null = null;
  let cwdSpan: BottomBarSpan | null = null;
  if (leftLen > 0) {
    if (gitPill) {
      const gitLen = [...gitPill].length;
      const clampedGitEnd = Math.min(gitLen, leftLen);
      if (clampedGitEnd > 0) {
        gitSpan = {
          kind: "git",
          start: leftStart,
          end: leftStart + clampedGitEnd,
          text: [...leftText].slice(0, clampedGitEnd).join(""),
        };
      }
      const cwdStartOff = gitLen + [...sepFull].length;
      if (cwdStartOff < leftLen) {
        cwdSpan = {
          kind: "cwd",
          start: leftStart + cwdStartOff,
          end: leftStart + leftLen,
          text: [...leftText].slice(cwdStartOff).join(""),
        };
      }
    } else {
      cwdSpan = {
        kind: "cwd",
        start: leftStart,
        end: leftStart + leftLen,
        text: leftText,
      };
    }
  }

  const rightChars = [...rightText];
  const rightLen = rightChars.length;
  const rightStart = Math.max(opts.padX, opts.cols - opts.padX - rightLen);
  const themeRaw = mono ? monoSanitize(opts.themeName) : opts.themeName;
  const transportRaw = mono ? monoSanitize(opts.transportLabel) : opts.transportLabel;
  const diffRaw = mono ? monoSanitize(`${opts.diffMode} diff`) : `${opts.diffMode} diff`;
  const updateRaw = opts.updateHint ? (mono ? monoSanitize(opts.updateHint) : opts.updateHint) : "";

  const rightParts: Array<{ kind: BottomBarTargetKind; raw: string }> = [
    { kind: "theme", raw: themeRaw },
    { kind: "transport", raw: transportRaw },
    { kind: "diff", raw: diffRaw },
  ];
  if (updateRaw) rightParts.push({ kind: "update", raw: updateRaw });

  const spanMap: Partial<Record<BottomBarTargetKind, BottomBarSpan | null>> = {};
  let cursor = 0;
  for (let i = 0; i < rightParts.length; i++) {
    const part = rightParts[i];
    if (i > 0) cursor += [...sepFull].length;
    const pLen = [...part.raw].length;
    if (cursor >= rightLen) break;
    const endOff = Math.min(rightLen, cursor + pLen);
    if (endOff > cursor) {
      spanMap[part.kind] = {
        kind: part.kind,
        start: rightStart + cursor,
        end: rightStart + endOff,
        text: rightChars.slice(cursor, endOff).join(""),
      };
    }
    cursor += pLen;
  }

  return {
    leftText,
    rightText,
    gitSpan,
    cwdSpan,
    themeSpan: spanMap.theme ?? null,
    transportSpan: spanMap.transport ?? null,
    diffSpan: spanMap.diff ?? null,
    updateSpan: spanMap.update ?? null,
    sep,
  };
}

export function hitTestBottomBar(
  col0: number,
  layout: BottomBarLayout,
): BottomBarTargetKind | null {
  const spans = [
    layout.gitSpan,
    layout.cwdSpan,
    layout.themeSpan,
    layout.transportSpan,
    layout.diffSpan,
    layout.updateSpan,
  ];
  for (const s of spans) {
    if (s && col0 >= s.start && col0 < s.end) {
      return s.kind;
    }
  }
  return null;
}

export type FindBarTargetKind = "input" | "next" | "prev" | "close";

export interface FindBarSpan {
  kind: FindBarTargetKind;
  start: number;
  end: number;
}

export interface FindBarLayout {
  showHint: boolean;
  hint: string;
  inputSpan: FindBarSpan;
  nextSpan: FindBarSpan | null;
  prevSpan: FindBarSpan | null;
  closeSpan: FindBarSpan | null;
}

/**
 * Shared layout & 0-based local column hit-spans for the inline Ctrl+F / `/find` bar.
 */
export function computeFindBarLayout(opts: {
  width: number;
  mono?: boolean;
}): FindBarLayout {
  const mono = opts.mono ?? false;
  const sep = mono ? "-" : "\u00b7";
  const nextLabel = "Enter/n next";
  const prevLabel = "N prev";
  const closeLabel = "Esc close";
  const hint = `${nextLabel} ${sep} ${prevLabel} ${sep} ${closeLabel}`;
  const showHint = opts.width >= 56;

  if (!showHint) {
    return {
      showHint: false,
      hint,
      inputSpan: { kind: "input", start: 1, end: Math.max(1, opts.width - 1) },
      nextSpan: null,
      prevSpan: null,
      closeSpan: null,
    };
  }

  const hintLen = [...hint].length;
  const rightStart = Math.max(1, opts.width - 1 - hintLen);
  const nextOffset = hint.indexOf(nextLabel);
  const prevOffset = hint.indexOf(prevLabel);
  const closeOffset = hint.indexOf(closeLabel);

  return {
    showHint: true,
    hint,
    inputSpan: { kind: "input", start: 1, end: Math.max(1, rightStart - 1) },
    nextSpan:
      nextOffset >= 0
        ? { kind: "next", start: rightStart + nextOffset, end: rightStart + nextOffset + nextLabel.length }
        : null,
    prevSpan:
      prevOffset >= 0
        ? { kind: "prev", start: rightStart + prevOffset, end: rightStart + prevOffset + prevLabel.length }
        : null,
    closeSpan:
      closeOffset >= 0
        ? { kind: "close", start: rightStart + closeOffset, end: rightStart + closeOffset + closeLabel.length }
        : null,
  };
}

export function hitTestFindBar(
  localX: number,
  layout: FindBarLayout,
): FindBarTargetKind | null {
  if (localX < 0) return null;
  if (layout.closeSpan && localX >= layout.closeSpan.start && localX < layout.closeSpan.end) {
    return "close";
  }
  if (layout.prevSpan && localX >= layout.prevSpan.start && localX < layout.prevSpan.end) {
    return "prev";
  }
  if (layout.nextSpan && localX >= layout.nextSpan.start && localX < layout.nextSpan.end) {
    return "next";
  }
  if (localX >= layout.inputSpan.start && localX < layout.inputSpan.end) {
    return "input";
  }
  return null;
}

export type PlanBarTargetKind = "build" | "dismiss";

export interface PlanBarLayout {
  prefixText: string;
  buildLabel: string;
  dismissLabel: string;
  buildSpan: { start: number; end: number };
  dismissSpan: { start: number; end: number };
  compact: boolean;
}

/**
 * Shared layout & 0-based local column hit-spans for the clickable "Build this plan" handoff bar.
 */
export function computePlanBarLayout(opts: {
  width: number;
  mono?: boolean;
}): PlanBarLayout {
  const mono = opts.mono ?? false;
  const compact = opts.width < 48;
  const prefixText = mono ? "[Plan ready]" : "\u25aa Plan ready";
  const buildLabel = compact ? "[Build]" : "[Build & Execute]";
  const dismissLabel = "[Dismiss]";
  const rightEdge = Math.max(1, opts.width - 1);
  const dismissEnd = rightEdge;
  const dismissStart = Math.max(0, dismissEnd - dismissLabel.length);
  const buildEnd = Math.max(0, dismissStart - 2);
  const buildStart = Math.max(0, buildEnd - buildLabel.length);
  return {
    prefixText,
    buildLabel,
    dismissLabel,
    buildSpan: { start: buildStart, end: buildEnd },
    dismissSpan: { start: dismissStart, end: dismissEnd },
    compact,
  };
}

export function hitTestPlanBar(
  localX: number,
  layout: PlanBarLayout,
): PlanBarTargetKind | null {
  if (localX < 0) return null;
  if (localX >= layout.dismissSpan.start && localX < layout.dismissSpan.end) {
    return "dismiss";
  }
  if (localX >= layout.buildSpan.start && localX < layout.buildSpan.end) {
    return "build";
  }
  return null;
}

/** Hit-test the 0-based X coordinate on the PromptBox footer line. */
export function hitTestPromptFooter(
  localX: number,
  layout: PromptFooterLayout,
): PromptFooterTarget | null {
  if (localX < 0) return null;
  if (localX >= layout.mode.start && localX < layout.mode.end) {
    return { kind: "mode" };
  }
  if (layout.model && localX >= layout.model.start && localX < layout.model.end) {
    return { kind: "model" };
  }
  if (layout.effort && localX >= layout.effort.start && localX < layout.effort.end) {
    return { kind: "effort" };
  }
  if (layout.badge && localX >= layout.badge.start && localX < layout.badge.end) {
    return { kind: "badge" };
  }
  if (layout.tabMode && localX >= layout.tabMode.start && localX < layout.tabMode.end) {
    return { kind: "tab_mode" };
  }
  if (layout.commands && localX >= layout.commands.start && localX < layout.commands.end) {
    return { kind: "commands" };
  }
  return null;
}

/**
 * Hit-test option buttons in `PermissionDock` (0-based coordinates relative to dock top-left).
 * Mirrors `paddingX={2}`, `paddingY={1}`, header/title/(optional summary)/blank row, and `gap={2}`.
 */
export function hitTestPermissionDock(
  localX: number,
  localY: number,
  spec: {
    width: number;
    options: Array<{ name: string }>;
    hasSummary: boolean;
    dockHeight?: number;
  },
): number | null {
  if (localX < 0 || localX >= spec.width || localY < 0) return null;
  const optionStartX = 1 + 2; // left border + paddingX
  const maxLineX = spec.width - 2; // right paddingX
  const buttonsStartRow = spec.dockHeight !== undefined
    ? spec.dockHeight - 2
    : 1 + 1 + 1 + (spec.hasSummary ? 1 : 0) + 1;

  // Build wrapped button layout rows matching Ink flexbox `flexWrap="wrap"` with `gap={2}`
  const rows: Array<Array<{ index: number; start: number; end: number }>> = [[]];
  let cursor = optionStartX;
  for (let i = 0; i < spec.options.length; i++) {
    const labelLen = [...` [${i + 1}] ${spec.options[i].name} `].length;
    if (rows[rows.length - 1].length > 0 && cursor + labelLen > maxLineX) {
      rows.push([]);
      cursor = optionStartX;
    }
    rows[rows.length - 1].push({ index: i, start: cursor, end: cursor + labelLen });
    cursor += labelLen + 2; // gap={2}
  }

  const firstButtonRow =
    spec.dockHeight !== undefined ? buttonsStartRow - (rows.length - 1) : buttonsStartRow;
  const rowIdx = localY - firstButtonRow;
  if (rowIdx < 0 || rowIdx >= rows.length) return null;
  for (const btn of rows[rowIdx]) {
    if (localX >= btn.start && localX < btn.end) {
      return btn.index;
    }
  }
  return null;
}

/**
 * Hit-test rows inside `AutocompletePopover` (0-based coordinates relative to popover top-left).
 * Mirrors `paddingY={1}` + header row + 1 row per item (plus optional classic border in mono).
 */
export function hitTestAutocomplete(
  localX: number,
  localY: number,
  spec: { width: number; itemCount: number; mono?: boolean },
): number | null {
  if (spec.itemCount <= 0) return null;
  const border = spec.mono ? 1 : 0;
  if (localX < border || localX >= spec.width - border) return null;
  const firstItemRow = border + 1 + 1; // top border + paddingY + header row
  const idx = localY - firstItemRow;
  if (idx >= 0 && idx < spec.itemCount) return idx;
  return null;
}

/**
 * Map a clicked row on the vertical transcript scrollbar track (`0..viewportHeight-1`)
 * to the corresponding bottom-relative `transcriptScroll` value (`0..maxScroll`).
 */
export function hitTestTranscriptScrollbar(
  localY: number,
  viewportHeight: number,
  maxScroll: number,
): number {
  if (viewportHeight <= 1 || maxScroll <= 0) return 0;
  const clampedY = Math.max(0, Math.min(viewportHeight - 1, localY));
  const ratioFromTop = clampedY / (viewportHeight - 1);
  const targetScrollTop = Math.round(ratioFromTop * maxScroll);
  return Math.max(0, Math.min(maxScroll, maxScroll - targetScrollTop));
}

/**
 * Extract complete SGR 1006 mouse packets out of a raw stdin chunk, preserving
 * all non-mouse keyboard bytes (including standalone `\x1b` / arrow keys) with zero delay.
 * Only holds back an incomplete trailing `\x1b[<...` fragment until the next chunk.
 */
export function extractSgrMouseEvents(
  chunk: string,
  prevPending = "",
): { passthrough: string; events: MouseEvent[]; pending: string } {
  const combined = prevPending + chunk;
  const events: MouseEvent[] = [];
  let passthrough = "";
  let lastIndex = 0;

  SGR_MOUSE_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = SGR_MOUSE_GLOBAL_RE.exec(combined)) !== null) {
    if (match.index > lastIndex) {
      passthrough += combined.slice(lastIndex, match.index);
    }
    const parsed = parseSgrMouseInput(match[0]);
    if (parsed) events.push(parsed);
    lastIndex = match.index + match[0].length;
  }

  let remainder = combined.slice(lastIndex);
  let pending = "";
  const tailMatch = INCOMPLETE_SGR_TAIL_RE.exec(remainder);
  if (tailMatch) {
    pending = tailMatch[0];
    remainder = remainder.slice(0, tailMatch.index);
  }
  passthrough += remainder;

  return { passthrough, events, pending };
}

/**
 * Intercept SGR 1006 mouse packets and F1 escape sequences directly from `stdin.read()`
 * before Ink v8's `handleReadable` drops non-key CSI sequences or strips `f1`.
 * Restores original `stdin.read` on cleanup.
 */
export function attachStdinInterceptor(
  stdin: NodeJS.ReadableStream,
  handlers: {
    onMouse?: (event: MouseEvent) => void;
    onF1?: () => void;
  },
): () => void {
  const stream = stdin as { read: (size?: number) => string | Buffer | null };
  const originalRead = stream.read.bind(stdin);
  const decoder = new StringDecoder("utf8");
  let pending = "";
  let active = true;

  const wrappedRead = (size?: number): string | Buffer | null => {
    while (true) {
      const raw = originalRead(size);
      if (raw === null) return null;
      const isStr = typeof raw === "string";
      const text = isStr
        ? raw
        : Buffer.isBuffer(raw)
          ? decoder.write(raw)
          : String(raw);
      if (!text) continue;
      let passthrough = text;

      if (handlers.onMouse) {
        const result = extractSgrMouseEvents(passthrough, pending);
        pending = result.pending;
        for (const ev of result.events) {
          handlers.onMouse(ev);
        }
        passthrough = result.passthrough;
      }

      if (handlers.onF1 && passthrough.length > 0) {
        const f1 = extractF1KeyEvents(passthrough);
        for (let i = 0; i < f1.count; i++) {
          handlers.onF1();
        }
        passthrough = f1.passthrough;
      }

      if (passthrough.length > 0) {
        return isStr ? passthrough : Buffer.from(passthrough, "utf8");
      }
      // Pure mouse/F1 chunk — loop to drain any remaining buffered chunks without returning ""
    }
  };

  stream.read = wrappedRead;

  return () => {
    if (!active) return;
    active = false;
    pending = "";
    decoder.end();
    if (stream.read === wrappedRead) {
      stream.read = originalRead;
    }
  };
}

/**
 * Intercept SGR 1006 mouse sequences directly from `stdin.read()` before Ink v8's
 * `handleReadable` drops non-key CSI sequences. Restores original `stdin.read` on cleanup.
 */
export function attachSgrMouseInterceptor(
  stdin: NodeJS.ReadableStream,
  onMouse: (event: MouseEvent) => void,
): () => void {
  return attachStdinInterceptor(stdin, { onMouse });
}

export interface SessionTabItem {
  id: string;
  title: string;
  active: boolean;
}

export type SessionTabBarTarget =
  | { kind: "session"; id: string; title: string; index: number }
  | { kind: "new_session" }
  | { kind: "scroll_left" }
  | { kind: "scroll_right" };

export interface SessionTabSpan {
  kind: SessionTabBarTarget["kind"];
  id?: string;
  title?: string;
  index?: number;
  label: string;
  active: boolean;
  startCol: number;
  endCol: number;
}

export interface SessionTabBarLayout {
  cols: number;
  padX: number;
  spans: SessionTabSpan[];
  canScrollLeft: boolean;
  canScrollRight: boolean;
  scrollOffset: number;
  totalTabs: number;
}

export function sameSessionTabTarget(
  a: SessionTabBarTarget | null,
  b: SessionTabBarTarget | null,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === "session" && b.kind === "session") {
    return a.id === b.id && a.index === b.index;
  }
  return true;
}

/**
 * Compute exact 0-based column layout for the 1-row top SessionTabBar.
 * Guarantees every span fits strictly within `cols` display cells (`0` overflow).
 */
export function computeSessionTabBarLayout(opts: {
  cols: number;
  padX: number;
  tabs: SessionTabItem[];
  scrollOffset?: number;
  mono?: boolean;
}): SessionTabBarLayout {
  const cols = Math.max(0, Math.floor(opts.cols));
  const mono = Boolean(opts.mono);
  const padX = cols < 12 ? 0 : Math.max(0, Math.min(opts.padX, Math.floor(cols / 4)));
  const tabs = opts.tabs;
  const maxOffset = Math.max(0, tabs.length - 1);
  const scrollOffset = Math.max(0, Math.min(maxOffset, Math.floor(opts.scrollOffset ?? 0)));
  const spans: SessionTabSpan[] = [];

  if (cols <= 0) {
    return {
      cols,
      padX,
      spans,
      canScrollLeft: false,
      canScrollRight: false,
      scrollOffset,
      totalTabs: tabs.length,
    };
  }

  const rightLimit = cols - padX;
  const gap = cols >= 80 ? 2 : cols >= 20 ? 1 : 0;
  const newLabel = cols >= 48 ? " + New session " : cols >= 28 ? " + New " : " + ";
  const newLabelW = displayWidth(newLabel);
  const leftLabel = mono ? " < " : " \u2039 ";
  const rightLabel = mono ? " > " : " \u203a ";
  const arrowW = 3; // displayWidth of " < " / " ‹ "

  let cursor = padX;
  let canScrollLeft = false;
  let canScrollRight = false;

  if (scrollOffset > 0 && cursor + arrowW + gap + newLabelW <= rightLimit) {
    canScrollLeft = true;
    spans.push({
      kind: "scroll_left",
      label: leftLabel,
      active: false,
      startCol: cursor,
      endCol: cursor + arrowW,
    });
    cursor += arrowW + gap;
  }

  // Fit visible session tabs while reserving room for `+ New session` (and optional `›`)
  let lastVisibleIdx = scrollOffset - 1;
  for (let i = scrollOffset; i < tabs.length; i++) {
    const tab = tabs[i];
    const hasMoreAfter = i + 1 < tabs.length;
    const reserveRight = newLabelW + gap + (hasMoreAfter ? arrowW + gap : 0);
    const available = rightLimit - cursor - reserveRight;
    if (available < 4) {
      // If no tab fit yet, relax right-arrow reservation and try squeezing at least 1 tab
      if (spans.every((s) => s.kind !== "session")) {
        const relaxedAvail = rightLimit - cursor - newLabelW - gap;
        if (relaxedAvail >= 6) {
          const clean = mono ? monoSanitize(tab.title || "Session") : (tab.title || "Session");
          const maxTitleCols = Math.min(26, Math.max(4, relaxedAvail - 2));
          const label = ` ${fitDisplayWidth(clean, maxTitleCols, mono ? "~" : "\u2026")} `;
          const labelW = displayWidth(label);
          spans.push({
            kind: "session",
            id: tab.id,
            title: tab.title,
            index: i,
            label,
            active: tab.active,
            startCol: cursor,
            endCol: cursor + labelW,
          });
          cursor += labelW + gap;
          lastVisibleIdx = i;
        }
      }
      break;
    }

    const clean = mono ? monoSanitize(tab.title || "Session") : (tab.title || "Session");
    const maxTitleCols = Math.min(26, Math.max(4, available - 2));
    const label = ` ${fitDisplayWidth(clean, maxTitleCols, mono ? "~" : "\u2026")} `;
    const labelW = displayWidth(label);

    if (labelW > available && spans.some((s) => s.kind === "session")) {
      break;
    }
    if (cursor + labelW + gap + newLabelW > rightLimit) {
      break;
    }

    spans.push({
      kind: "session",
      id: tab.id,
      title: tab.title,
      index: i,
      label,
      active: tab.active,
      startCol: cursor,
      endCol: cursor + labelW,
    });
    cursor += labelW + gap;
    lastVisibleIdx = i;
  }

  // Place `+ New session` inline right after the visible tabs
  if (cursor + newLabelW <= rightLimit) {
    spans.push({
      kind: "new_session",
      label: newLabel,
      active: false,
      startCol: cursor,
      endCol: cursor + newLabelW,
    });
    cursor += newLabelW;
  } else if (newLabelW <= cols) {
    const start = Math.max(0, cols - newLabelW);
    spans.push({
      kind: "new_session",
      label: newLabel,
      active: false,
      startCol: start,
      endCol: start + newLabelW,
    });
    cursor = start + newLabelW;
  }

  if (lastVisibleIdx + 1 < tabs.length) {
    const arrowStart = cursor + (cursor > 0 && gap > 0 ? gap : 0);
    if (arrowStart + arrowW <= cols) {
      canScrollRight = true;
      spans.push({
        kind: "scroll_right",
        label: rightLabel,
        active: false,
        startCol: arrowStart,
        endCol: arrowStart + arrowW,
      });
    }
  }

  return {
    cols,
    padX,
    spans,
    canScrollLeft,
    canScrollRight,
    scrollOffset,
    totalTabs: tabs.length,
  };
}

/** Exact 0-based column hit-test for the top SessionTabBar. */
export function hitTestSessionTabBar(
  col0: number,
  layout: SessionTabBarLayout,
): SessionTabBarTarget | null {
  for (const span of layout.spans) {
    if (col0 >= span.startCol && col0 < span.endCol) {
      if (span.kind === "session" && span.id !== undefined && span.index !== undefined) {
        return { kind: "session", id: span.id, title: span.title ?? "", index: span.index };
      }
      if (span.kind === "new_session") return { kind: "new_session" };
      if (span.kind === "scroll_left") return { kind: "scroll_left" };
      if (span.kind === "scroll_right") return { kind: "scroll_right" };
    }
  }
  return null;
}
