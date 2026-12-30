import React from "react";
import { Box, Text } from "ink";
import {
  sameSessionTabTarget,
  type SessionTabBarLayout,
  type SessionTabBarTarget,
  type SessionTabSpan,
} from "../core/mouse.ts";

export interface SessionTabBarProps {
  layout: SessionTabBarLayout;
  hoveredTarget: SessionTabBarTarget | null;
  bgBase: string;
  bgRaised: string;
  bgRaisedHigh: string;
  textBase: string;
  textMuted: string;
  accentColor: string;
  mono?: boolean;
}

function spanToTarget(span: SessionTabSpan): SessionTabBarTarget {
  if (span.kind === "session" && span.id !== undefined && span.index !== undefined) {
    return { kind: "session", id: span.id, title: span.title ?? "", index: span.index };
  }
  if (span.kind === "new_session") return { kind: "new_session" };
  if (span.kind === "scroll_left") return { kind: "scroll_left" };
  return { kind: "scroll_right" };
}

export function SessionTabBar({
  layout,
  hoveredTarget,
  bgBase,
  bgRaised,
  bgRaisedHigh,
  textBase,
  textMuted,
  accentColor,
  mono = false,
}: SessionTabBarProps) {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  for (let i = 0; i < layout.spans.length; i++) {
    const span = layout.spans[i];
    if (span.startCol > cursor) {
      nodes.push(
        <Text
          key={`sp-${i}`}
          backgroundColor={mono ? undefined : bgBase}
        >
          {" ".repeat(span.startCol - cursor)}
        </Text>,
      );
    }

    const hovered = sameSessionTabTarget(hoveredTarget, spanToTarget(span));
    if (span.kind === "session") {
      const active = span.active;
      nodes.push(
        <Text
          key={`tab-${span.id ?? i}-${i}`}
          color={mono ? undefined : active || hovered ? textBase : textMuted}
          backgroundColor={
            mono ? undefined : hovered ? bgRaisedHigh : active ? bgRaised : bgBase
          }
          bold={active || hovered}
          inverse={mono && (active || hovered)}
        >
          {span.label}
        </Text>,
      );
    } else if (span.kind === "new_session") {
      nodes.push(
        <Text
          key={`new-${i}`}
          color={mono ? undefined : hovered ? textBase : textMuted}
          backgroundColor={mono ? undefined : hovered ? bgRaisedHigh : bgBase}
          bold={hovered}
          inverse={mono && hovered}
        >
          {span.label}
        </Text>,
      );
    } else {
      nodes.push(
        <Text
          key={`arr-${span.kind}-${i}`}
          color={mono ? undefined : hovered ? accentColor : textMuted}
          backgroundColor={mono ? undefined : hovered ? bgRaisedHigh : bgBase}
          bold={hovered}
          inverse={mono && hovered}
        >
          {span.label}
        </Text>,
      );
    }

    cursor = span.endCol;
  }

  return (
    <Box
      width={layout.cols}
      height={1}
      flexShrink={0}
      overflow="hidden"
      flexDirection="row"
      backgroundColor={mono ? undefined : bgBase}
    >
      {nodes}
    </Box>
  );
}
