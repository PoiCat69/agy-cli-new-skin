// themes.ts
// Katalog lengkap 35 tema bawaan (ekstrak 1:1 dari opencode.exe v2.6.7)
// + adaptive `system` theme + custom JSON theme loader (~/.config/agyui/themes/*.json)

import fs from "node:fs";
import path from "node:path";
import {
  blendHex,
  detectThemeMode,
  generateSystemNeutralRamp,
  hexToRgb,
  rgbToHex,
} from "./color-engine.ts";
import {
  AGY_OPENCODE_THEME,
  BUILT_IN_THEMES,
  resolveTheme,
  type ThemeMode,
} from "./tokens.ts";
import themesData from "./themes-data.json" with { type: "json" };

export type SurfaceKind = "root" | "dialog" | "dialog.footer";

export interface V1ThemeFile {
  $schema?: string;
  defs?: Record<string, string>;
  theme: Record<string, string | { dark: string; light: string }>;
}

export type CustomThemeDefinition = Record<string, unknown>;

const PE_THEMES = (themesData as {
  pe: Record<string, V1ThemeFile>;
  opencodeClassic: Record<string, unknown>;
}).pe;

const OPENCODE_CLASSIC_THEME = (themesData as {
  pe: Record<string, V1ThemeFile>;
  opencodeClassic: Record<string, unknown>;
}).opencodeClassic;

const HEX_RE = /^#[0-9a-fA-F]{3,8}$/;

function normalizeHex(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  if (raw === "transparent" || raw === "none") return fallback;
  if (!HEX_RE.test(raw)) return fallback;
  const clean = raw.slice(1);
  if (clean.length === 3) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toLowerCase();
  }
  return `#${clean.slice(0, 6)}`.toLowerCase();
}

function resolveV1Entry(
  key: string,
  defs: Record<string, string>,
  theme: Record<string, string | { dark: string; light: string }>,
  mode: ThemeMode,
  seen = new Set<string>(),
): string | undefined {
  if (seen.has(key)) return undefined;
  seen.add(key);
  const raw = theme[key];
  if (raw === undefined) return undefined;
  let val: string | undefined = typeof raw === "string" ? raw : raw[mode] ?? raw.dark ?? raw.light;

  let hops = 0;
  while (val && !val.startsWith("#") && val !== "transparent" && val !== "none" && hops++ < 12) {
    if (defs[val] !== undefined) {
      val = defs[val];
    } else if (theme[val] !== undefined) {
      val = resolveV1Entry(val, defs, theme, mode, seen);
      break;
    } else {
      break;
    }
  }
  return val;
}

function buildHueScaleFromAccent(
  accentHex: string,
  bgHex: string,
  fgHex: string,
): Record<"100" | "200" | "300" | "400" | "500" | "600" | "700" | "800" | "900", string> {
  return {
    "100": blendHex(accentHex, fgHex, 0.72),
    "200": blendHex(accentHex, fgHex, 0.38),
    "300": blendHex(accentHex, fgHex, 0.16),
    "400": accentHex,
    "500": blendHex(bgHex, accentHex, 0.65),
    "600": blendHex(bgHex, accentHex, 0.42),
    "700": blendHex(bgHex, accentHex, 0.28),
    "800": blendHex(bgHex, accentHex, 0.16),
    "900": blendHex(bgHex, accentHex, 0.08),
  };
}

/** Normalisasi tema OpenCode v1 (`defs` + `theme`) ke struktur resolved token penuh */
export function normalizeV1Theme(
  v1: V1ThemeFile,
  mode: ThemeMode,
  surface: SurfaceKind = "root",
): Record<string, any> {
  const baseline = resolveTheme(mode, surface);
  const defs = v1.defs ?? {};
  const t = v1.theme ?? {};
  const pick = (key: string, fallback: string): string => {
    const val = resolveV1Entry(key, defs, t, mode);
    if (val === "transparent" || val === "none") return fallback;
    return normalizeHex(val, fallback);
  };

  const bgBase = pick("background", baseline.background.base);
  const bgRaisedBase = pick("backgroundPanel", blendHex(bgBase, baseline.text.base, 0.06));
  const bgRaisedHigh = pick("backgroundElement", blendHex(bgBase, baseline.text.base, 0.11));
  const bgRaisedMax = pick("backgroundMenu", blendHex(bgBase, baseline.text.base, 0.17));
  const textBase = pick("text", baseline.text.base);
  const textMuted = pick("textMuted", baseline.text.muted);
  const primary = pick("primary", baseline.hue.blue["400"]);
  const secondary = pick("secondary", baseline.hue.purple["400"]);
  const accent = pick("accent", primary);
  const error = pick("error", baseline.hue.red["400"]);
  const warning = pick("warning", baseline.hue.orange["400"]);
  const success = pick("success", baseline.hue.green["400"]);
  const info = pick("info", primary);
  const borderBase = pick("border", baseline.border.base);

  const grayScale = {
    "100": textBase,
    "200": blendHex(textBase, textMuted, 0.45),
    "300": textMuted,
    "400": blendHex(textMuted, bgRaisedMax, 0.5),
    "500": bgRaisedMax,
    "600": bgRaisedHigh,
    "700": bgRaisedBase,
    "800": blendHex(bgBase, bgRaisedBase, 0.5),
    "900": bgBase,
  };

  const surfaceBg =
    surface === "dialog" || surface === "dialog.footer"
      ? mode === "light"
        ? grayScale["800"]
        : bgRaisedBase
      : bgBase;

  const surfaceMuted =
    surface === "dialog.footer" ? grayScale["200"] : textMuted;

  return {
    ...baseline,
    hue: {
      ...baseline.hue,
      gray: grayScale,
      neutral: grayScale,
      blue: buildHueScaleFromAccent(primary, bgBase, textBase),
      purple: buildHueScaleFromAccent(secondary, bgBase, textBase),
      green: buildHueScaleFromAccent(success, bgBase, textBase),
      orange: buildHueScaleFromAccent(warning, bgBase, textBase),
      red: buildHueScaleFromAccent(error, bgBase, textBase),
      accent: buildHueScaleFromAccent(accent, bgBase, textBase),
      interactive: buildHueScaleFromAccent(primary, bgBase, textBase),
    },
    text: {
      ...baseline.text,
      base: textBase,
      muted: surfaceMuted,
      faint: surfaceMuted,
      feedback: {
        error: { base: error },
        warning: { base: warning },
        success: { base: success },
        info: { base: info },
      },
    },
    background: {
      ...baseline.background,
      base: surfaceBg,
      raised: {
        base: bgRaisedBase,
        high: (surface === "dialog" || surface === "dialog.footer") && mode === "light" ? bgRaisedBase : bgRaisedHigh,
        max: bgRaisedMax,
      },
    },
    border: { base: borderBase },
    scrollbar: { base: pick("borderSubtle", borderBase) },
    diff: {
      text: {
        added: pick("diffAdded", baseline.diff.text.added),
        removed: pick("diffRemoved", baseline.diff.text.removed),
        context: pick("diffContext", baseline.diff.text.context),
        hunkHeader: pick("diffHunkHeader", baseline.diff.text.hunkHeader),
      },
      background: {
        added: pick("diffAddedBg", baseline.diff.background.added),
        removed: pick("diffRemovedBg", baseline.diff.background.removed),
        context: pick("diffContextBg", bgRaisedBase),
      },
      highlight: {
        added: pick("diffHighlightAdded", baseline.diff.highlight.added),
        removed: pick("diffHighlightRemoved", baseline.diff.highlight.removed),
      },
      lineNumber: {
        text: pick("diffLineNumber", textMuted),
        background: {
          added: pick("diffAddedLineNumberBg", baseline.diff.lineNumber.background.added),
          removed: pick("diffRemovedLineNumberBg", baseline.diff.lineNumber.background.removed),
        },
      },
    },
    syntax: {
      comment: pick("syntaxComment", baseline.syntax.comment),
      keyword: pick("syntaxKeyword", baseline.syntax.keyword),
      function: pick("syntaxFunction", baseline.syntax.function),
      variable: pick("syntaxVariable", baseline.syntax.variable),
      string: pick("syntaxString", baseline.syntax.string),
      number: pick("syntaxNumber", baseline.syntax.number),
      type: pick("syntaxType", baseline.syntax.type),
      operator: pick("syntaxOperator", baseline.syntax.operator),
      punctuation: pick("syntaxPunctuation", baseline.syntax.punctuation),
    },
    markdown: {
      text: pick("markdownText", textBase),
      heading: pick("markdownHeading", primary),
      link: pick("markdownLink", accent),
      linkText: pick("markdownLinkText", info),
      code: pick("markdownCode", success),
      blockQuote: pick("markdownBlockQuote", warning),
      emphasis: pick("markdownEmph", warning),
      strong: pick("markdownStrong", warning),
      horizontalRule: pick("markdownHorizontalRule", textMuted),
      listItem: pick("markdownListItem", primary),
      listEnumeration: pick("markdownListEnumeration", info),
      image: pick("markdownImage", accent),
      imageText: pick("markdownImageText", info),
      codeBlock: pick("markdownCodeBlock", textBase),
    },
  };
}

/** Resolusi tema adaptif `system` dari warna latar belakang terminal */
export function resolveSystemTheme(
  mode: ThemeMode,
  surface: SurfaceKind = "root",
  terminalBgHex?: string,
): Record<string, any> {
  const effectiveMode = terminalBgHex ? detectThemeMode(terminalBgHex) : mode;
  const bgHex = terminalBgHex ?? (effectiveMode === "light" ? "#ffffff" : "#080808");
  const ramp = generateSystemNeutralRamp(hexToRgb(bgHex), effectiveMode === "dark");
  const grayOverride = {
    "100": effectiveMode === "dark" ? "#ffffff" : "#101010",
    "200": effectiveMode === "dark" ? "#b8b8b8" : "#505050",
    "300": effectiveMode === "dark" ? "#848484" : "#787878",
    "400": rgbToHex(ramp[9]),
    "500": rgbToHex(ramp[6]),
    "600": rgbToHex(ramp[4]),
    "700": rgbToHex(ramp[2]),
    "800": rgbToHex(ramp[1]),
    "900": normalizeHex(bgHex, effectiveMode === "dark" ? "#080808" : "#ffffff"),
  };
  return resolveTheme(effectiveMode, surface, {
    hue: { gray: grayOverride },
  });
}

function isV1Theme(obj: unknown): obj is V1ThemeFile {
  return (
    typeof obj === "object" &&
    obj !== null &&
    !Array.isArray(obj) &&
    typeof (obj as Record<string, unknown>).theme === "object" &&
    (obj as Record<string, unknown>).theme !== null
  );
}

/** Muat seluruh file tema JSON kustom dari direktori (~/.config/agyui/themes/*.json) */
export function loadCustomThemes(themesDir: string): Record<string, CustomThemeDefinition> {
  const out: Record<string, CustomThemeDefinition> = {};
  if (!fs.existsSync(themesDir)) return out;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(themesDir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".json")) continue;
    const name = entry.name.slice(0, -5).trim();
    if (!name) continue;
    try {
      const raw = fs.readFileSync(path.join(themesDir, entry.name), "utf8");
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        out[name] = parsed as CustomThemeDefinition;
      }
    } catch {
      // Abaikan file JSON korup secara defensif agar TUI tetap berjalan
    }
  }
  return out;
}

/** Daftar seluruh tema tersedia (agy-opencode + 35 built-in + custom JSON) */
export function listAvailableThemes(
  customThemes: Record<string, CustomThemeDefinition> = {},
): string[] {
  const seen = new Set<string>(["agy-opencode"]);
  const ordered = ["agy-opencode"];
  for (const name of BUILT_IN_THEMES) {
    if (!seen.has(name)) {
      seen.add(name);
      ordered.push(name);
    }
  }
  for (const name of Object.keys(customThemes).sort()) {
    if (!seen.has(name)) {
      seen.add(name);
      ordered.push(name);
    }
  }
  return ordered;
}

/** Resolve tema berdasarkan nama (35 built-in + `agy-opencode` + custom JSON v1/v2) */
export function resolveNamedTheme(
  themeName: string,
  mode: ThemeMode,
  surface: SurfaceKind = "root",
  customThemes: Record<string, CustomThemeDefinition> = {},
  systemBgHex?: string,
): Record<string, any> {
  const key = themeName.trim() || "agy-opencode";

  // 1. Custom JSON theme (bisa override tema bawaan maupun menambah tema baru; fallback aman jika korup)
  if (customThemes[key]) {
    const custom = customThemes[key];
    try {
      if (isV1Theme(custom)) {
        return normalizeV1Theme(custom, mode, surface);
      }
      return resolveTheme(mode, surface, custom);
    } catch {
      return resolveTheme(mode, surface);
    }
  }

  // 2. Default AGY / OpenCode v2
  if (key === "agy-opencode" || key === "opencode") {
    return resolveTheme(mode, surface);
  }

  // 3. OpenCode Classic (Kr)
  if (key === "opencode-classic") {
    return resolveTheme(mode, surface, OPENCODE_CLASSIC_THEME);
  }

  // 4. Adaptive system theme
  if (key === "system") {
    return resolveSystemTheme(mode, surface, systemBgHex);
  }

  // 5. 32 built-in Pe themes
  if (PE_THEMES[key]) {
    return normalizeV1Theme(PE_THEMES[key], mode, surface);
  }

  // 6. Fallback aman ke agy-opencode
  void AGY_OPENCODE_THEME;
  return resolveTheme(mode, surface);
}
