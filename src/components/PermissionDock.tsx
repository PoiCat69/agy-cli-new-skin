import React from "react";
import { Box, Text } from "ink";
import type { AcpPermissionRequest } from "../core/acp-client.ts";
import { monoSanitize } from "../core/frontend-modes.ts";
import { INK_PROMPT_BORDER_STYLE } from "../core/primitives.ts";

export interface PermissionDockProps {
  request: AcpPermissionRequest;
  selectedIndex: number;
  hoveredIndex?: number | null;
  width: number;
  theme: Record<string, any>;
  mono?: boolean;
}

export function PermissionDock({
  request,
  selectedIndex,
  hoveredIndex = null,
  width,
  theme,
  mono = false,
}: PermissionDockProps) {
  const safeWidth = Math.max(24, width);
  const accent = theme.hue.orange["400"] as string;
  const surface = theme.background.raised.high as string;
  const borderStyle = mono
    ? {
        topLeft: "",
        topRight: "",
        bottomLeft: "+",
        bottomRight: "",
        top: "",
        bottom: "",
        left: "|",
        right: "",
      }
    : INK_PROMPT_BORDER_STYLE;

  const title = mono ? monoSanitize(request.title) : request.title;
  const summary = mono ? monoSanitize(request.summary) : request.summary;

  return (
    <Box
      width={safeWidth}
      borderStyle={borderStyle}
      borderLeft
      borderRight={false}
      borderTop={false}
      borderBottom={false}
      borderLeftColor={mono ? undefined : accent}
      borderLeftBackgroundColor={mono ? undefined : surface}
      backgroundColor={mono ? undefined : surface}
      paddingX={2}
      paddingY={1}
      flexDirection="column"
      gap={0}
      marginBottom={1}
    >
      <Box flexDirection="row" justifyContent="space-between">
        <Text color={mono ? undefined : accent} bold>
          {`${mono ? "[!]" : "!"} Permission Required`}
        </Text>
        <Text color={mono ? undefined : theme.text.muted}>
          {`${request.options.length > 1 ? `1-${request.options.length}` : "1"} / enter / esc`}
        </Text>
      </Box>
      <Text color={mono ? undefined : theme.text.base} bold wrap="wrap">
        {title}
      </Text>
      {summary !== title ? (
        <Text color={mono ? undefined : theme.text.muted} wrap="wrap">
          {summary}
        </Text>
      ) : null}
      <Box flexDirection="row" gap={2} marginTop={1} flexWrap="wrap">
        {request.options.map((opt, idx) => {
          const isSelected = idx === selectedIndex;
          const isHovered = hoveredIndex === idx;
          const active = isSelected || isHovered;
          const color =
            opt.kind.includes("reject")
              ? (theme.hue.red["400"] as string)
              : opt.kind.includes("always")
                ? (theme.hue.green["400"] as string)
                : (theme.hue.blue["400"] as string);
          const label = `[${idx + 1}] ${mono ? monoSanitize(opt.name) : opt.name}`;
          return (
            <Text
              key={opt.optionId}
              color={mono ? undefined : active ? theme.hue.neutral["900"] : color}
              backgroundColor={mono ? undefined : active ? color : undefined}
              inverse={mono && active}
              underline={isHovered && !isSelected}
              bold={active}
            >
              {` ${label} `}
            </Text>
          );
        })}
      </Box>
    </Box>
  );
}
