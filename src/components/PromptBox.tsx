import React from "react";
import { Box, Text } from "ink";
import {
  computePromptFooterLayout,
  computePromptLines,
  type FooterSpan,
  type PromptFooterLayout,
  type PromptFooterTarget,
  type PromptFooterTargetKind,
} from "../core/composer.ts";
import { getPromptHorizontalPadding, LAYOUT } from "../core/layout.ts";
import { INK_PROMPT_BORDER_STYLE } from "../core/primitives.ts";
import { Spinner } from "./Spinner.tsx";

export {
  computePromptFooterLayout,
  type FooterSpan,
  type PromptFooterLayout,
  type PromptFooterTarget,
  type PromptFooterTargetKind,
};

export interface PromptBoxProps {
  value: string;
  cursorPos?: number;
  placeholder?: string;
  terminalWidth: number;
  containerWidth?: number;
  accentColor: string;
  bgBase: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  modeLabel: string;
  modelLabel: string;
  effortLabel: string;
  spinnerPreset?: string;
  isBusy?: boolean;
  animations?: boolean;
  mono?: boolean;
  showCursor?: boolean;
  maxLines?: number;
  statusBadge?: string;
  statusBadgeColor?: string;
  hoveredFooterTarget?: PromptFooterTarget | null;
  hoveredInput?: boolean;
  hoverSurfaceColor?: string;
  footerStatusSlot?: React.ReactNode;
  footerFileSlot?: React.ReactNode;
  footerExtraSlot?: React.ReactNode;
}

export function PromptBox({
  value,
  cursorPos,
  placeholder = "Ask AGY anything... (try /model, /theme, /effort, or @file)",
  terminalWidth,
  containerWidth,
  accentColor,
  bgBase,
  surfaceColor,
  textColor,
  mutedColor,
  modeLabel,
  modelLabel,
  effortLabel,
  spinnerPreset = "block-soft-slide",
  isBusy = false,
  animations = true,
  mono = false,
  showCursor = true,
  maxLines = 6,
  statusBadge,
  statusBadgeColor,
  hoveredFooterTarget = null,
  hoveredInput = false,
  hoverSurfaceColor,
  footerStatusSlot,
  footerFileSlot,
  footerExtraSlot,
}: PromptBoxProps) {
  const effectiveWidth =
    containerWidth !== undefined
      ? Math.max(4, containerWidth)
      : Math.max(
          8,
          Math.min(
            LAYOUT.HOME_PROMPT_MAX_WIDTH,
            terminalWidth - (terminalWidth < 44 ? 2 : 6),
          ),
        );
  const padX = effectiveWidth < 6 ? 0 : getPromptHorizontalPadding(terminalWidth);
  const innerWidth = Math.max(1, effectiveWidth - 1 - padX * 2);

  const cursorGlyph = showCursor ? (mono ? "_" : "\u258f") : "";
  const lines = computePromptLines({
    value,
    cursorPos,
    innerWidth,
    maxVisibleLines: maxLines,
    cursorGlyph,
    mono,
    placeholder,
  });

  const borderStyle = mono
    ? {
        topLeft: "",
        topRight: "",
        bottomLeft: "",
        bottomRight: "",
        top: "",
        bottom: "",
        left: "|",
        right: "",
      }
    : INK_PROMPT_BORDER_STYLE;

  const capLeft = mono ? "+" : "\u2579"; // ╹
  const capFill = mono ? "-" : "\u2580"; // ▀
  const capWidth = Math.max(1, effectiveWidth - 1);

  const footer = computePromptFooterLayout({
    effectiveWidth,
    modeLabel,
    modelLabel,
    effortLabel,
    statusBadge,
    isBusy,
    animations,
    mono,
  });

  const modeHovered = hoveredFooterTarget?.kind === "mode";
  const modelHovered = hoveredFooterTarget?.kind === "model";
  const effortHovered = hoveredFooterTarget?.kind === "effort";
  const badgeHovered = hoveredFooterTarget?.kind === "badge";
  const tabModeHovered = hoveredFooterTarget?.kind === "tab_mode";
  const commandsHovered = hoveredFooterTarget?.kind === "commands";
  const activeSurface = hoveredInput && hoverSurfaceColor ? hoverSurfaceColor : surfaceColor;

  const renderMeta = () => {
    if (!footer.fittedMeta) return null;
    // Preserve single-Text ANSI emission when neither model nor effort is hovered
    if (!modelHovered && !effortHovered) {
      return <Text color={mono ? undefined : mutedColor}>{footer.fittedMeta}</Text>;
    }
    if (!footer.metaModelText && !footer.metaEffortText) {
      return <Text color={mono ? undefined : mutedColor}>{footer.fittedMeta}</Text>;
    }
    const sepStr = ` ${footer.sep} `;
    return (
      <>
        {footer.metaModelText ? (
          <>
            {footer.metaHasSepBeforeModel ? (
              <Text color={mono ? undefined : mutedColor}>{sepStr}</Text>
            ) : null}
            <Text
              color={mono ? undefined : modelHovered ? accentColor : mutedColor}
              bold={modelHovered}
              inverse={mono && modelHovered}
            >
              {footer.metaModelText}
            </Text>
          </>
        ) : null}
        {footer.metaEffortText ? (
          <>
            {footer.metaHasSepBeforeEffort ? (
              <Text color={mono ? undefined : mutedColor}>{sepStr}</Text>
            ) : null}
            <Text
              color={mono ? undefined : effortHovered ? accentColor : mutedColor}
              bold={effortHovered}
              inverse={mono && effortHovered}
            >
              {footer.metaEffortText}
            </Text>
          </>
        ) : null}
      </>
    );
  };

  const renderRightHint = () => {
    if (!footer.showRightHint) return null;
    if (!tabModeHovered && !commandsHovered) {
      return <Text color={mono ? undefined : mutedColor}>{footer.rightHint}</Text>;
    }
    const targetLabel = tabModeHovered ? "tab mode" : "ctrl+p commands";
    const idx = footer.rightHint.indexOf(targetLabel);
    if (idx < 0) {
      return <Text color={mono ? undefined : mutedColor}>{footer.rightHint}</Text>;
    }
    const prefix = footer.rightHint.slice(0, idx);
    const suffix = footer.rightHint.slice(idx + targetLabel.length);
    return (
      <>
        {prefix ? <Text color={mono ? undefined : mutedColor}>{prefix}</Text> : null}
        <Text
          color={mono ? undefined : accentColor}
          bold
          inverse={mono}
        >
          {targetLabel}
        </Text>
        {suffix ? <Text color={mono ? undefined : mutedColor}>{suffix}</Text> : null}
      </>
    );
  };

  return (
    <Box width={effectiveWidth} flexDirection="column" flexShrink={0}>
      {/* Main prompt box: border kiri-saja (┃) warna aksen mode AGY */}
      <Box
        width={effectiveWidth}
        borderStyle={borderStyle}
        borderLeft
        borderRight={false}
        borderTop={false}
        borderBottom={false}
        borderLeftColor={mono ? undefined : accentColor}
        borderLeftBackgroundColor={mono ? undefined : activeSurface}
        backgroundColor={mono ? undefined : activeSurface}
        paddingX={padX}
        paddingTop={1}
        flexDirection="column"
      >
        {lines.rows.map((row, idx) => (
          <Text
            key={idx}
            color={
              mono
                ? undefined
                : lines.isPlaceholder && !hoveredInput
                  ? mutedColor
                  : textColor
            }
            bold={mono && hoveredInput && lines.isPlaceholder}
            backgroundColor={mono ? undefined : activeSurface}
            wrap="truncate-end"
          >
            {row}
          </Text>
        ))}
      </Box>

      {/* Half-block optical bottom padding (0.5 baris): ╹ (accent) + ▀ (fg: surface, bg: canvas) */}
      <Box width={effectiveWidth} flexDirection="row">
        <Text color={mono ? undefined : accentColor} backgroundColor={mono ? undefined : bgBase}>
          {capLeft}
        </Text>
        <Text color={mono ? undefined : activeSurface} backgroundColor={mono ? undefined : bgBase}>
          {capFill.repeat(capWidth)}
        </Text>
      </Box>

      {/* Prompt footer line + slots */}
      <Box width={effectiveWidth} height={1} overflow="hidden" flexShrink={0} flexDirection="row" paddingLeft={1}>
        <Spinner
          preset={spinnerPreset}
          color={accentColor}
          bgColor={bgBase}
          active={isBusy}
          animations={animations}
          mono={mono}
        />
        <Text
          color={mono ? undefined : modeHovered ? accentColor : textColor}
          bold={!mono || modeHovered}
          inverse={mono && modeHovered}
        >
          {` ${footer.fittedMode}`}
        </Text>
        {renderMeta()}
        {footer.fittedBadge ? (
          badgeHovered && footer.fittedBadge.startsWith(" ") ? (
            <>
              <Text>{" "}</Text>
              <Text
                color={mono ? undefined : statusBadgeColor ?? mutedColor}
                bold
                inverse={mono}
              >
                {footer.fittedBadge.slice(1)}
              </Text>
            </>
          ) : (
            <Text
              color={mono ? undefined : statusBadgeColor ?? mutedColor}
              bold={badgeHovered}
              inverse={mono && badgeHovered}
            >
              {footer.fittedBadge}
            </Text>
          )
        ) : null}
        {footerStatusSlot}
        {footerFileSlot}
        {footer.showRightHint ? (
          <>
            <Text>{" ".repeat(footer.footerGap)}</Text>
            {renderRightHint()}
          </>
        ) : null}
      </Box>
      {footerExtraSlot}
    </Box>
  );
}
