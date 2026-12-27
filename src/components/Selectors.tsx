import React from "react";
import { Box, Text } from "ink";
import { monoSanitize } from "../core/frontend-modes.ts";
import { ModalDialog } from "./Overlays.tsx";

export interface PickerOption {
  id: string;
  label: string;
  detail?: string;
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
}

export function computePickerWindow(
  selectedIndex: number,
  optionsLength: number,
  terminalHeight: number,
  preferredStart?: number,
): { start: number; maxVisible: number } {
  const maxVisible = Math.max(5, Math.min(12, terminalHeight - 12));
  if (preferredStart !== undefined && optionsLength > 0) {
    const maxStart = Math.max(0, optionsLength - maxVisible);
    const start = Math.max(0, Math.min(preferredStart, maxStart));
    return { start, maxVisible };
  }
  const half = Math.floor(maxVisible / 2);
  let start = Math.max(0, selectedIndex - half);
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
}: ModalPickerProps) {
  const { start, maxVisible } = computePickerWindow(
    selectedIndex,
    options.length,
    terminalHeight,
    windowStart,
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
    >
      {subtitle ? (
        <Text color={mono ? undefined : textMuted}>
          {mono ? monoSanitize(subtitle) : subtitle}
        </Text>
      ) : null}

      {/* Filter input */}
      <Box backgroundColor={mono ? undefined : dialogTheme.background.raised.high} paddingX={1}>
        <Text color={mono ? undefined : query ? textBase : textMuted}>
          {query ? `> ${query}${mono ? "_" : "\u258f"}` : "> Type to filter..."}
        </Text>
      </Box>

      {/* Options list */}
      <Box flexDirection="column">
        {visible.length === 0 ? (
          <Text color={mono ? undefined : textMuted}>No matching items</Text>
        ) : (
          visible.map((opt, vIdx) => {
            const realIdx = start + vIdx;
            const active = realIdx === selectedIndex;
            const label = mono ? monoSanitize(opt.label) : opt.label;
            const detail = opt.detail ? (mono ? monoSanitize(opt.detail) : opt.detail) : "";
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
                  {`${active ? (mono ? ">" : "\u203a") : " "} ${label}${opt.badge ? ` [${opt.badge}]` : ""}`}
                </Text>
                {detail ? (
                  <Text color={mono ? undefined : textMuted} wrap="truncate-end">
                    {` ${detail}`}
                  </Text>
                ) : null}
              </Box>
            );
          })
        )}
      </Box>

      <Box flexDirection="row" justifyContent="space-between">
        <Text color={mono ? undefined : textMuted}>
          {`${options.length} items`}
        </Text>
        <Text color={mono ? undefined : textMuted}>
          {`up/down move ${mono ? "-" : "\u00b7"} enter select`}
        </Text>
      </Box>
    </ModalDialog>
  );
}
