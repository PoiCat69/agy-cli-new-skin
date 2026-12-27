import React from "react";
import { Box, Text } from "ink";
import { LOGO_AGY_PIXEL_MARK, buildPixelLogoRows } from "../core/primitives.ts";

export interface AgyLogoProps {
  terminalWidth: number;
  bgBase: string;
  bgRaised: string;
  textBase: string;
  textMuted: string;
  mono?: boolean;
}

const PIXEL_ROWS = buildPixelLogoRows(LOGO_AGY_PIXEL_MARK);

export function AgyLogo({
  terminalWidth,
  bgBase,
  textBase,
  mono = false,
}: AgyLogoProps) {
  if (mono) {
    const label = "[A] AGY CLI (mono)";
    const clipped = label.length > terminalWidth ? label.slice(0, Math.max(1, terminalWidth)) : label;
    return (
      <Box justifyContent="center">
        <Text bold>{clipped}</Text>
      </Box>
    );
  }

  if (terminalWidth < 14) {
    const label = "\u25aa AGY";
    const clipped = label.length > terminalWidth ? label.slice(0, Math.max(1, terminalWidth)) : label;
    return (
      <Box justifyContent="center">
        <Text color={textBase} bold>
          {clipped}
        </Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" alignItems="center">
      {PIXEL_ROWS.map((row, rowIdx) => (
        <Box key={rowIdx} flexDirection="row">
          {row.map((cell, colIdx) => (
            <Text
              key={colIdx}
              color={cell.fg}
              backgroundColor={cell.bg ?? bgBase}
            >
              {cell.char}
            </Text>
          ))}
        </Box>
      ))}
    </Box>
  );
}
