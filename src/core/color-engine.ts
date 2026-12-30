// color-engine.ts
// Rekonstruksi eksak dari chunk-w5trv8p5.js (Fk, Se, ht, H, QJ, Co, kk, xa, Ba, Hz)
// & chunk-a906gnkh.js (C, g)

export interface RGB {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
}

export interface OKLCH {
  l: number;
  c: number;
  h: number; // degrees 0..360
}

export interface OKLab {
  l: number;
  a: number;
  b: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const wrapHue = (h: number) => ((h % 360) + 360) % 360;

export function hexToRgb(hex: string): RGB {
  if (!hex || typeof hex !== "string") return { r: 0, g: 0, b: 0 };
  const clean = hex.replace(/^#/, "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = Number.parseInt(full.slice(0, 6), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const ch = (v: number) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0");
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearToSrgb = (c: number) =>
  c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;

/** sRGB -> OKLab (C di chunk-a906gnkh.js) */
export function rgbToOklab(rgb: RGB): OKLab {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

/** sRGB -> OKLCH (Fk di chunk-w5trv8p5.js) */
export function rgbToOklch(rgb: RGB): OKLCH {
  const { l, a, b } = rgbToOklab(rgb);
  const c = Math.sqrt(a * a + b * b);
  const h = (Math.atan2(b, a) * 180) / Math.PI;
  return { l, c, h: h < 0 ? h + 360 : h };
}

/** OKLCH -> sRGB (Se di chunk-w5trv8p5.js) */
export function oklchToRgb({ l, c, h }: OKLCH): RGB {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;
  return {
    r: linearToSrgb(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
    g: linearToSrgb(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
    b: linearToSrgb(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3),
  };
}

/** 24-step iterative chroma decay gamut clamping ke sRGB [0,1] (ht di chunk-w5trv8p5.js) */
export function clampOklchGamut(color: OKLCH): OKLCH {
  const base: OKLCH = { l: clamp(color.l, 0, 1), c: Math.max(0, color.c), h: wrapHue(color.h) };
  const inGamut = (rgb: RGB) =>
    rgb.r >= 0 && rgb.r <= 1 && rgb.g >= 0 && rgb.g <= 1 && rgb.b >= 0 && rgb.b <= 1;

  if (inGamut(oklchToRgb(base))) return base;
  for (let step = 1; step <= 24; step++) {
    const candidate = { ...base, c: base.c * Math.pow(0.9, step) };
    if (inGamut(oklchToRgb(candidate))) return candidate;
  }
  return { ...base, c: 0 };
}

/** WCAG 2.1 contrast ratio (H di chunk-w5trv8p5.js) */
export function wcagContrast(a: RGB, b: RGB): number {
  const relLum = (c: RGB) =>
    0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b);
  const [hi, lo] = [relLum(a), relLum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Alpha-blend dua warna sRGB (Co di chunk-w5trv8p5.js) */
export function blendRgb(bg: RGB, fg: RGB, alpha: number): RGB {
  return {
    r: bg.r + (fg.r - bg.r) * alpha,
    g: bg.g + (fg.g - bg.g) * alpha,
    b: bg.b + (fg.b - bg.b) * alpha,
  };
}

/** Alpha-blend dua string hex (#rrggbb atau #rgb) menjadi #rrggbb */
export function blendHex(bgHex: string, fgHex: string, alpha: number): string {
  return rgbToHex(blendRgb(hexToRgb(bgHex), hexToRgb(fgHex), clamp(alpha, 0, 1)));
}

/** Deteksi dark/light otomatis dari defaultBackground terminal (kk di chunk-w5trv8p5.js) */
export function detectThemeMode(defaultBackgroundHex: string): "light" | "dark" {
  const { r, g, b } = hexToRgb(defaultBackgroundHex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.5 ? "light" : "dark";
}

/** Generator warna standar xterm 256-color palette (QJ di chunk-w5trv8p5.js) */
export function xterm256Color(index: number): RGB {
  if (index < 16) {
    const ansi16 = [
      "#000000", "#800000", "#008000", "#808000", "#000080", "#800080", "#008080", "#c0c0c0",
      "#808080", "#ff0000", "#00ff00", "#ffff00", "#0000ff", "#ff00ff", "#00ffff", "#ffffff",
    ];
    return hexToRgb(ansi16[index] ?? "#000000");
  }
  if (index < 232) {
    const n = index - 16;
    const b = n % 6;
    const g = Math.floor(n / 6) % 6;
    const r = Math.floor(n / 36);
    const scale = (v: number) => (v === 0 ? 0 : (v * 40 + 55) / 255);
    return { r: scale(r), g: scale(g), b: scale(b) };
  }
  if (index < 256) {
    const gray = ((index - 232) * 10 + 8) / 255;
    return { r: gray, g: gray, b: gray };
  }
  return { r: 0, g: 0, b: 0 };
}

/** Kuantisasi warna RGB ke indeks palet 256 terdekat di ruang OKLab (g di chunk-a906gnkh.js) */
export function quantizeTo256Palette(target: RGB, palette?: RGB[]): { index: number; rgb: RGB } {
  const pal = palette ?? Array.from({ length: 256 }, (_, i) => xterm256Color(i));
  const o = rgbToOklab(target);
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;

  for (let i = 0; i < pal.length; i++) {
    const p = rgbToOklab(pal[i]);
    const dl = p.l - o.l;
    const da = p.a - o.a;
    const db = p.b - o.b;
    // Pembobotan 2x pada lightness (L) menjaga kontras teks lebih akurat di terminal
    const dist = dl * dl * 2 + da * da + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return { index: bestIdx, rgb: pal[bestIdx] };
}

/** Generator 12-step neutral surface ramp untuk tema `system` (xa di chunk-w5trv8p5.js) */
export function generateSystemNeutralRamp(bg: RGB, isDark: boolean): Record<number, RGB> {
  const ramp: Record<number, RGB> = {};
  const r = bg.r * 255;
  const g = bg.g * 255;
  const b = bg.b * 255;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  for (let step = 1; step <= 12; step++) {
    const f = step / 12;
    if (isDark && lum < 10) {
      const m = Math.floor(f * 0.4 * 255) / 255;
      ramp[step] = { r: m, g: m, b: m };
      continue;
    }
    if (!isDark && lum > 245) {
      const m = Math.floor(255 - f * 0.4 * 255) / 255;
      ramp[step] = { r: m, g: m, b: m };
      continue;
    }
    // Lindungi terhadap pembagian dengan nol jika bg hitam murni (#000000) pada mode light
    if (lum < 1e-6) {
      ramp[step] = { r: 0, g: 0, b: 0 };
      continue;
    }
    const ratio = (isDark ? lum + (255 - lum) * f * 0.4 : lum * (1 - f * 0.4)) / lum;
    ramp[step] = {
      r: Math.floor(clamp(r * ratio, 0, 255)) / 255,
      g: Math.floor(clamp(g * ratio, 0, 255)) / 255,
      b: Math.floor(clamp(b * ratio, 0, 255)) / 255,
    };
  }
  return ramp;
}
