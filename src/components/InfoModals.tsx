import React from "react";
import { Box, Text, type DOMElement } from "ink";
import { monoSanitize } from "../core/frontend-modes.ts";
import { getDialogWidth } from "../core/layout.ts";
import { ModalDialog } from "./Overlays.tsx";

export interface ShortcutsModalProps {
  terminalWidth: number;
  terminalHeight: number;
  dialogTheme: Record<string, any>;
  accentColor: string;
  scrollOffset?: number;
  mono?: boolean;
  inline?: boolean;
  dialogRef?: React.Ref<DOMElement>;
  closeHovered?: boolean;
}

const SHORTCUT_GROUPS: Array<{ title: string; items: Array<[string, string]> }> = [
  {
    title: "Composer",
    items: [
      ["Shift+Enter / Ctrl+J", "Insert newline (auto-grow up to 6 lines)"],
      ["Up / Down", "Move lines or recall prompt history"],
      ["Ctrl+R", "Fuzzy reverse history search"],
      ["Ctrl+Z / Ctrl+Y", "Composer undo / redo"],
      ["Ctrl+G / /edit", "Open prompt in external $EDITOR"],
      ["Ctrl+W / Ctrl+U", "Delete word backward / clear line"],
      ["Alt+Up", "Pop latest queued prompt back to edit"],
      ["/paste [expand]", "Inspect or expand [Pasted N lines] chip"],
    ],
  },
  {
    title: "Navigation & Search",
    items: [
      ["Ctrl+F / /find", "Search transcript (n/Enter next, N prev)"],
      ["Ctrl+Up / Ctrl+Down", "Jump to previous / next user turn"],
      ["PgUp / PgDn", "Scroll transcript viewport"],
      ["Ctrl+P", "Command palette"],
      ["F1 / /keys", "Open / close this shortcuts overlay"],
      ["Esc", "Cancel turn / close modal or search bar"],
    ],
  },
  {
    title: "Panels & Modes",
    items: [
      ["Tab", "Toggle Build / Plan mode (/plan, /build)"],
      ["Ctrl+O / /thinking", "Toggle thinking sequence visibility"],
      ["Ctrl+B", "Toggle right Sidebar"],
      ["Ctrl+]", "Cycle right pane (info / agents / shell)"],
      ["Ctrl+T / /shell", "Focus integrated shell runner"],
      ["/new /reconnect", "Fresh session / reconnect ACP stdio"],
      ["/doctor /export", "Diagnostics report / export Markdown"],
    ],
  },
  {
    title: "Mouse & Copy",
    items: [
      ["Click footer pills", "Switch mode, model, effort, commands"],
      ["Click [#N copy]", "Copy specific fenced code block"],
      ["Click diff / think", "Expand diff or reveal thinking block"],
      ["Shift/Right-click", "Preview git diff for Sidebar modified file"],
      ["/copy [code [N]]", "Copy last reply, last code, or block #N"],
      ["/mouse [on|off]", "Toggle tracking for native drag-select"],
    ],
  },
];

const SHORTCUT_TOTAL_ROWS = SHORTCUT_GROUPS.reduce(
  (acc, g, idx) => acc + (idx > 0 ? 1 : 0) + 1 + g.items.length,
  0,
);

/** Compute maximum vertical scroll offset for `ShortcutsModal` at the given terminal height. */
export function computeShortcutsMaxScroll(terminalHeight: number, mono = false): number {
  const topOffset = Math.floor(terminalHeight / 4);
  const overhead = 6 + (mono ? 2 : 0) + 1; // ModalDialog chrome + bottom status bar
  const maxVisible = Math.max(4, Math.min(SHORTCUT_TOTAL_ROWS, terminalHeight - topOffset - overhead));
  return Math.max(0, SHORTCUT_TOTAL_ROWS - maxVisible);
}

/** Compute visible line count for `PreviewModal` without overflowing short terminals. */
export function computePreviewMaxVisible(
  terminalHeight: number,
  hasSubtitle = false,
  mono = false,
): number {
  const topOffset = Math.floor(terminalHeight / 4);
  const overhead = 6 + (hasSubtitle ? 2 : 0) + (mono ? 2 : 0) + 1; // ModalDialog chrome + bottom status bar
  return Math.max(4, Math.min(20, terminalHeight - topOffset - overhead));
}

function clip(text: string, max: number): string {
  if (max <= 0) return "";
  const clean = text.replace(/\t/g, "  ");
  const chars = [...clean];
  if (chars.length <= max) return clean;
  return max <= 3 ? chars.slice(0, max).join("") : `${chars.slice(0, max - 3).join("")}...`;
}

export function ShortcutsModal({
  terminalWidth,
  terminalHeight,
  dialogTheme,
  accentColor,
  scrollOffset = 0,
  mono = false,
  inline = false,
  dialogRef,
  closeHovered = false,
}: ShortcutsModalProps) {
  const modalW = Math.max(24, Math.min(getDialogWidth("large"), terminalWidth - 2));
  const innerW = Math.max(18, modalW - 4 - (mono ? 2 : 0));
  const keyColW = Math.min(24, Math.max(16, Math.floor(innerW * 0.36)));

  const rows: Array<{ kind: "header" | "item" | "spacer"; left?: string; right?: string }> = [];
  SHORTCUT_GROUPS.forEach((group, gIdx) => {
    if (gIdx > 0) rows.push({ kind: "spacer" });
    rows.push({ kind: "header", left: group.title });
    for (const [keys, desc] of group.items) {
      rows.push({ kind: "item", left: keys, right: desc });
    }
  });

  const topOffset = Math.floor(terminalHeight / 4);
  const overhead = 6 + (mono ? 2 : 0) + 1;
  const maxVisible = Math.max(4, Math.min(rows.length, terminalHeight - topOffset - overhead));
  const maxStart = Math.max(0, rows.length - maxVisible);
  const start = Math.max(0, Math.min(maxStart, scrollOffset));
  const visible = rows.slice(start, start + maxVisible);

  const textBase = dialogTheme.text.base as string;
  const textMuted = dialogTheme.text.muted as string;
  const sep = mono ? "-" : "\u00b7";

  return (
    <ModalDialog
      size="large"
      inline={inline}
      title="Keyboard & Mouse Shortcuts"
      closeLabel="esc / F1"
      terminalWidth={terminalWidth}
      terminalHeight={terminalHeight}
      dialogBg={dialogTheme.background.base}
      textBase={textBase}
      textMuted={textMuted}
      mono={mono}
      dialogRef={dialogRef}
      closeHovered={closeHovered}
      accentColor={accentColor}
    >
      <Box flexDirection="column" gap={0}>
        {visible.map((row, idx) => {
          if (row.kind === "spacer") {
            return <Text key={idx}>{""}</Text>;
          }
          if (row.kind === "header") {
            return (
              <Text key={idx} color={mono ? undefined : accentColor} bold wrap="truncate-end">
                {mono ? monoSanitize(row.left ?? "") : row.left ?? ""}
              </Text>
            );
          }
          const left = clip(mono ? monoSanitize(row.left ?? "") : row.left ?? "", keyColW).padEnd(
            keyColW,
            " ",
          );
          const right = clip(
            mono ? monoSanitize(row.right ?? "") : row.right ?? "",
            Math.max(8, innerW - keyColW - 2),
          );
          return (
            <Box key={idx} flexDirection="row">
              <Text color={mono ? undefined : textBase} bold>
                {left}
              </Text>
              <Text color={mono ? undefined : textMuted}>{`  ${right}`}</Text>
            </Box>
          );
        })}
      </Box>
      <Text color={mono ? undefined : textMuted} wrap="truncate-end">
        {rows.length > maxVisible
          ? `Rows ${start + 1}-${Math.min(rows.length, start + maxVisible)} of ${rows.length} ${sep} Up/Down/PgUp/PgDn scroll ${sep} esc / F1 close`
          : `Tip: Run /doctor for diagnostics ${sep} /help for command list ${sep} esc / F1 close`}
      </Text>
    </ModalDialog>
  );
}

export interface PreviewModalProps {
  title: string;
  subtitle?: string;
  lines: string[];
  isDiff?: boolean;
  scrollOffset: number;
  terminalWidth: number;
  terminalHeight: number;
  dialogTheme: Record<string, any>;
  theme: Record<string, any>;
  mono?: boolean;
  inline?: boolean;
  footerHint?: string;
  accentColor?: string;
  dialogRef?: React.Ref<DOMElement>;
  closeHovered?: boolean;
  expandHovered?: boolean;
}

export function computePreviewExpandSpan(opts: {
  linesCount: number;
  start: number;
  visibleLen: number;
  footerHint?: string;
  terminalWidth: number;
  mono?: boolean;
}): { start: number; end: number } | null {
  if (!opts.footerHint) return null;
  const actionLabel = "e expand inline";
  if (!opts.footerHint.includes(actionLabel)) return null;
  const mono = opts.mono ?? false;
  const modalW = Math.max(24, Math.min(getDialogWidth("large"), opts.terminalWidth - 2));
  const innerW = Math.max(18, modalW - 4 - (mono ? 2 : 0));
  const sep = mono ? "-" : "\u00b7";
  const rangeLabel =
    opts.linesCount === 0
      ? "0 lines"
      : `lines ${opts.start + 1}-${Math.min(opts.linesCount, opts.start + opts.visibleLen)} of ${opts.linesCount}`;
  const full = clip(`${rangeLabel} ${sep} ${opts.footerHint}`, innerW);
  const idx = full.indexOf(actionLabel);
  if (idx < 0) return null;
  return { start: idx, end: idx + actionLabel.length };
}

export function PreviewModal({
  title,
  subtitle,
  lines,
  isDiff = false,
  scrollOffset,
  terminalWidth,
  terminalHeight,
  dialogTheme,
  theme,
  mono = false,
  inline = false,
  footerHint,
  accentColor,
  dialogRef,
  closeHovered = false,
  expandHovered = false,
}: PreviewModalProps) {
  const modalW = Math.max(24, Math.min(getDialogWidth("large"), terminalWidth - 2));
  const innerW = Math.max(18, modalW - 4 - (mono ? 2 : 0));
  const maxVisible = computePreviewMaxVisible(terminalHeight, Boolean(subtitle), mono);
  const maxStart = Math.max(0, lines.length - maxVisible);
  const start = Math.max(0, Math.min(maxStart, scrollOffset));
  const visible = lines.slice(start, start + maxVisible);

  const textBase = dialogTheme.text.base as string;
  const textMuted = dialogTheme.text.muted as string;
  const effectiveAccent = accentColor ?? (theme.hue?.blue?.["400"] as string) ?? textBase;
  const sep = mono ? "-" : "\u00b7";
  const rangeLabel =
    lines.length === 0
      ? "0 lines"
      : `lines ${start + 1}-${Math.min(lines.length, start + visible.length)} of ${lines.length}`;
  const defaultHint = `Up/Down/PgUp/PgDn scroll ${sep} esc close`;
  const footerText = clip(`${rangeLabel} ${sep} ${footerHint ?? defaultHint}`, innerW);
  const actionLabel = "e expand inline";
  const expandIdx =
    expandHovered && footerHint?.includes(actionLabel) ? footerText.indexOf(actionLabel) : -1;

  return (
    <ModalDialog
      size="large"
      inline={inline}
      title={title}
      closeLabel="esc"
      terminalWidth={terminalWidth}
      terminalHeight={terminalHeight}
      dialogBg={dialogTheme.background.base}
      textBase={textBase}
      textMuted={textMuted}
      mono={mono}
      dialogRef={dialogRef}
      closeHovered={closeHovered}
      accentColor={effectiveAccent}
    >
      {subtitle ? (
        <Text color={mono ? undefined : textMuted} wrap="truncate-end">
          {clip(mono ? monoSanitize(subtitle) : subtitle, innerW)}
        </Text>
      ) : null}
      <Box flexDirection="column" gap={0}>
        {visible.length === 0 ? (
          <Text color={mono ? undefined : textMuted}>(empty)</Text>
        ) : (
          visible.map((rawLine, idx) => {
            const safeLine = clip(mono ? monoSanitize(rawLine) : rawLine, innerW);
            let lineColor: string | undefined = textBase;
            if (isDiff) {
              if (rawLine.startsWith("+++") || rawLine.startsWith("---") || rawLine.startsWith("@@")) {
                lineColor = theme.diff?.text?.hunkHeader ?? textMuted;
              } else if (rawLine.startsWith("+")) {
                lineColor = theme.diff?.text?.added ?? textBase;
              } else if (rawLine.startsWith("-")) {
                lineColor = theme.diff?.text?.removed ?? textBase;
              } else {
                lineColor = theme.diff?.text?.context ?? textMuted;
              }
            }
            return (
              <Text key={start + idx} color={mono ? undefined : lineColor} wrap="truncate-end">
                {safeLine}
              </Text>
            );
          })
        )}
      </Box>
      {expandIdx >= 0 ? (
        <Box flexDirection="row">
          <Text color={mono ? undefined : textMuted}>{footerText.slice(0, expandIdx)}</Text>
          <Text color={mono ? undefined : effectiveAccent} bold inverse={mono}>
            {actionLabel}
          </Text>
          <Text color={mono ? undefined : textMuted}>
            {footerText.slice(expandIdx + actionLabel.length)}
          </Text>
        </Box>
      ) : (
        <Text color={mono ? undefined : textMuted} wrap="truncate-end">
          {footerText}
        </Text>
      )}
    </ModalDialog>
  );
}
