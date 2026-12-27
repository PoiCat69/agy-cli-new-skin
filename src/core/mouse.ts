// mouse.ts
// SGR 1006 terminal mouse reporting parser + exact hit-testing for Sidebar & ModalPicker

import { getDialogTopOffset, getDialogWidth, type DialogSize } from "./layout.ts";
import type { AgyConversationItem, AgyMcpItem, AgyUsageGroup } from "./agy-control.ts";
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

  const innerW = Math.max(12, spec.width - 4);
  const contentX = localX - 2;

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
    if (innerW >= 18 && contentX >= innerW - 2 && contentX < innerW) {
      return { kind: "tab_cycle" };
    }
    return null;
  }

  if (spec.paneMode === "agentview") {
    if (localY >= 6) {
      const visibleCount = Math.max(4, spec.height - 8);
      const idx = Math.floor((localY - 6) / 2);
      if (idx >= 0 && idx < visibleCount && idx < spec.conversations.length) {
        return { kind: "conversation", index: idx, id: spec.conversations[idx].id };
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
  const sparkWidth = Math.min(23, Math.max(10, innerW - 2));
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
 * Intercept SGR 1006 mouse sequences directly from `stdin.read()` before Ink v8's
 * `handleReadable` drops non-key CSI sequences. Restores original `stdin.read` on cleanup.
 */
export function attachSgrMouseInterceptor(
  stdin: NodeJS.ReadableStream,
  onMouse: (event: MouseEvent) => void,
): () => void {
  const stream = stdin as { read: (size?: number) => string | Buffer | null };
  const originalRead = stream.read.bind(stdin);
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
          ? raw.toString("utf8")
          : String(raw);
      const result = extractSgrMouseEvents(text, pending);
      pending = result.pending;
      for (const ev of result.events) {
        onMouse(ev);
      }
      if (result.passthrough.length > 0) {
        return isStr ? result.passthrough : Buffer.from(result.passthrough, "utf8");
      }
      // Pure mouse chunk — loop to drain any remaining buffered chunks without returning ""
    }
  };

  stream.read = wrappedRead;

  return () => {
    if (!active) return;
    active = false;
    pending = "";
    if (stream.read === wrappedRead) {
      stream.read = originalRead;
    }
  };
}
