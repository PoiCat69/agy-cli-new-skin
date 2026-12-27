import React from "react";
import { Box, Text } from "ink";
import { stripModelEffortLabel } from "../core/agy-bridge.ts";
import { monoSanitize } from "../core/frontend-modes.ts";
import { getPromptHorizontalPadding, LAYOUT } from "../core/layout.ts";
import { INK_PROMPT_BORDER_STYLE } from "../core/primitives.ts";
import { Spinner } from "./Spinner.tsx";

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
  statusBadge?: string;
  statusBadgeColor?: string;
  footerStatusSlot?: React.ReactNode;
  footerFileSlot?: React.ReactNode;
  footerExtraSlot?: React.ReactNode;
}

function fitText(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  const chars = [...text];
  if (chars.length <= maxWidth) return text;
  if (maxWidth <= 3) return chars.slice(0, maxWidth).join("");
  return `${chars.slice(0, maxWidth - 3).join("")}...`;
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
  statusBadge,
  statusBadgeColor,
  footerStatusSlot,
  footerFileSlot,
  footerExtraSlot,
}: PromptBoxProps) {
  const effectiveWidth = Math.max(
    18,
    Math.min(LAYOUT.HOME_PROMPT_MAX_WIDTH, containerWidth ?? terminalWidth - (terminalWidth < 44 ? 2 : 6)),
  );
  const padX = getPromptHorizontalPadding(terminalWidth);
  const innerWidth = Math.max(8, effectiveWidth - 1 - padX * 2);
  const sep = mono ? "-" : "\u00b7";

  const cursorGlyph = showCursor ? (mono ? "_" : "\u258f") : "";
  const rawChars = [...value];
  const rawCursor = Math.max(0, Math.min(rawChars.length, cursorPos ?? rawChars.length));
  const beforeCursorRaw = rawChars.slice(0, rawCursor).join("");
  const afterCursorRaw = rawChars.slice(rawCursor).join("");
  const beforeChars = [...(mono ? monoSanitize(beforeCursorRaw) : beforeCursorRaw)];
  const afterChars = [...(mono ? monoSanitize(afterCursorRaw) : afterCursorRaw)];
  const safePlaceholder = mono ? monoSanitize(placeholder) : placeholder;
  const clampedCursor = beforeChars.length;
  const displayChars =
    rawChars.length > 0
      ? [...beforeChars, ...(cursorGlyph ? [cursorGlyph] : []), ...afterChars]
      : [...safePlaceholder];
  let visibleInput: string;
  if (rawChars.length > 0 && displayChars.length > innerWidth) {
    // Pastikan kursor selalu berada di dalam jendela tampilan innerWidth
    const windowStart = Math.max(0, Math.min(clampedCursor - Math.floor(innerWidth / 2), displayChars.length - innerWidth));
    visibleInput = displayChars.slice(windowStart, windowStart + innerWidth).join("");
  } else {
    visibleInput = fitText(displayChars.join(""), innerWidth);
  }
  const paddedInput = visibleInput.padEnd(innerWidth, " ");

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

  const capLeft = mono ? "+" : "\u2579";  // ╹
  const capFill = mono ? "-" : "\u2580";  // ▀
  const capWidth = Math.max(1, effectiveWidth - 1);

  const safeModeLabel = mono ? monoSanitize(modeLabel) : modeLabel;
  const trimmedEffort = effortLabel.trim();
  const cleanModelLabel = trimmedEffort ? stripModelEffortLabel(modelLabel) : modelLabel;
  const safeModelLabel = mono ? monoSanitize(cleanModelLabel) : cleanModelLabel;
  const safeEffortLabel = mono ? monoSanitize(trimmedEffort) : trimmedEffort;
  const safeStatusBadge = statusBadge ? (mono ? monoSanitize(statusBadge) : statusBadge) : undefined;

  const effortPart = safeEffortLabel ? ` ${sep} ${safeEffortLabel}` : "";
  const modelPart = ` ${sep} ${safeModelLabel}`;
  const metaText = `${modelPart}${effortPart}`;
  const badgeText = safeStatusBadge ? ` [${safeStatusBadge}]` : "";
  const rightHint = `tab mode ${sep} ctrl+p commands`;
  const footerBudget = Math.max(8, effectiveWidth - 1);
  const spinnerVisualWidth = isBusy && !animations ? (mono ? 5 : 3) : 1;
  const fittedMode = fitText(safeModeLabel, Math.max(1, footerBudget - spinnerVisualWidth - 1));
  const modeLen = [...fittedMode].length;
  const metaLen = [...metaText].length;
  const badgeLen = [...badgeText].length;
  const rightHintLen = [...rightHint].length;
  const fullLeftWidth = spinnerVisualWidth + 1 + modeLen + metaLen + badgeLen;
  const showRightHint = fullLeftWidth + 2 + rightHintLen <= footerBudget;
  const footerGap = showRightHint ? Math.max(1, footerBudget - fullLeftWidth - rightHintLen) : 0;

  let fittedMeta: string;
  let fittedBadge: string;
  if (showRightHint) {
    fittedMeta = metaText;
    fittedBadge = badgeText;
  } else {
    const remaining = Math.max(0, footerBudget - spinnerVisualWidth - 1 - modeLen);
    fittedBadge = badgeLen > 0 ? fitText(badgeText, remaining) : "";
    const metaBudget = Math.max(0, remaining - [...fittedBadge].length);
    const effortLen = [...effortPart].length;
    if (metaBudget < 4) {
      fittedMeta = "";
    } else if (metaLen <= metaBudget) {
      fittedMeta = metaText;
    } else if (effortLen > 0 && metaBudget >= effortLen) {
      // Shorten the model name first so the thinking effort stays visible & synced with Sidebar
      const modelBudget = metaBudget - effortLen;
      const maxModelChars = modelBudget - 3; // account for " · "
      fittedMeta =
        maxModelChars >= 1
          ? ` ${sep} ${fitText(safeModelLabel, maxModelChars)}${effortPart}`
          : effortPart;
    } else {
      fittedMeta = fitText(metaText, metaBudget);
    }
  }

  return (
    <Box width={effectiveWidth} flexDirection="column">
      {/* Main prompt box: border kiri-saja (┃) warna aksen mode AGY */}
      <Box
        width={effectiveWidth}
        borderStyle={borderStyle}
        borderLeft
        borderRight={false}
        borderTop={false}
        borderBottom={false}
        borderLeftColor={mono ? undefined : accentColor}
        borderLeftBackgroundColor={mono ? undefined : surfaceColor}
        backgroundColor={mono ? undefined : surfaceColor}
        paddingX={padX}
        paddingTop={1}
        flexDirection="column"
      >
        <Text
          color={mono ? undefined : value.length > 0 ? textColor : mutedColor}
          backgroundColor={mono ? undefined : surfaceColor}
          wrap="truncate-end"
        >
          {paddedInput}
        </Text>
      </Box>

      {/* Half-block optical bottom padding (0.5 baris): ╹ (accent) + ▀ (fg: surface, bg: canvas) */}
      <Box width={effectiveWidth} flexDirection="row">
        <Text color={mono ? undefined : accentColor} backgroundColor={mono ? undefined : bgBase}>
          {capLeft}
        </Text>
        <Text color={mono ? undefined : surfaceColor} backgroundColor={mono ? undefined : bgBase}>
          {capFill.repeat(capWidth)}
        </Text>
      </Box>

      {/* Prompt footer line + slots */}
      <Box width={effectiveWidth} flexDirection="row" paddingLeft={1}>
        <Spinner
          preset={spinnerPreset}
          color={accentColor}
          bgColor={bgBase}
          active={isBusy}
          animations={animations}
          mono={mono}
        />
        <Text color={mono ? undefined : textColor} bold={!mono}>
          {` ${fittedMode}`}
        </Text>
        {fittedMeta ? (
          <Text color={mono ? undefined : mutedColor}>{fittedMeta}</Text>
        ) : null}
        {fittedBadge ? (
          <Text color={mono ? undefined : statusBadgeColor ?? mutedColor}>{fittedBadge}</Text>
        ) : null}
        {footerStatusSlot}
        {footerFileSlot}
        {showRightHint ? (
          <>
            <Text>{" ".repeat(footerGap)}</Text>
            <Text color={mono ? undefined : mutedColor}>{rightHint}</Text>
          </>
        ) : null}
      </Box>
      {footerExtraSlot}
    </Box>
  );
}
