// motion.ts
// Rekonstruksi eksak dari chunk-wgrvy77c.js (Vx, y, BoH, iI, eb, woH)
// dan pemetaan ikon + audio dari chunk-kd7kaknr.js & chunk-pzqk7gsr.js

/** 26 exception codepoints di luar range contiguous U+1CD00 (var O di chunk-wgrvy77c.js) */
const OCTANT_OVERRIDES = new Map<number, string>([
  [0, " "],
  [1, "\u{1CE08}"], [2, "\u{1CE0B}"], [3, "\u{1FB82}"],
  [5, "\u2598"], [10, "\u259D"], [15, "\u2580"],
  [20, "\u{1FBE6}"], [40, "\u{1FBE7}"], [63, "\u{1FB85}"],
  [64, "\u{1CE03}"], [80, "\u2596"], [85, "\u258C"], [90, "\u259E"], [95, "\u259B"],
  [128, "\u{1CE00}"], [160, "\u2597"], [165, "\u259A"], [170, "\u2590"], [175, "\u259C"],
  [192, "\u2582"], [240, "\u2584"], [245, "\u2599"], [250, "\u259F"], [252, "\u2586"],
  [255, "\u2588"],
]);

const OVERRIDE_KEYS = [...OCTANT_OVERRIDES.keys()].sort((a, b) => a - b);

/** Konversi bitmask 8-bit (0..255) ke karakter Unicode Legacy Computing Octant (Vx) */
export function octantGlyph(mask: number): string {
  const m = mask & 0xff;
  const direct = OCTANT_OVERRIDES.get(m);
  if (direct !== undefined) return direct;
  let skipped = 0;
  for (const k of OVERRIDE_KEYS) {
    if (k < m) skipped++;
    else break;
  }
  return String.fromCodePoint(0x1cd00 + m - skipped);
}

export interface AdaptivePace {
  initial: number;
  final: number;
  after: number;    // ms sebelum melambat
  duration: number; // ms durasi transisi perlambatan
}

export interface SpinnerAnimation {
  frames: string[];
  interval: number; // ms per frame
  levels?: number[]; // 0..1 opacity/brightness multiplier
  intro?: { frames: string[]; interval: number; levels?: number[] };
  pace?: AdaptivePace;
  once?: boolean;
}

const BLOCK_PACE: AdaptivePace = { initial: 1.2, final: 0.96, after: 30_000, duration: 30_000 };
const ORBIT_BITS = [2, 3, 5, 7, 6, 4] as const;

const SEED_ANIMATION: SpinnerAnimation = {
  frames: Array.from({ length: 40 }, () => "\u25aa"),
  interval: 40,
  levels: Array.from({ length: 40 }, (_, i) => 0.3 + 0.7 * (1 - Math.cos((i / 40) * 2 * Math.PI)) / 2),
  intro: {
    frames: Array.from({ length: 80 }, () => "\u25aa"),
    interval: 40,
    levels: Array.from({ length: 80 }, (_, i) => {
      const p = i / 80;
      return 0.3 + 0.7 * (p < 0.125 ? p / 0.125 : p < 0.375 ? 1 : ((1 - p) / 0.625) ** 3);
    }),
  },
  pace: { initial: 1.25, final: 0.5, after: 30_000, duration: 30_000 },
};

export const SPINNER_PRESETS: Record<string, SpinnerAnimation> = {
  /** Default OpenCode spinner (AdH) */
  "block-soft-slide": {
    frames: [20, 20, 20, 20, 20, 40, 40, 40, 40, 40].map(octantGlyph),
    interval: 100,
    levels: [0.55, 0.85, 1, 0.85, 0.55, 0.55, 0.85, 1, 0.85, 0.55],
  },
  "block-soft-sweep": {
    frames: [20, 20, 20, 28, 60, 56, 40, 40, 40, 56, 60, 28].map(octantGlyph),
    interval: 100,
    pace: BLOCK_PACE,
  },
  "block-low-comet": {
    frames: ORBIT_BITS.flatMap((bit, i, arr) => {
      const two = (1 << bit) | (1 << arr[(i + 5) % 6]);
      const three = two | (1 << arr[(i + 4) % 6]);
      return [three, three, three, two, two].map(octantGlyph);
    }),
    interval: 40,
    pace: BLOCK_PACE,
  },
  "block-low-duet": {
    frames: ORBIT_BITS.slice(0, 3).flatMap((bit, i) => {
      const pair = (1 << bit) | (1 << ORBIT_BITS[(i + 3) % 6]);
      const quad = pair | (1 << ORBIT_BITS[(i + 2) % 6]) | (1 << ORBIT_BITS[(i + 5) % 6]);
      return [quad, quad, quad, pair].map(octantGlyph);
    }),
    interval: 60,
  },
  "block-shuttle": { frames: [20, 40].map(octantGlyph), interval: 500 },
  "block-bridge": { frames: [20, 20, 20, 60, 40, 40, 40, 60].map(octantGlyph), interval: 120 },
  "block-squeeze": { frames: [20, 20, 20, 16, 32, 40, 40, 40, 32, 16].map(octantGlyph), interval: 100 },
  "small-toggle": { frames: ["\u25ab", "\u25aa"], interval: 320 },
  "square-toggle": { frames: ["\u25a1", "\u25a0"], interval: 500 },
  "grow-shrink": { frames: ["\u25ab", "\u25ab", "\u25aa", "\u25a0", "\u25aa"], interval: 180 },
  "quadrant-orbit": { frames: ["\u2598", "\u259d", "\u2597", "\u2596"], interval: 160 },
  crosshatch: { frames: ["\u25a7", "\u25a9", "\u25a8", "\u25a9"], interval: 240 },
  "density-wave": { frames: ["\u2591", "\u2591", "\u2591", "\u2592", "\u2593", "\u2588", "\u2593", "\u2592"], interval: 160 },
  seed: SEED_ANIMATION,
  /** One-shot seed settle transition (eb di chunk-wgrvy77c.js) */
  "seed-settle": {
    frames: Array.from({ length: 21 }, (_, i) => (i < 10 ? "\u25ab" : "\u25aa")),
    interval: 40,
    levels: SEED_ANIMATION.levels!.slice(0, 21),
    once: true,
  },
  /** Pure-ASCII fallback spinner (woH di chunk-wgrvy77c.js) */
  ascii: { frames: ["-", "\\", "|", "/"], interval: 120 },
  /** 4 preset klasik tambahan (ddH di chunk-pzqk7gsr.js + uD di chunk-snwcnkqp.js) */
  dots: {
    frames: ["\u280b", "\u2819", "\u2839", "\u2838", "\u283c", "\u2834", "\u2826", "\u2827", "\u2807", "\u280f"],
    interval: 80,
  },
  arcs: { frames: ["\u25dc", "\u25dd", "\u25de", "\u25df"], interval: 120 },
  quadrants: { frames: ["\u25f4", "\u25f7", "\u25f6", "\u25f5"], interval: 120 },
  line: { frames: ["|", "/", "-", "\\"], interval: 120 },
};

/** Returns true when a spinner animation uses astral-plane code points (> U+FFFF) such as Unicode 16.0 octants */
export function hasAstralGlyphs(anim: SpinnerAnimation): boolean {
  const check = (frames?: string[]) =>
    Boolean(frames?.some((f) => [...f].some((ch) => (ch.codePointAt(0) ?? 0) > 0xffff)));
  return check(anim.frames) || check(anim.intro?.frames);
}

/**
 * Resolve a terminal-safe spinner animation.
 * On win32/ConPTY, astral Unicode 16.0 octants (U+1FBE6/U+1FBE7) can render with mismatched
 * cell widths or tofu fallback, causing the PromptBox footer row to twitch while busy.
 * Set `AGYUI_OCTANT_SPINNER=1` to force octants on Windows, or `=0` to disable them elsewhere.
 */
export function resolveSafeSpinnerAnimation(
  preset: string,
  opts: { mono?: boolean; platform?: string; allowOctants?: boolean } = {},
): SpinnerAnimation {
  if (opts.mono) return SPINNER_PRESETS.ascii;
  const anim = SPINNER_PRESETS[preset] ?? SPINNER_PRESETS["block-soft-slide"];
  const platform = opts.platform ?? process.platform;
  const envFlag = process.env.AGYUI_OCTANT_SPINNER;
  const allowOctants =
    opts.allowOctants !== undefined
      ? opts.allowOctants
      : envFlag === "1"
        ? true
        : envFlag === "0"
          ? false
          : platform !== "win32";
  if (!allowOctants && hasAstralGlyphs(anim)) {
    return SPINNER_PRESETS["quadrant-orbit"];
  }
  return anim;
}

/** Sampler frame eksak dengan intro + adaptive pacing curve (fungsi y di chunk-wgrvy77c.js) */
export function sampleSpinner(anim: SpinnerAnimation, elapsedMs: number): {
  glyph: string;
  level: number;
  complete: boolean;
} {
  const introDuration = anim.intro ? anim.intro.frames.length * anim.intro.interval : 0;
  const inIntro = elapsedMs < introDuration;
  const active = inIntro && anim.intro ? anim.intro : anim;
  const pace = anim.pace;

  const d = pace ? Math.max(0, Math.min(1, (elapsedMs - pace.after) / pace.duration)) : 0;
  const effectiveMs = inIntro
    ? elapsedMs
    : !pace
      ? elapsedMs - introDuration
      : (elapsedMs - introDuration) * pace.initial +
        (pace.final - pace.initial) *
          (pace.duration * (d ** 3 - (d ** 4) / 2) +
            Math.max(0, elapsedMs - pace.after - pace.duration));

  const rawIndex = Math.max(0, Math.floor(effectiveMs / active.interval));
  const idx =
    !inIntro && anim.once
      ? Math.min(rawIndex, active.frames.length - 1)
      : rawIndex % active.frames.length;

  return {
    glyph: active.frames[idx],
    level: active.levels?.[idx] ?? 1,
    complete: !inIntro && !!anim.once && rawIndex >= active.frames.length - 1,
  };
}

/** Easing eksak untuk <title_shimmer> dari chunk-c9fh2sr5.js (yw, rd, Ox, Xx) */
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export const parabolicEaseInOut = (t: number) => {
  if (t < 0.2) return (t * t) / 0.32;
  if (t > 0.8) return 1 - ((1 - t) * (1 - t)) / 0.32;
  return (t - 0.1) / 0.8;
};
export const asymmetricShimmerBand = (col: number, center: number, lead = 4, trail = 18) => {
  const delta = center - col;
  return delta < 0 ? smootherstep(clamp01(1 + delta / lead)) : smootherstep(clamp01(1 - delta / trail));
};

export const TITLE_SHIMMER_CONSTANTS = {
  PERIOD_MS: 1200,      // Vj
  FADE_MS: 240,         // G1t
  ARRIVAL_MS: 450,      // $j
  ARRIVAL_FEATHER: 4,   // y2
  LEAD_COLS: 4,
  TRAIL_COLS: 18,
  DIM_STRENGTH: 0.6,
} as const;

/**
 * Hitung intensitas foreground [0.4..1.0] per kolom untuk <title_shimmer> (Kj di chunk-pzqk7gsr.js).
 * `blend` dalam [0..1] mengatur fade-in/out shimmer (`G1t = 240ms`), `arrivalMs` opsional untuk cross-fade (`$j = 450ms`).
 */
export function computeTitleShimmerWeights(
  width: number,
  elapsedMs: number,
  opts: { periodMs?: number; blend?: number; arrivalMs?: number } = {},
): number[] {
  const periodMs = opts.periodMs ?? TITLE_SHIMMER_CONSTANTS.PERIOD_MS;
  const blend = smootherstep(clamp01(opts.blend ?? 1));
  const phase = (((elapsedMs % periodMs) + periodMs) % periodMs) / periodMs;
  const { LEAD_COLS, TRAIL_COLS, ARRIVAL_MS, ARRIVAL_FEATHER, DIM_STRENGTH } = TITLE_SHIMMER_CONSTANTS;
  const center = -LEAD_COLS + parabolicEaseInOut(phase) * (width + LEAD_COLS + TRAIL_COLS);
  const arrivalFront =
    opts.arrivalMs !== undefined
      ? -ARRIVAL_FEATHER + parabolicEaseInOut(clamp01(opts.arrivalMs / ARRIVAL_MS)) * (width + ARRIVAL_FEATHER * 2)
      : undefined;
  const splitCol = arrivalFront !== undefined ? Math.max(0, Math.min(width, Math.round(arrivalFront))) : 0;

  const weights: number[] = [];
  for (let col = 0; col < width; col++) {
    const isOldTitle = arrivalFront === undefined || col >= splitCol;
    let intensity = isOldTitle
      ? 1 - DIM_STRENGTH * blend * (1 - asymmetricShimmerBand(col, center, LEAD_COLS, TRAIL_COLS))
      : 1;
    if (arrivalFront !== undefined) {
      const dist = isOldTitle ? col - arrivalFront : arrivalFront - (col + 1);
      intensity *= smootherstep(clamp01(dist / ARRIVAL_FEATHER));
    }
    weights.push(intensity);
  }
  return weights;
}

export const SOUND_TRIGGERS = {
  default: "bip-bop-01-ga21wr3r.mp3",
  done: "bip-bop-01-ga21wr3r.mp3",
  question: "bip-bop-03-kgfd4rq4.mp3",
  permission: "staplebops-06-rz29m246.mp3",
  error: "nope-03-2z8weyjw.mp3",
  subagent_done: "yup-01-30ecpeh9.mp3",
} as const;

export type SoundEvent = keyof typeof SOUND_TRIGGERS;

export const ICONS = {
  connected: "\u2713",
  disconnected: "\u00d7",
  dismiss: "\u2715",
  failed: "\u2717",
  reconnecting: "\u21bb",
  signalHigh: "\u25cf",
  signalMedium: "\u29bf",
  signalLow: "\u25cb",
  activeSquare: "\u25aa",
  pendingSquare: "\u25ab",
  onboarding: "\u2b16",
  unreadDot: "\u2022",
  reducedMotionEllipsis: "\u22ef",
  toolEdit: "\u2190 Edit",
  toolWrite: "# Wrote",
  toolCreate: "# Created",
  warning: "!",
  question: "?",
} as const;

/** Pure 7-bit ASCII fallbacks for every geometric icon in `ICONS` (PRD FR-07 / design.md §5.3). */
export const ICONS_MONO: Record<keyof typeof ICONS, string> = {
  connected: "OK",
  disconnected: "x",
  dismiss: "x",
  failed: "!",
  reconnecting: "*",
  signalHigh: "*",
  signalMedium: "*",
  signalLow: "o",
  activeSquare: "*",
  pendingSquare: "-",
  onboarding: "*",
  unreadDot: "*",
  reducedMotionEllipsis: "...",
  toolEdit: "<- Edit",
  toolWrite: "# Wrote",
  toolCreate: "# Created",
  warning: "!",
  question: "?",
};
