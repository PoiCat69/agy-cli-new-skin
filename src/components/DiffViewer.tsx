import React from "react";
import { Box, Text } from "ink";
import {
  buildSplitDiffRows,
  clipCell,
  parseUnifiedDiff,
  type DiffLine,
} from "../core/diff-parser.ts";
import { monoSanitize } from "../core/frontend-modes.ts";
import type { DiffViewMode } from "../core/layout.ts";

export interface DiffViewerProps {
  path: string;
  diffText: string;
  width: number;
  mode: DiffViewMode;
  theme: Record<string, any>;
  mono?: boolean;
  maxLines?: number;
}

function lineColors(kind: DiffLine["kind"] | undefined, theme: Record<string, any>) {
  if (kind === "add") {
    return {
      fg: theme.diff.text.added as string,
      bg: theme.diff.background.added as string,
      numBg: theme.diff.lineNumber.background.added as string,
      sign: "+",
    };
  }
  if (kind === "remove") {
    return {
      fg: theme.diff.text.removed as string,
      bg: theme.diff.background.removed as string,
      numBg: theme.diff.lineNumber.background.removed as string,
      sign: "-",
    };
  }
  return {
    fg: theme.diff.text.context as string,
    bg: theme.diff.background.context as string,
    numBg: theme.background.raised.base as string,
    sign: " ",
  };
}

export function DiffViewer({
  path: filePath,
  diffText,
  width,
  mode,
  theme,
  mono = false,
  maxLines = 40,
}: DiffViewerProps) {
  const safeWidth = Math.max(24, width);
  const parsed = parseUnifiedDiff(diffText, filePath);
  const headerPrefix = mono ? "<- Edit" : "\u2190 Edit";
  const headerStats = `+${parsed.additions} -${parsed.deletions} (${mode})`;

  if (mode === "split" && safeWidth >= 56) {
    const rows = buildSplitDiffRows(parsed).slice(0, maxLines);
    const half = Math.floor((safeWidth - 1) / 2);
    const rightHalf = safeWidth - half - 1;
    const sepChar = mono ? "|" : "\u2502";

    const formatSide = (line: DiffLine | undefined, colW: number) => {
      if (!line) return " ".repeat(colW);
      const num = String(line.oldLine ?? line.newLine ?? "").padStart(3, " ");
      const sign = line.kind === "add" ? "+" : line.kind === "remove" ? "-" : " ";
      const raw = `${num} ${sign} ${mono ? monoSanitize(line.text) : line.text}`;
      return clipCell(raw, colW).padEnd(colW, " ");
    };

    return (
      <Box flexDirection="column" width={safeWidth} marginY={0}>
        <Box flexDirection="row" justifyContent="space-between">
          <Text color={mono ? undefined : theme.text.base} bold wrap="truncate-end">
            {`${headerPrefix} ${mono ? monoSanitize(parsed.path) : parsed.path}`}
          </Text>
          <Text color={mono ? undefined : theme.text.muted}>{headerStats}</Text>
        </Box>
        {rows.map((row, idx) => {
          if (row.hunkHeader) {
            const text = clipCell(mono ? monoSanitize(row.hunkHeader) : row.hunkHeader, safeWidth);
            return (
              <Text
                key={idx}
                color={mono ? undefined : theme.diff.text.hunkHeader}
                backgroundColor={mono ? undefined : theme.background.raised.base}
              >
                {text.padEnd(safeWidth, " ")}
              </Text>
            );
          }
          const lc = lineColors(row.left?.kind, theme);
          const rc = lineColors(row.right?.kind, theme);
          return (
            <Box key={idx} flexDirection="row" width={safeWidth}>
              <Text color={mono ? undefined : lc.fg} backgroundColor={mono ? undefined : lc.bg}>
                {formatSide(row.left, half)}
              </Text>
              <Text color={mono ? undefined : theme.border.base}>{sepChar}</Text>
              <Text color={mono ? undefined : rc.fg} backgroundColor={mono ? undefined : rc.bg}>
                {formatSide(row.right, rightHalf)}
              </Text>
            </Box>
          );
        })}
      </Box>
    );
  }

  // Unified diff mode (<= 120 col atau pane sempit)
  const visibleLines = parsed.lines.slice(0, maxLines);
  return (
    <Box flexDirection="column" width={safeWidth} marginY={0}>
      <Box flexDirection="row" justifyContent="space-between">
        <Text color={mono ? undefined : theme.text.base} bold wrap="truncate-end">
          {`${headerPrefix} ${mono ? monoSanitize(parsed.path) : parsed.path}`}
        </Text>
        <Text color={mono ? undefined : theme.text.muted}>{headerStats}</Text>
      </Box>
      {visibleLines.map((line, idx) => {
        if (line.kind === "hunk") {
          const text = clipCell(mono ? monoSanitize(line.text) : line.text, safeWidth);
          return (
            <Text
              key={idx}
              color={mono ? undefined : theme.diff.text.hunkHeader}
              backgroundColor={mono ? undefined : theme.background.raised.base}
            >
              {text.padEnd(safeWidth, " ")}
            </Text>
          );
        }
        const c = lineColors(line.kind, theme);
        const num = String(line.newLine ?? line.oldLine ?? "").padStart(4, " ");
        const raw = `${num} ${c.sign} ${mono ? monoSanitize(line.text) : line.text}`;
        const fitted = clipCell(raw, safeWidth).padEnd(safeWidth, " ");
        return (
          <Text key={idx} color={mono ? undefined : c.fg} backgroundColor={mono ? undefined : c.bg}>
            {fitted}
          </Text>
        );
      })}
    </Box>
  );
}
