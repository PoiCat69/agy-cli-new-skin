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
import { computeAgentViewWindow, type SidebarHoverTarget } from "../core/mouse.ts";
import { displayWidth, fitDisplayWidth, padRightDisplayWidth } from "../core/text-width.ts";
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
  isFullscreen?: boolean;
  sidebarContentSlot?: React.ReactNode;
  sidebarFooterSlot?: React.ReactNode;
}

function fit(s: string, max: number): string {
  return fitDisplayWidth(s, max, "~");
}

function padRightCols(text: string, targetCols: number): string {
  return padRightDisplayWidth(text, targetCols);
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
  isFullscreen = false,
  sidebarContentSlot,
  sidebarFooterSlot,
}: SidebarProps) {
  const padX = width >= 16 ? 2 : 1;
  const innerW = Math.max(1, width - padX * 2);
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
  const isCloseHovered = hoveredTarget?.kind === "close";

  const renderTabs = () => (
    <Box
      flexDirection="row"
      justifyContent="space-between"
      marginBottom={1}
      height={1}
      flexShrink={0}
      overflow="hidden"
    >
      <Box flexDirection="row" gap={compactTabs ? 0 : 1} overflow="hidden">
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
              wrap="truncate-end"
            >
              {compactTabs ? `${t.label} ` : ` ${t.label} `}
            </Text>
          );
        })}
      </Box>
      {isFullscreen && innerW >= 24 ? (
        <Box flexDirection="row" gap={1} flexShrink={0}>
          <Text
            color={mono ? undefined : isCycleHovered ? accentColor : textMuted}
            backgroundColor={mono ? undefined : isCycleHovered ? bgRaisedHigh : bgRaised}
            bold={isCycleHovered}
            inverse={mono && isCycleHovered}
          >
            ^]
          </Text>
          <Text
            color={mono ? undefined : isCloseHovered ? accentColor : textMuted}
            backgroundColor={mono ? undefined : isCloseHovered ? bgRaisedHigh : bgRaised}
            bold={isCloseHovered}
            inverse={mono && isCloseHovered}
          >
            esc
          </Text>
        </Box>
      ) : isFullscreen && innerW >= 18 ? (
        <Text
          color={mono ? undefined : isCloseHovered ? accentColor : textMuted}
          backgroundColor={mono ? undefined : isCloseHovered ? bgRaisedHigh : bgRaised}
          bold={isCloseHovered}
          inverse={mono && isCloseHovered}
        >
          esc
        </Text>
      ) : innerW >= 18 ? (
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
    const { start, visibleCount } = computeAgentViewWindow(
      selectedConversationIdx,
      conversations.length,
      height,
    );
    const slice = conversations.slice(start, start + visibleCount);
    const rangeHint =
      conversations.length > visibleCount
        ? ` (${start + 1}-${Math.min(conversations.length, start + slice.length)}/${conversations.length})`
        : ` (${conversations.length})`;
    return (
      <Box
        width={width}
        height={height}
        overflow="hidden"
        backgroundColor={mono ? undefined : bgRaised}
        paddingX={padX}
        paddingY={1}
        flexDirection="column"
      >
        {renderTabs()}
        <Text color={mono ? undefined : textBase} bold wrap="truncate-end">
          {fit(`${mono ? "*" : ICONS.onboarding} Agent View${rangeHint}`, innerW)}
        </Text>
        <Text color={mono ? undefined : textMuted} wrap="truncate-end">
          {fit("Click or enter to load", innerW)}
        </Text>
        <Box flexDirection="column" flexShrink={0} marginTop={1} gap={0}>
          {slice.length === 0 ? (
            <Text color={mono ? undefined : textMuted} wrap="truncate-end">
              {fit("No saved conversations", innerW)}
            </Text>
          ) : (
            slice.map((conv, vIdx) => {
              const realIdx = start + vIdx;
              const active = realIdx === selectedConversationIdx;
              const hovered = hoveredTarget?.kind === "conversation" && hoveredTarget.index === realIdx;
              const badge = conv.status === "waiting" ? (mono ? "[!]" : "\u25cf") : (mono ? "o" : "\u25cb");
              const titleText = mono ? monoSanitize(conv.title) : conv.title;
              const metaText = mono
                ? monoSanitize(`  ${conv.modified} ${sep} ${conv.size}`)
                : `  ${conv.modified} ${sep} ${conv.size}`;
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
                    {hovered ? padRightCols(fit(`${badge} ${titleText}`, innerW), innerW) : fit(`${badge} ${titleText}`, innerW)}
                  </Text>
                  <Text
                    color={mono ? undefined : hovered ? textBase : textMuted}
                    backgroundColor={rowBg}
                    wrap="truncate-end"
                  >
                    {hovered ? padRightCols(fit(metaText, innerW), innerW) : fit(metaText, innerW)}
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
    const shellMarginY = height <= 9 ? 0 : 1;
    const maxVisible = Math.max(1, height - (shellMarginY === 0 ? 6 : 8));
    const endIdx = Math.max(0, allLines.length - shellScrollOffset);
    const startIdx = Math.max(0, endIdx - maxVisible);
    const windowLines = allLines.slice(startIdx, endIdx);
    const shellHovered = hoveredTarget?.kind === "shell_area";
    const shellInputPadX = innerW >= 6 ? 1 : 0;

    return (
      <Box
        width={width}
        height={height}
        overflow="hidden"
        backgroundColor={mono ? undefined : bgRaised}
        paddingX={padX}
        paddingY={1}
        flexDirection="column"
      >
        {renderTabs()}
        <Box flexDirection="row" justifyContent="space-between" height={1} flexShrink={0} overflow="hidden">
          <Text color={mono ? undefined : shellFocused || shellHovered ? accentColor : textBase} bold wrap="truncate-end">
            {fit(`Shell ${shellFocused ? "(focused)" : "(click / ^T)"}`, innerW >= 18 ? innerW - 8 : innerW)}
          </Text>
          {innerW >= 18 ? <Text color={mono ? undefined : textMuted}>PgUp/Dn</Text> : null}
        </Box>
        <Box flexDirection="column" flexGrow={1} minHeight={0} overflow="hidden" marginY={shellMarginY}>
          {windowLines.length === 0 ? (
            <Text color={mono ? undefined : textMuted} wrap="truncate-end">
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
                wrap="truncate-end"
              >
                {fit(mono ? monoSanitize(l.text) : l.text, innerW)}
              </Text>
            ))
          )}
        </Box>
        <Box
          flexShrink={0}
          height={1}
          overflow="hidden"
          backgroundColor={mono ? undefined : shellHovered ? bgRaisedMax : bgRaisedHigh}
          paddingX={shellInputPadX}
        >
          <Text color={mono ? undefined : shellFocused || shellHovered ? textBase : textMuted} wrap="truncate-end">
            {fit(
              `> ${mono ? monoSanitize(shellInput) : shellInput}${shellFocused ? (mono ? "_" : "\u258f") : ""}`,
              Math.max(1, innerW - shellInputPadX * 2),
            )}
          </Text>
        </Box>
      </Box>
    );
  }

  // Default: Sidebar Info Widgets (explicit marginTop={1} matches hitTestSidebar 1:1)
  const sparkWidth = Math.max(1, Math.min(23, innerW >= 12 ? innerW - 2 : innerW));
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

  const cleanModelRaw = stripModelEffortLabel(modelLabel);
  const cleanModel = mono ? monoSanitize(cleanModelRaw) : cleanModelRaw;
  const safeAgyMode = mono ? monoSanitize(agyMode) : agyMode;
  const safeEffort = mono ? monoSanitize(effortLabel) : effortLabel;
  const safeDiffMode = mono ? monoSanitize(diffMode) : diffMode;
  const safeTransport = mono ? monoSanitize(transportLabel) : transportLabel;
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
        {hovered ? padRightCols(text, innerW) : text}
      </Text>
    );
  };

  return (
    <Box
      width={width}
      height={height}
      overflow="hidden"
      backgroundColor={mono ? undefined : bgRaised}
      paddingX={padX}
      paddingY={1}
      flexDirection="column"
    >
      {renderTabs()}

      {/* Session Title with TitleShimmer */}
      <Box flexDirection="column" flexShrink={0}>
        {titleHovered ? (
          <Text
            color={mono ? undefined : accentColor}
            backgroundColor={mono ? undefined : bgRaisedHigh}
            bold
            inverse={mono}
            wrap="truncate-end"
          >
            {padRightCols(
              fit(
                innerW >= 18
                  ? `${padRightCols(fit(mono ? monoSanitize(sessionTitle) : sessionTitle, innerW - 9), innerW - 8)}sessions`
                  : mono
                    ? monoSanitize(sessionTitle)
                    : sessionTitle,
                innerW,
              ),
              innerW,
            )}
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
        {(() => {
          const modeSummary = `${safeAgyMode}${safeEffort ? ` ${sep} ${safeEffort}` : ""} ${sep} ${safeDiffMode}`;
          if (!modeHovered && !effortHovered && !diffHovered && displayWidth(modeSummary) > innerW) {
            return (
              <Text color={mono ? undefined : textMuted} wrap="truncate-end">
                {fit(modeSummary, innerW)}
              </Text>
            );
          }
          return (
            <Box flexDirection="row" height={1} flexShrink={0} overflow="hidden">
              <Text
                color={mono ? undefined : modeHovered ? accentColor : textMuted}
                backgroundColor={mono ? undefined : modeHovered ? bgRaisedHigh : bgRaised}
                bold={modeHovered}
                inverse={mono && modeHovered}
                wrap="truncate-end"
              >
                {fit(safeAgyMode, innerW)}
              </Text>
              {safeEffort ? (
                <>
                  <Text color={mono ? undefined : textMuted}>{` ${sep} `}</Text>
                  <Text
                    color={mono ? undefined : effortHovered ? accentColor : textMuted}
                    backgroundColor={mono ? undefined : effortHovered ? bgRaisedHigh : bgRaised}
                    bold={effortHovered}
                    inverse={mono && effortHovered}
                    wrap="truncate-end"
                  >
                    {safeEffort}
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
                {safeDiffMode}
              </Text>
            </Box>
          );
        })()}
        <Text
          color={mono ? undefined : modelHovered ? accentColor : textMuted}
          backgroundColor={mono ? undefined : modelHovered ? bgRaisedHigh : bgRaised}
          bold={modelHovered}
          inverse={mono && modelHovered}
          wrap="truncate-end"
        >
          {modelHovered ? padRightCols(fit(cleanModel, innerW), innerW) : fit(cleanModel, innerW)}
        </Text>
        <Text
          color={mono ? undefined : transportHovered ? textBase : textMuted}
          backgroundColor={mono ? undefined : transportHovered ? bgRaisedHigh : bgRaised}
          inverse={mono && transportHovered}
          wrap="truncate-end"
        >
          {transportHovered
            ? padRightCols(fit(`transport: ${safeTransport}`, innerW), innerW)
            : fit(`transport: ${safeTransport}`, innerW)}
        </Text>
        <Text
          color={mono ? undefined : thinkingHovered ? accentColor : textMuted}
          backgroundColor={mono ? undefined : thinkingHovered ? bgRaisedHigh : bgRaised}
          bold={thinkingHovered}
          inverse={mono && thinkingHovered}
          wrap="truncate-end"
        >
          {thinkingHovered
            ? padRightCols(fit(`thinking: ${showThinking ? "visible" : "hidden"}`, innerW), innerW)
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
          const freeCols = innerW - displayWidth(ctxBase) - displayWidth(ctxTail) - 1;
          if (freeCols >= 5) {
            const barW = Math.min(8, freeCols - 1);
            const bar = renderQuotaBarParts(contextUsed / contextSize, barW, mono);
            const totalLen = displayWidth(ctxBase) + 1 + barW + displayWidth(ctxTail);
            const padRight = contextHovered && totalLen < innerW ? " ".repeat(innerW - totalLen) : "";
            return (
              <Box flexDirection="row" height={1} flexShrink={0} overflow="hidden" backgroundColor={rowBg}>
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
              {contextHovered ? padRightCols(fit(ctxLabel, innerW), innerW) : fit(ctxLabel, innerW)}
            </Text>
          );
        })() : null}
      </Box>

      {/* Usage Quota + Braille Sparkline */}
      <Box flexDirection="column" marginTop={1} flexShrink={0}>
        {sparkHovered ? (
          <Text color={mono ? undefined : textBase} bold wrap="truncate-end">
            {fit(`Quota ${sep} ${Math.round(sparkHovered.value * 100)}%`, innerW)}
          </Text>
        ) : (
          renderHeaderRow("Quota", quotaHeaderHovered, refreshIcon)
        )}
        {usageGroups.length === 0 ? (
          <Text color={mono ? undefined : textMuted} wrap="truncate-end">
            {fit("Loading agy usage...", innerW)}
          </Text>
        ) : (() => {
          const visibleGroups = usageGroups.slice(0, 2);
          const labelColW = Math.min(
            8,
            Math.max(
              4,
              ...visibleGroups.flatMap((grp) =>
                grp.buckets.map((bk) => {
                  const lbl = bk.window || bk.name;
                  return displayWidth(mono ? monoSanitize(lbl) : lbl);
                }),
              ),
            ),
          );
          return visibleGroups.map((g, gIdx) => (
            <Box key={`${g.name}-${gIdx}`} flexDirection="column" flexShrink={0}>
              <Text color={mono ? undefined : textMuted} wrap="truncate-end">
                {fit(mono ? monoSanitize(g.name) : g.name, innerW)}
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
                const rawLabelBase = b.window || b.name;
                const rawLabel = mono ? monoSanitize(rawLabelBase) : rawLabelBase;
                const pctStr = `${String(pct).padStart(3, " ")}%`;
                const barW = Math.min(16, innerW - (2 + labelColW + 1 + 1 + 4));
                if (barW >= 4) {
                  const labelPart = `  ${padRightCols(fit(rawLabel, labelColW), labelColW)} `;
                  const bar = renderQuotaBarParts(b.remainingFraction, barW, mono);
                  const pctPart = ` ${pctStr}`;
                  const totalLen = displayWidth(labelPart) + barW + displayWidth(pctPart);
                  const padRight = hovered && totalLen < innerW ? " ".repeat(innerW - totalLen) : "";
                  return (
                    <Box
                      key={`${b.id || b.window}-${bIdx}`}
                      flexDirection="row"
                      height={1}
                      flexShrink={0}
                      overflow="hidden"
                      backgroundColor={rowBg}
                    >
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
                    key={`${b.id || b.window}-${bIdx}`}
                    color={mono ? undefined : barColor}
                    backgroundColor={rowBg}
                    bold={hovered}
                    inverse={mono && hovered}
                    wrap="truncate-end"
                  >
                    {hovered ? padRightCols(lineText, innerW) : lineText}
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
      <Box flexDirection="column" marginTop={1} flexShrink={0}>
        {renderHeaderRow(`MCP (${mcpServers.length})`, mcpHeaderHovered, mono ? "[>]" : "\u203a")}
        {mcpServers.length === 0 ? (
          <Text color={mono ? undefined : textMuted} wrap="truncate-end">
            {fit("No MCP servers", innerW)}
          </Text>
        ) : (
          mcpServers.slice(0, 5).map((m, idx) => {
            const ok = m.status === "enabled";
            const dot = mono ? (ok ? "*" : "o") : "\u2022";
            const statusLabel = ok ? "Connected" : "Disabled";
            const hovered = hoveredTarget?.kind === "mcp_item" && hoveredTarget.index === idx;
            const rowBg = mono ? undefined : hovered ? bgRaisedHigh : bgRaised;
            const showStatus = innerW >= 20;
            const nameMax = showStatus ? Math.max(1, innerW - statusLabel.length - 4) : Math.max(1, innerW - 2);
            const fittedName = fit(mono ? monoSanitize(m.name) : m.name, nameMax);
            return (
              <Box
                key={`${m.name}-${idx}`}
                flexDirection="row"
                justifyContent="space-between"
                height={1}
                flexShrink={0}
                overflow="hidden"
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
                  {innerW >= 3 ? ` ${fittedName}` : ""}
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
        <Box flexDirection="column" marginTop={1} flexShrink={0}>
          <Text color={mono ? undefined : textBase} bold wrap="truncate-end">
            {hoveredTarget?.kind === "modified_item"
              ? fit(`Modified (${modifiedFiles.length}) ${sep} R-click diff`, innerW)
              : fit(`Modified (${modifiedFiles.length})`, innerW)}
          </Text>
          {modifiedFiles.slice(0, 5).map((f, idx) => {
            const hovered = hoveredTarget?.kind === "modified_item" && hoveredTarget.index === idx;
            const rowBg = mono ? undefined : hovered ? bgRaisedHigh : bgRaised;
            const addText = `+${f.additions}`;
            const delText = ` -${f.deletions}`;
            const statsLen = addText.length + delText.length;
            const showStats = innerW >= statsLen + 4;
            const pathBudget = showStats ? Math.max(1, innerW - statsLen - 1) : innerW;
            return (
              <Box
                key={`${f.path}-${idx}`}
                flexDirection="row"
                justifyContent="space-between"
                height={1}
                flexShrink={0}
                overflow="hidden"
                backgroundColor={rowBg}
              >
                <Text
                  color={mono ? undefined : hovered ? textBase : textMuted}
                  bold={hovered}
                  inverse={mono && hovered}
                  wrap="truncate-end"
                >
                  {fit(mono ? monoSanitize(f.path) : f.path, pathBudget)}
                </Text>
                {showStats ? (
                  <Box flexDirection="row" flexShrink={0}>
                    <Text color={mono ? undefined : theme.diff.text.added}>{addText}</Text>
                    <Text color={mono ? undefined : theme.diff.text.removed}>{delText}</Text>
                  </Box>
                ) : null}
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
