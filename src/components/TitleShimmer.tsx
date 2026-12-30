import React, { useEffect, useState } from "react";
import { Text } from "ink";
import { blendHex } from "../core/color-engine.ts";
import { monoSanitize } from "../core/frontend-modes.ts";
import { computeTitleShimmerWeights } from "../core/motion.ts";

export interface TitleShimmerProps {
  text: string;
  active: boolean;
  fgColor: string;
  bgColor: string;
  animations?: boolean;
  mono?: boolean;
}

export function TitleShimmer({
  text,
  active,
  fgColor,
  bgColor,
  animations = true,
  mono = false,
}: TitleShimmerProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!active || !animations || mono) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    // 30 FPS on POSIX; 15 FPS on win32 to avoid ConPTY full-clear flicker
    const tickMs = process.platform === "win32" ? 66 : 33;
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, tickMs);
    return () => clearInterval(timer);
  }, [active, animations, mono]);

  if (mono) {
    return <Text bold>{monoSanitize(text)}</Text>;
  }

  if (!active) {
    return (
      <Text color={fgColor} bold>
        {text}
      </Text>
    );
  }

  if (!animations) {
    return (
      <Text color={fgColor} dimColor bold>
        {text}
      </Text>
    );
  }

  const chars = [...text];
  const weights = computeTitleShimmerWeights(chars.length, elapsedMs);
  return (
    <Text bold>
      {chars.map((ch, i) => (
        <Text key={i} color={blendHex(bgColor, fgColor, weights[i] ?? 1)}>
          {ch}
        </Text>
      ))}
    </Text>
  );
}
