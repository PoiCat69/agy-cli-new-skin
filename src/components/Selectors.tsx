import React from "react";
import { Box, Text, type DOMElement } from "ink";
import { monoSanitize } from "../core/frontend-modes.ts";
import { ModalDialog } from "./Overlays.tsx";

export interface PickerOption {
  id: string;
  label: string;
  detail?: string;
  detailColor?: string;
  badge?: string;
}

export interface ModalPickerProps {
  title: string;
  subtitle?: string;
  query: string;
  options: PickerOption[];
  selectedIndex: number;
  windowStart?: number;
  terminalWidth: number;
  terminalHeight: number;
  dialogTheme: Record<string, any>;
  accentColor: string;
  mono?: boolean;
  size?: "medium" | "large";
  inline?: boolean;
  dialogRef?: React.Ref<DOMElement>;
  closeHovered?: boolean;
  filterPlaceholder?: string;
  footerLeft?: string;
  footerRight?: string;
  footerRightHovered?: boolean;
  emptyMessage?: string;
  activeAccentBar?: boolean;
}

export function computePickerWindow(
  selectedIndex: number,
  optionsLength: number,
  terminalHeight: number,
  preferredStart?: number,
  opts?: { hasSubtitle?: boolean; mono?: boolean },
): { start: number; maxVisible: number } {
  const topOffset = Math.floor(terminalHeight / 4);
  const overhead = 8 + (opts?.hasSubtitle ? 2 : 0) + (opts?.mono ? 2 : 0) + 1; // +1 bottom bar margin
  const maxVisible = Math.max(4, Math.min(12, terminalHeight - topOffset - overhead));
  const safeSel = optionsLength > 0 ? Math.max(0, Math.min(optionsLength - 1, selectedIndex)) : 0;
  if (preferredStart !== undefined && optionsLength > 0) {
    const maxStart = Math.max(0, optionsLength - maxVisible);
    let start = Math.max(0, Math.min(preferredStart, maxStart));
    if (safeSel < start) start = safeSel;
    else if (safeSel >= start + maxVisible) start = Math.min(maxStart, safeSel - maxVisible + 1);
    return { start, maxVisible };
  }
  const half = Math.floor(maxVisible / 2);
  let start = Math.max(0, safeSel - half);
  if (start + maxVisible > optionsLength) {
    start = Math.max(0, optionsLength - maxVisible);
  }
  return { start, maxVisible };
}

export function ModalPicker({
  title,
  subtitle,
  query,
  options,
  selectedIndex,
  windowStart,
  terminalWidth,
  terminalHeight,
  dialogTheme,
  accentColor,
  mono = false,
  size = "medium",
  inline = false,
  dialogRef,
  closeHovered = false,
  filterPlaceholder = "Type to filter...",
  footerLeft,
  footerRight,
  footerRightHovered = false,
  emptyMessage = "No matching items",
  activeAccentBar = false,
}: ModalPickerProps) {
  const { start, maxVisible } = computePickerWindow(
    selectedIndex,
    options.length,
    terminalHeight,
    windowStart,
    { hasSubtitle: Boolean(subtitle), mono },
  );
  const visible = options.slice(start, start + maxVisible);

  const bgDialog = dialogTheme.background.base as string;
  const bgHover = dialogTheme.background.raised.max as string;
  const textBase = dialogTheme.text.base as string;
  const textMuted = dialogTheme.text.muted as string;

  return (
    <ModalDialog
      size={size}
      inline={inline}
      title={title}
      closeLabel="esc"
      terminalWidth={terminalWidth}
      terminalHeight={terminalHeight}
      dialogBg={bgDialog}
      textBase={textBase}
      textMuted={textMuted}
      mono={mono}
      dialogRef={dialogRef}
      closeHovered={closeHovered}
      accentColor={accentColor}
    >
      {subtitle ? (
        <Text color={mono ? undefined : textMuted} wrap="truncate-end">
          {mono ? monoSanitize(subtitle) : subtitle}
        </Text>
      ) : null}

      {/* Filter input */}
      <Box backgroundColor={mono ? undefined : dialogTheme.background.raised.high} paddingX={1}>
        <Text color={mono ? undefined : query ? textBase : textMuted} wrap="truncate-end">
          {query
            ? `> ${mono ? monoSanitize(query) : query}${mono ? "_" : "\u258f"}`
            : `> ${mono ? monoSanitize(filterPlaceholder) : filterPlaceholder}`}
        </Text>
      </Box>

      {/* Options list */}
      <Box flexDirection="column">
        {visible.length === 0 ? (
          <Text color={mono ? undefined : textMuted}>
            {mono ? monoSanitize(emptyMessage) : emptyMessage}
          </Text>
        ) : (
          visible.map((opt, vIdx) => {
            const realIdx = start + vIdx;
            const active = realIdx === selectedIndex;
            const label = mono ? monoSanitize(opt.label) : opt.label;
            const detail = opt.detail ? (mono ? monoSanitize(opt.detail) : opt.detail) : "";
            const marker = active
              ? activeAccentBar
                ? mono
                  ? "|"
                  : "\u2503"
                : mono
                  ? ">"
                  : "\u203a"
              : " ";
            return (
              <Box
                key={opt.id}
                flexDirection="row"
                justifyContent="space-between"
                backgroundColor={mono ? undefined : active ? bgHover : bgDialog}
                paddingX={1}
              >
                <Text
                  color={mono ? undefined : active ? accentColor : textBase}
                  bold={active}
                  inverse={mono && active}
                  wrap="truncate-end"
                >
                  {`${marker} ${label}${opt.badge ? ` [${mono ? monoSanitize(opt.badge) : opt.badge}]` : ""}`}
                </Text>
                {detail ? (
                  <Text
                    color={mono ? undefined : opt.detailColor ?? textMuted}
                    bold={active && Boolean(opt.detailColor)}
                    wrap="truncate-end"
                  >
                    {` ${detail}`}
                  </Text>
                ) : null}
              </Box>
            );
          })
        )}
      </Box>

      <Box flexDirection="row" justifyContent="space-between">
        <Text color={mono ? undefined : textMuted} wrap="truncate-end">
          {mono
            ? monoSanitize(footerLeft ?? `${options.length} items`)
            : (footerLeft ?? `${options.length} items`)}
        </Text>
        <Box flexShrink={0}>
          <Text
            color={mono ? undefined : footerRightHovered ? accentColor : textMuted}
            bold={footerRightHovered}
            inverse={mono && footerRightHovered}
            wrap="truncate-end"
          >
            {mono
              ? monoSanitize(footerRight ?? "up/down move - enter select")
              : (footerRight ?? `up/down move ${mono ? "-" : "\u00b7"} enter select`)}
          </Text>
        </Box>
      </Box>
    </ModalDialog>
  );
}
