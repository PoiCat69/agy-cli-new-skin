import React, { useEffect, useState } from "react";
import { Box, Text } from "ink";
import { blendHex } from "../core/color-engine.ts";
import { ICONS, resolveSafeSpinnerAnimation, sampleSpinner } from "../core/motion.ts";

export interface SpinnerProps {
  preset?: string;
  color: string;
  bgColor: string;
  active?: boolean;
  animations?: boolean;
  mono?: boolean;
}

export function Spinner({
  preset = "block-soft-slide",
  color,
  bgColor,
  active = true,
  animations = true,
  mono = false,
}: SpinnerProps) {
  const resolvedAnim = resolveSafeSpinnerAnimation(preset, { mono });
  const initialSample = sampleSpinner(resolvedAnim, 0);
  const [frame, setFrame] = useState<{ glyph: string; fg: string | undefined }>({
    glyph: initialSample.glyph,
    fg: mono ? undefined : blendHex(bgColor, color, initialSample.level),
  });

  useEffect(() => {
    if (!active || !animations) {
      return;
    }
    const start = Date.now();
    const initial = sampleSpinner(resolvedAnim, 0);
    const initialFg = mono ? undefined : blendHex(bgColor, color, initial.level);
    setFrame((prev) =>
      prev.glyph === initial.glyph && prev.fg === initialFg
        ? prev
        : { glyph: initial.glyph, fg: initialFg },
    );
    const tickMs = Math.max(80, Math.min(180, resolvedAnim.interval));
    const timer = setInterval(() => {
      const sample = sampleSpinner(resolvedAnim, Date.now() - start);
      const nextFg = mono ? undefined : blendHex(bgColor, color, sample.level);
      setFrame((prev) =>
        prev.glyph === sample.glyph && prev.fg === nextFg
          ? prev
          : { glyph: sample.glyph, fg: nextFg },
      );
    }, tickMs);
    return () => clearInterval(timer);
  }, [active, animations, resolvedAnim, bgColor, color, mono]);

  const fixedWidth = active && !animations ? (mono ? 5 : 3) : 1;

  if (!active) {
    return (
      <Box width={fixedWidth} height={1} flexShrink={0} overflow="hidden">
        <Text color={mono ? undefined : color}>
          {mono ? "*" : ICONS.activeSquare}
        </Text>
      </Box>
    );
  }

  if (!animations) {
    return (
      <Box width={fixedWidth} height={1} flexShrink={0} overflow="hidden">
        <Text color={mono ? undefined : color}>
          {mono ? "[...]" : `[${ICONS.reducedMotionEllipsis}]`}
        </Text>
      </Box>
    );
  }

  return (
    <Box width={fixedWidth} height={1} flexShrink={0} overflow="hidden">
      <Text color={frame.fg}>{frame.glyph}</Text>
    </Box>
  );
}
