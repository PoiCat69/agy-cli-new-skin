import React from "react";
import { Box, Text } from "ink";
import {
  renderBrailleSparkline,
  renderQuotaBarParts,
  type AgyConversationItem,
  type AgyMcpItem,
  type AgyUsageGroup,
} from "../core/agy-control.ts";
import { stripModelEffortLabel } from "../core/agy-bridge.ts";
import { monoSanitize } from "../core/frontend-modes.ts";
import { ICONS } from "../core/motion.ts";
import type { SidebarHoverTarget } from "../core/mouse.ts";
import { TitleShimmer } from "./TitleShimmer.tsx";

export type ActiveRightPane = "sidebar" | "agentview" | "shell";

export interface ModifiedFileStat {
  path: string;
  additions: number;
  deletions: number;
}

export interface ShellEntry {
  id: string;
  command: string;
  output: string[];
  exitCode?: number | null;
  running: boolean;
}

export interface SidebarProps {
  width: number;
  height: number;
  paneMode: ActiveRightPane;
  sessionTitle: string;
  titleShimmerActive: boolean;
  agyMode: string;
  modelLabel: string;
  effortLabel: string;
  diffMode: string;
  transportLabel: string;
  showThinking?: boolean;
  contextUsed: number;
  contextSize: number;
  usageGroups: AgyUsageGroup[];
  usageHistory: number[];
  mcpServers: AgyMcpItem[];
  modifiedFiles: ModifiedFileStat[];
  conversations: AgyConversationItem[];
  selectedConversationIdx: number;
  shellEntries: ShellEntry[];
  shellInput: string;
  shellFocused: boolean;
  shellScrollOffset: number;
  theme: Record<string, any>;
  accentColor: string;
  animations?: boolean;
  mono?: boolean;
  hoveredTarget?: SidebarHoverTarget | null;
  sidebarContentSlot?: React.ReactNode;
  sidebarFooterSlot?: React.ReactNode;
}

function fit(s: string, max: number): string {
  if (max <= 0) return "";
  const chars = [...s];
  if (chars.length <= max) return s;
  return max <= 1 ? chars.slice(0, max).join("") : `${chars.slice(0, max - 1).join("")}~`;
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function Sidebar({
  width,
  height,
  paneMode,
  sessionTitle,
  titleShimmerActive,
  agyMode,
  modelLabel,
  effortLabel,
  diffMode,
  transportLabel,
  showThinking = false,
  contextUsed,
  contextSize,
  usageGroups,
  usageHistory,
  mcpServers,
  modifiedFiles,
  conversations,
  selectedConversationIdx,
  shellEntries,
  shellInput,
  shellFocused,
  shellScrollOffset,
  theme,
  accentColor,
  animations = true,
  mono = false,
  hoveredTarget = null,
  sidebarContentSlot,
  sidebarFooterSlot,
}: SidebarProps) {
  const innerW = Math.max(12, width - 4);
  const bgRaised = theme.background.raised.base as string;
  const bgRaisedHigh = theme.background.raised.high as string;
  const bgRaisedMax = (theme.background.raised.max as string) ?? bgRaisedHigh;
  const textBase = theme.text.base as string;
  const textMuted = theme.text.muted as string;
  const sep = mono ? "-" : "\u00b7";

  const compactTabs = innerW < 26;
  const tabs: Array<{ id: ActiveRightPane; label: string }> = compactTabs
    ? [
        { id: "sidebar", label: "inf" },
        { id: "agentview", label: "agt" },
        { id: "shell", label: "sh" },
      ]
    : [
        { id: "sidebar", label: "info" },
        { id: "agentview", label: "agents" },
        { id: "shell", label: "shell" },
      ];

  const isCycleHovered = hoveredTarget?.kind === "tab_cycle";

  const renderTabs = () => (
    <Box flexDirection="row" justifyContent="space-between" marginBottom={1}>
      <Box flexDirection="row" gap={compactTabs ? 0 : 1}>
        {tabs.map((t) => {
          const active = t.id === paneMode;
          const hovered = hoveredTarget?.kind === "tab" && hoveredTarget.pane === t.id;
          return (
            <Text
              key={t.id}
              color={mono ? undefined : active ? accentColor : hovered ? textBase : textMuted}
              backgroundColor={mono ? undefined : active || hovered ? bgRaisedHigh : bgRaised}
              bold={active || hovered}
              inverse={mono && active}
              underline={mono && hovered && !active}
            >
              {compactTabs ? `${t.label} ` : ` ${t.label} `}
            </Text>
          );
        })}
      </Box>
      {innerW >= 18 ? (
        <Text
          color={mono ? undefined : isCycleHovered ? accentColor : textMuted}
          backgroundColor={mono ? undefined : isCycleHovered ? bgRaisedHigh : bgRaised}
          bold={isCycleHovered}
          inverse={mono && isCycleHovered}
        >
          ^]
        </Text>
      ) : null}
    </Box>
  );

  if (paneMode === "agentview") {
    const visibleCount = Math.max(4, height - 8);
    const slice = conversations.slice(0, visibleCount);
    return (
      <Box
        width={width}
        backgroundColor={mono ? undefined : bgRaised}
        paddingX={2}
        paddingY={1}
        flexDirection="column"
      >
        {renderTabs()}
        <Text color={mono ? undefined : textBase} bold>
          {`${mono ? "*" : ICONS.onboarding} Agent View (${conversations.length})`}
        </Text>
        <Text color={mono ? undefined : textMuted}>
          {fit("Click or enter to load", innerW)}
        </Text>
        <Box flexDirection="column" marginTop={1} gap={0}>
          {slice.length === 0 ? (
            <Text color={mono ? undefined : textMuted}>No saved conversations</Text>
          ) : (
            slice.map((conv, idx) => {
              const active = idx === selectedConversationIdx;
              const hovered = hoveredTarget?.kind === "conversation" && hoveredTarget.index === idx;
              const badge = conv.status === "waiting" ? (mono ? "[!]" : "\u25cf") : (mono ? "o" : "\u25cb");
              const titleText = mono ? monoSanitize(conv.title) : conv.title;
              const rowBg = mono ? undefined : hovered ? bgRaisedHigh : bgRaised;
              return (
                <Box key={conv.id} flexDirection="column" marginBottom={0}>
                  <Text
                    color={mono ? undefined : active || hovered ? accentColor : textBase}
                    backgroundColor={rowBg}
                    bold={active || hovered}
                    inverse={mono && (active || hovered)}
                    wrap="truncate-end"
                  >
                    {fit(`${badge} ${titleText}`, innerW).padEnd(hovered ? innerW : 0, " ")}
                  </Text>
                  <Text
                    color={mono ? undefined : hovered ? textBase : textMuted}
                    backgroundColor={rowBg}
                    wrap="truncate-end"
                  >
                    {fit(`  ${conv.modified} ${sep} ${conv.size}`, innerW).padEnd(hovered ? innerW : 0, " ")}
                  </Text>
                </Box>
              );
            })
          )}
        </Box>
      </Box>
    );
  }

  if (paneMode === "shell") {
    const allLines: Array<{ text: string; isCmd?: boolean; isErr?: boolean }> = [];
    for (const entry of shellEntries) {
      allLines.push({
        text: `$ ${entry.command}${entry.running ? " ..." : entry.exitCode !== undefined && entry.exitCode !== 0 ? ` [exit ${entry.exitCode}]` : ""}`,
        isCmd: true,
        isErr: entry.exitCode !== undefined && entry.exitCode !== null && entry.exitCode !== 0,
      });
      for (const l of entry.output) {
        allLines.push({ text: l });
      }
    }
    const maxVisible = Math.max(4, height - 10);
    const endIdx = Math.max(0, allLines.length - shellScrollOffset);
    const startIdx = Math.max(0, endIdx - maxVisible);
    const windowLines = allLines.slice(startIdx, endIdx);
    const shellHovered = hoveredTarget?.kind === "shell_area";

    return (
      <Box
        width={width}
        backgroundColor={mono ? undefined : bgRaised}
        paddingX={2}
        paddingY={1}
        flexDirection="column"
      >
        {renderTabs()}
        <Box flexDirection="row" justifyContent="space-between">
          <Text color={mono ? undefined : shellFocused || shellHovered ? accentColor : textBase} bold>
            {`Shell ${shellFocused ? "(focused)" : "(click / ^T)"}`}
          </Text>
          <Text color={mono ? undefined : textMuted}>PgUp/Dn</Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} marginY={1}>
          {windowLines.length === 0 ? (
            <Text color={mono ? undefined : textMuted}>
              {fit("Click or Ctrl+T to run commands", innerW)}
            </Text>
          ) : (
            windowLines.map((l, idx) => (
              <Text
                key={idx}
                color={
                  mono
                    ? undefined
                    : l.isErr
                      ? theme.text.feedback.error.base
                      : l.isCmd
                        ? accentColor
                        : textBase
                }
              >
                {fit(mono ? monoSanitize(l.text) : l.text, innerW)}
              </Text>
            ))
          )}
        </Box>
        <Box backgroundColor={mono ? undefined : shellHovered ? bgRaisedMax : bgRaisedHigh} paddingX={1}>
          <Text color={mono ? undefined : shellFocused || shellHovered ? textBase : textMuted}>
            {fit(`> ${shellInput}${shellFocused ? (mono ? "_" : "\u258f") : ""}`, innerW - 2)}
          </Text>
        </Box>
      </Box>
    );
  }

  // Default: Sidebar Info Widgets (explicit marginTop={1} matches hitTestSidebar 1:1)
  const sparkWidth = Math.min(23, Math.max(10, innerW - 2));
  const sparkline = renderBrailleSparkline(usageHistory, sparkWidth, mono);
  const sparkChars = [...sparkline];
  const ctxPct = contextSize > 0 ? Math.min(100, Math.round((contextUsed / contextSize) * 100)) : 0;

  const titleHovered = hoveredTarget?.kind === "title";
  const modeHovered = hoveredTarget?.kind === "mode";
  const effortHovered = hoveredTarget?.kind === "effort";
  const diffHovered = hoveredTarget?.kind === "diff";
  const modelHovered = hoveredTarget?.kind === "model";
  const transportHovered = hoveredTarget?.kind === "transport";
  const thinkingHovered = hoveredTarget?.kind === "thinking";
  const contextHovered = hoveredTarget?.kind === "context";
  const quotaHeaderHovered = hoveredTarget?.kind === "quota_header";
  const sparkHovered = hoveredTarget?.kind === "sparkline" ? hoveredTarget : null;
  const mcpHeaderHovered = hoveredTarget?.kind === "mcp_header";

  const cleanModel = stripModelEffortLabel(modelLabel);
  const refreshIcon = mono ? "[r]" : ICONS.reconnecting;

  const renderHeaderRow = (
    label: string,
    hovered: boolean,
    hint?: string,
  ) => {
    const raw = hovered && hint ? `${label} ${hint}` : label;
    const text = fit(raw, innerW);
    return (
      <Text
        color={mono ? undefined : hovered ? accentColor : textBase}
        backgroundColor={mono ? undefined : hovered ? bgRaisedHigh : bgRaised}
        bold
        inverse={mono && hovered}
        wrap="truncate-end"
      >
        {hovered ? text.padEnd(innerW, " ") : text}
      </Text>
    );
  };

  return (
    <Box
      width={width}
      backgroundColor={mono ? undefined : bgRaised}
      paddingX={2}
      paddingY={1}
      flexDirection="column"
    >
      {renderTabs()}

      {/* Session Title with TitleShimmer */}
      <Box flexDirection="column">
        {titleHovered ? (
          <Text
            color={mono ? undefined : accentColor}
            backgroundColor={mono ? undefined : bgRaisedHigh}
            bold
            inverse={mono}
            wrap="truncate-end"
          >
            {fit(
              innerW >= 18
                ? `${fit(mono ? monoSanitize(sessionTitle) : sessionTitle, innerW - 9).padEnd(innerW - 8, " ")}sessions`
                : mono
                  ? monoSanitize(sessionTitle)
                  : sessionTitle,
              innerW,
            ).padEnd(innerW, " ")}
          </Text>
        ) : (
          <TitleShimmer
            text={fit(mono ? monoSanitize(sessionTitle) : sessionTitle, innerW)}
            active={titleShimmerActive}
            fgColor={textBase}
            bgColor={bgRaised}
            animations={animations}
            mono={mono}
          />
        )}
        <Box flexDirection="row">
          <Text
            color={mono ? undefined : modeHovered ? accentColor : textMuted}
            backgroundColor={mono ? undefined : modeHovered ? bgRaisedHigh : bgRaised}
            bold={modeHovered}
            inverse={mono && modeHovered}
            wrap="truncate-end"
          >
            {fit(agyMode, innerW)}
          </Text>
          {effortLabel ? (
            <>
              <Text color={mono ? undefined : textMuted}>{` ${sep} `}</Text>
              <Text
                color={mono ? undefined : effortHovered ? accentColor : textMuted}
                backgroundColor={mono ? undefined : effortHovered ? bgRaisedHigh : bgRaised}
                bold={effortHovered}
                inverse={mono && effortHovered}
                wrap="truncate-end"
              >
                {effortLabel}
              </Text>
            </>
          ) : null}
          <Text color={mono ? undefined : textMuted}>{` ${sep} `}</Text>
          <Text
            color={mono ? undefined : diffHovered ? accentColor : textMuted}
            backgroundColor={mono ? undefined : diffHovered ? bgRaisedHigh : bgRaised}
            bold={diffHovered}
            inverse={mono && diffHovered}
            wrap="truncate-end"
          >
            {diffMode}
          </Text>
        </Box>
        <Text
          color={mono ? undefined : modelHovered ? accentColor : textMuted}
          backgroundColor={mono ? undefined : modelHovered ? bgRaisedHigh : bgRaised}
          bold={modelHovered}
          inverse={mono && modelHovered}
          wrap="truncate-end"
        >
          {modelHovered ? fit(cleanModel, innerW).padEnd(innerW, " ") : fit(cleanModel, innerW)}
        </Text>
        <Text
          color={mono ? undefined : transportHovered ? textBase : textMuted}
          backgroundColor={mono ? undefined : transportHovered ? bgRaisedHigh : bgRaised}
          inverse={mono && transportHovered}
          wrap="truncate-end"
        >
          {transportHovered
            ? fit(`transport: ${transportLabel}`, innerW).padEnd(innerW, " ")
            : fit(`transport: ${transportLabel}`, innerW)}
        </Text>
        <Text
          color={mono ? undefined : thinkingHovered ? accentColor : textMuted}
          backgroundColor={mono ? undefined : thinkingHovered ? bgRaisedHigh : bgRaised}
          bold={thinkingHovered}
          inverse={mono && thinkingHovered}
          wrap="truncate-end"
        >
          {thinkingHovered
            ? fit(`thinking: ${showThinking ? "visible" : "hidden"}`, innerW).padEnd(innerW, " ")
            : fit(`thinking: ${showThinking ? "visible" : "hidden"}`, innerW)}
        </Text>
        {contextSize > 0 ? (() => {
          const ctxWarnLevel = ctxPct >= 90 ? "error" : ctxPct >= 75 ? "warn" : "normal";
          const ctxSuffix = ctxWarnLevel !== "normal" ? "!" : "";
          const ctxColor =
            ctxWarnLevel === "error"
              ? (theme.text.feedback.error.base as string)
              : ctxWarnLevel === "warn"
                ? ((theme.text.feedback.warning.base ?? theme.hue.orange["400"]) as string)
                : contextHovered
                  ? textBase
                  : textMuted;
          const ctxBase = `ctx: ${formatTokens(contextUsed)}/${formatTokens(contextSize)}`;
          const ctxTail = ` (${ctxPct}%)${ctxSuffix}`;
          const ctxLabel = `${ctxBase}${ctxTail}`;
          const rowBg = mono ? undefined : contextHovered ? bgRaisedHigh : bgRaised;
          const freeCols = innerW - [...ctxBase].length - [...ctxTail].length - 1;
          if (freeCols >= 5) {
            const barW = Math.min(8, freeCols - 1);
            const bar = renderQuotaBarParts(contextUsed / contextSize, barW, mono);
            const totalLen = [...ctxBase].length + 1 + barW + [...ctxTail].length;
            const padRight = contextHovered && totalLen < innerW ? " ".repeat(innerW - totalLen) : "";
            return (
              <Box flexDirection="row" backgroundColor={rowBg}>
                <Text
                  color={mono ? undefined : ctxColor}
                  backgroundColor={rowBg}
                  bold={ctxWarnLevel !== "normal"}
                  inverse={mono && contextHovered}
                >
                  {`${ctxBase} `}
                </Text>
                <Text
                  color={mono ? undefined : ctxColor}
                  backgroundColor={rowBg}
                  bold={ctxWarnLevel !== "normal"}
                  inverse={mono && contextHovered}
                >
                  {bar.filled}
                </Text>
                <Text
                  color={mono ? undefined : textMuted}
                  backgroundColor={rowBg}
                  inverse={mono && contextHovered}
                >
                  {bar.empty}
                </Text>
                <Text
                  color={mono ? undefined : ctxColor}
                  backgroundColor={rowBg}
                  bold={ctxWarnLevel !== "normal"}
                  inverse={mono && contextHovered}
                >
                  {`${ctxTail}${padRight}`}
                </Text>
              </Box>
            );
          }
          return (
            <Text
              color={mono ? undefined : ctxColor}
              backgroundColor={rowBg}
              bold={ctxWarnLevel !== "normal"}
              inverse={mono && contextHovered}
              wrap="truncate-end"
            >
              {contextHovered ? fit(ctxLabel, innerW).padEnd(innerW, " ") : fit(ctxLabel, innerW)}
            </Text>
          );
        })() : null}
      </Box>

      {/* Usage Quota + Braille Sparkline */}
      <Box flexDirection="column" marginTop={1}>
        {sparkHovered ? (
          <Text color={mono ? undefined : textBase} bold wrap="truncate-end">
            {fit(`Quota ${sep} ${Math.round(sparkHovered.value * 100)}%`, innerW)}
          </Text>
        ) : (
          renderHeaderRow("Quota", quotaHeaderHovered, refreshIcon)
        )}
        {usageGroups.length === 0 ? (
          <Text color={mono ? undefined : textMuted}>Loading agy usage...</Text>
        ) : (() => {
          const visibleGroups = usageGroups.slice(0, 2);
          const labelColW = Math.min(
            8,
            Math.max(
              4,
              ...visibleGroups.flatMap((grp) =>
                grp.buckets.map((bk) => [...(bk.window || bk.name)].length),
              ),
            ),
          );
          return visibleGroups.map((g, gIdx) => (
            <Box key={g.name} flexDirection="column">
              <Text color={mono ? undefined : textMuted} wrap="truncate-end">
                {fit(g.name, innerW)}
              </Text>
              {g.buckets.map((b, bIdx) => {
                const pct = Math.round(b.remainingFraction * 100);
                const barColor =
                  pct <= 20
                    ? theme.text.feedback.error.base
                    : pct <= 45
                      ? theme.text.feedback.warning.base
                      : theme.text.feedback.success.base;
                const hovered =
                  hoveredTarget?.kind === "quota_bucket" &&
                  hoveredTarget.groupIndex === gIdx &&
                  hoveredTarget.bucketIndex === bIdx;
                const rowBg = mono ? undefined : hovered ? bgRaisedHigh : bgRaised;
                const rawLabel = b.window || b.name;
                const pctStr = `${String(pct).padStart(3, " ")}%`;
                const barW = Math.min(16, innerW - (2 + labelColW + 1 + 1 + 4));
                if (barW >= 4) {
                  const labelPart = `  ${fit(rawLabel, labelColW).padEnd(labelColW, " ")} `;
                  const bar = renderQuotaBarParts(b.remainingFraction, barW, mono);
                  const pctPart = ` ${pctStr}`;
                  const totalLen = [...labelPart].length + barW + [...pctPart].length;
                  const padRight = hovered && totalLen < innerW ? " ".repeat(innerW - totalLen) : "";
                  return (
                    <Box key={b.id || b.window} flexDirection="row" backgroundColor={rowBg}>
                      <Text
                        color={mono ? undefined : hovered ? textBase : textMuted}
                        backgroundColor={rowBg}
                        bold={hovered}
                        inverse={mono && hovered}
                      >
                        {labelPart}
                      </Text>
                      <Text
                        color={mono ? undefined : barColor}
                        backgroundColor={rowBg}
                        bold={hovered}
                        inverse={mono && hovered}
                      >
                        {bar.filled}
                      </Text>
                      <Text
                        color={mono ? undefined : textMuted}
                        backgroundColor={rowBg}
                        inverse={mono && hovered}
                      >
                        {bar.empty}
                      </Text>
                      <Text
                        color={mono ? undefined : barColor}
                        backgroundColor={rowBg}
                        bold={hovered}
                        inverse={mono && hovered}
                      >
                        {`${pctPart}${padRight}`}
                      </Text>
                    </Box>
                  );
                }
                const lineText = fit(`  ${rawLabel}: ${pct}%`, innerW);
                return (
                  <Text
                    key={b.id || b.window}
                    color={mono ? undefined : barColor}
                    backgroundColor={rowBg}
                    bold={hovered}
                    inverse={mono && hovered}
                    wrap="truncate-end"
                  >
                    {hovered ? lineText.padEnd(innerW, " ") : lineText}
                  </Text>
                );
              })}
            </Box>
          ));
        })()}
        {sparkHovered && sparkHovered.col < sparkChars.length ? (
          <Box flexDirection="row">
            {sparkHovered.col > 0 ? (
              <Text color={mono ? undefined : accentColor}>
                {sparkChars.slice(0, sparkHovered.col).join("")}
              </Text>
            ) : null}
            <Text
              color={mono ? undefined : textBase}
              backgroundColor={mono ? undefined : bgRaisedMax}
              bold
              inverse={mono}
            >
              {sparkChars[sparkHovered.col]}
            </Text>
            {sparkHovered.col + 1 < sparkChars.length ? (
              <Text color={mono ? undefined : accentColor}>
                {sparkChars.slice(sparkHovered.col + 1).join("")}
              </Text>
            ) : null}
          </Box>
        ) : (
          <Text color={mono ? undefined : accentColor}>{sparkline}</Text>
        )}
      </Box>

      {/* MCP Servers */}
      <Box flexDirection="column" marginTop={1}>
        {renderHeaderRow(`MCP (${mcpServers.length})`, mcpHeaderHovered, mono ? "[>]" : "\u203a")}
        {mcpServers.length === 0 ? (
          <Text color={mono ? undefined : textMuted}>No MCP servers</Text>
        ) : (
          mcpServers.slice(0, 5).map((m, idx) => {
            const ok = m.status === "enabled";
            const dot = mono ? (ok ? "*" : "o") : "\u2022";
            const statusLabel = ok ? "Connected" : "Disabled";
            const hovered = hoveredTarget?.kind === "mcp_item" && hoveredTarget.index === idx;
            const rowBg = mono ? undefined : hovered ? bgRaisedHigh : bgRaised;
            const showStatus = innerW >= 20;
            const nameMax = showStatus ? Math.max(6, innerW - statusLabel.length - 4) : Math.max(6, innerW - 2);
            const fittedName = fit(mono ? monoSanitize(m.name) : m.name, nameMax);
            return (
              <Box
                key={m.name}
                flexDirection="row"
                justifyContent="space-between"
                backgroundColor={rowBg}
              >
                <Text
                  color={mono ? undefined : hovered ? accentColor : ok ? textBase : textMuted}
                  backgroundColor={rowBg}
                  bold={ok || hovered}
                  inverse={mono && hovered}
                  wrap="truncate-end"
                >
                  <Text color={mono ? undefined : ok ? theme.text.feedback.success.base : textMuted}>
                    {dot}
                  </Text>
                  {` ${fittedName}`}
                </Text>
                {showStatus ? (
                  <Text
                    color={mono ? undefined : hovered ? accentColor : textMuted}
                    backgroundColor={rowBg}
                    bold={hovered}
                    inverse={mono && hovered}
                  >
                    {statusLabel}
                  </Text>
                ) : null}
              </Box>
            );
          })
        )}
      </Box>

      {/* Modified Files */}
      {modifiedFiles.length > 0 ? (
        <Box flexDirection="column" marginTop={1}>
          <Text color={mono ? undefined : textBase} bold>
            {hoveredTarget?.kind === "modified_item"
              ? fit(`Modified (${modifiedFiles.length}) ${sep} R-click diff`, innerW)
              : `Modified (${modifiedFiles.length})`}
          </Text>
          {modifiedFiles.slice(0, 5).map((f, idx) => {
            const hovered = hoveredTarget?.kind === "modified_item" && hoveredTarget.index === idx;
            const rowBg = mono ? undefined : hovered ? bgRaisedHigh : bgRaised;
            return (
              <Box
                key={f.path}
                flexDirection="row"
                justifyContent="space-between"
                backgroundColor={rowBg}
              >
                <Text
                  color={mono ? undefined : hovered ? textBase : textMuted}
                  bold={hovered}
                  inverse={mono && hovered}
                  wrap="truncate-end"
                >
                  {fit(mono ? monoSanitize(f.path) : f.path, Math.max(8, innerW - 10))}
                </Text>
                <Text color={mono ? undefined : theme.diff.text.added}>{`+${f.additions}`}</Text>
                <Text color={mono ? undefined : theme.diff.text.removed}>{` -${f.deletions}`}</Text>
              </Box>
            );
          })}
        </Box>
      ) : null}

      {sidebarContentSlot}
      {sidebarFooterSlot}
    </Box>
  );
}
