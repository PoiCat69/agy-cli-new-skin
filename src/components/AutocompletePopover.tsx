import React from "react";
import { Box, Text } from "ink";
import type { AutocompleteState } from "../core/autocomplete.ts";
import { monoSanitize } from "../core/frontend-modes.ts";
import { LAYOUT } from "../core/layout.ts";

export interface AutocompletePopoverProps {
  state: AutocompleteState;
  selectedIndex: number;
  hoveredIndex?: number | null;
  maxWidth?: number;
  accentColor: string;
  surfaceBg: string;
  selectedBg: string;
  textBase: string;
  textMuted: string;
  mono?: boolean;
}

export function AutocompletePopover({
  state,
  selectedIndex,
  hoveredIndex = null,
  maxWidth = LAYOUT.POPOVER_WIDTH,
  accentColor,
  surfaceBg,
  selectedBg,
  textBase,
  textMuted,
  mono = false,
}: AutocompletePopoverProps) {
  const width = Math.max(16, Math.min(maxWidth, 64));
  const innerBudget = Math.max(8, width - 4 - (mono ? 2 : 0));
  const title =
    state.items[0]?.kind === "arg"
      ? "Command Arguments"
      : state.trigger === "/"
        ? "Slash Commands"
        : "Workspace Files";

  return (
    <Box
      width={width}
      backgroundColor={mono ? undefined : surfaceBg}
      borderStyle={mono ? "classic" : undefined}
      paddingX={2}
      paddingY={1}
      flexDirection="column"
      marginBottom={0}
    >
      <Box flexDirection="row" justifyContent="space-between" marginBottom={0}>
        <Text color={mono ? undefined : textMuted} bold>
          {title}
        </Text>
        <Text color={mono ? undefined : textMuted}>tab/enter</Text>
      </Box>
      {state.items.map((item, idx) => {
        const isHovered = hoveredIndex === idx;
        const active = idx === selectedIndex || isHovered;
        const label = mono ? monoSanitize(item.label) : item.label;
        const desc = item.description ? (mono ? monoSanitize(item.description) : item.description) : "";
        const descBudget = innerBudget - ([...label].length + 3);
        return (
          <Box
            key={item.id}
            flexDirection="row"
            justifyContent="space-between"
            backgroundColor={mono ? undefined : active ? selectedBg : surfaceBg}
          >
            <Text
              color={mono ? undefined : active ? accentColor : textBase}
              bold={active}
              inverse={mono && active}
              wrap="truncate-end"
            >
              {`${active ? (mono ? ">" : "\u203a") : " "} ${label}`}
            </Text>
            {desc && descBudget >= 4 ? (
              <Text color={mono ? undefined : textMuted} wrap="truncate-end">
                {` ${[...desc].slice(0, descBudget).join("")}`}
              </Text>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}
