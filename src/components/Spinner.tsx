import React, { useEffect, useState } from "react";
import { Text } from "ink";
import { blendHex } from "../core/color-engine.ts";
import { ICONS, SPINNER_PRESETS, sampleSpinner } from "../core/motion.ts";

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
  const [elapsedMs, setElapsedMs] = useState(0);
  const resolvedAnim = mono
    ? SPINNER_PRESETS.ascii
    : (SPINNER_PRESETS[preset] ?? SPINNER_PRESETS["block-soft-slide"]);

  useEffect(() => {
    if (!active || !animations) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    const tickMs = Math.max(40, Math.min(120, resolvedAnim.interval));
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, tickMs);
    return () => clearInterval(timer);
  }, [active, animations, resolvedAnim]);

  if (!active) {
    return (
      <Text color={mono ? undefined : color}>
        {mono ? "*" : ICONS.activeSquare}
      </Text>
    );
  }

  if (!animations) {
    return (
      <Text color={mono ? undefined : color}>
        {mono ? "[...]" : `[${ICONS.reducedMotionEllipsis}]`}
      </Text>
    );
  }

  const sample = sampleSpinner(resolvedAnim, elapsedMs);
  const fg = mono ? undefined : blendHex(bgColor, color, sample.level);

  return <Text color={fg}>{sample.glyph}</Text>;
}
