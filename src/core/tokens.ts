// tokens.ts
// Tema default AGY CLI `agy-opencode` — palet eksak opencode v2 (zr di chunk-w5trv8p5.js)
// + $ref & @dialog surface resolver

export type HueStep = "100" | "200" | "300" | "400" | "500" | "600" | "700" | "800" | "900";
export type HueScale = Record<HueStep, string>;
export type ThemeMode = "dark" | "light";

export interface HueMap {
  gray: HueScale;
  blue: HueScale;
  orange: HueScale;
  purple: HueScale;
  red: HueScale;
  green: HueScale;
  accent: string;      // e.g. "$hue.blue"
  interactive: string; // e.g. "$hue.blue"
  neutral: string;     // e.g. "$hue.gray"
  [key: string]: HueScale | string;
}

export interface InteractiveToken {
  base: string;
  $hovered?: string;
  $focused?: string;
  $pressed?: string;
  $selected?: string;
  $disabled?: string;
}

export const AGY_OPENCODE_THEME = {
  $schema: "https://opencode.ai/theme.json",
  base: {
    categorical: ["blue", "purple", "green", "orange", "red"] as const,
    text: {
      base: "$hue.neutral.100",
      muted: "$hue.neutral.300",
      // Catatan: `text.faint` tidak didefinisikan langsung di `zr.base.text`;
      // resolver otomatis menjatuhkannya ke `text.muted` bila tema tidak menyetelnya.
      action: {
        primary: {
          base: "$text.base",
          $disabled: "$text.muted",
          $focused: "$text.base",
          $selected: "$hue.interactive.400",
        },
        secondary: {
          base: "$text.muted",
          $hovered: "$text.base",
          $focused: "$hue.interactive.200",
        },
        destructive: {
          base: "$hue.neutral.900",
          $disabled: "$text.muted",
        },
      },
      formfield: {
        base: "$text.base",
        $hovered: "$hue.interactive.400",
        $focused: "$hue.interactive.400",
        $pressed: "$hue.interactive.400",
        $disabled: "$text.muted",
        $selected: "$hue.interactive.400",
      },
      feedback: {
        error: { base: "$hue.red.400" },
        warning: { base: "#f5a742" },
        success: { base: "$hue.green.400" },
        info: { base: "$hue.blue.400" },
      },
    },
    background: {
      base: "$hue.neutral.900",
      raised: {
        base: "$hue.neutral.700",
        high: "$hue.neutral.600",
        max: "$hue.neutral.500",
      },
      action: {
        primary: {
          base: "transparent",
          $hovered: "$hue.neutral.700",
          $focused: "$hue.interactive.600",
          $selected: "transparent",
        },
        secondary: { base: "transparent" },
        destructive: { base: "$hue.red.400" },
      },
      formfield: { base: "$background.base" },
      feedback: {
        error: { base: "$background.base" },
        warning: { base: "$background.base" },
        success: { base: "$background.base" },
        info: { base: "$background.base" },
      },
    },
    border: { base: "#484848" },
    scrollbar: { base: "#606060" },
    diff: {
      text: { added: "#4fd6be", removed: "#c53b53", context: "#828bb8", hunkHeader: "#828bb8" },
      background: { added: "#20303b", removed: "#37222c", context: "$hue.neutral.700" },
      highlight: { added: "#b8db87", removed: "#e26a75" },
      lineNumber: { text: "#8f8f8f", background: { added: "#1b2b34", removed: "#2d1f26" } },
    },
    syntax: {
      comment: "#808080",
      keyword: "#9d7cd8",
      function: "#fab283",
      variable: "#e06c75",
      string: "#7fd88f",
      number: "#f5a742",
      type: "#e5c07b",
      operator: "#56b6c2",
      punctuation: "#eeeeee",
    },
    markdown: {
      text: "#eeeeee",
      heading: "#9d7cd8",
      link: "#fab283",
      linkText: "#56b6c2",
      code: "#7fd88f",
      blockQuote: "#e5c07b",
      emphasis: "#e5c07b",
      strong: "#f5a742",
      horizontalRule: "#808080",
      listItem: "#fab283",
      listEnumeration: "#56b6c2",
      image: "#fab283",
      imageText: "#56b6c2",
      codeBlock: "#eeeeee",
    },
    "@dialog": {
      background: {
        base: "$background.raised.base",
        action: {
          primary: { $hovered: "$background.raised.max" },
          secondary: { $hovered: "$background.raised.max" },
        },
      },
      "@footer": {
        text: { muted: "$hue.neutral.200" },
      },
    },
  },
  dark: {
    hue: {
      gray: { "100": "#ffffff", "200": "#b0b0b0", "300": "#808080", "400": "#444444", "500": "#303030", "600": "#202020", "700": "#141414", "800": "#101010", "900": "#080808" },
      blue: { "100": "#f1f4ff", "200": "#93a2b7", "300": "#6d7a8d", "400": "#7699fe", "500": "#426097", "600": "#23344b", "700": "#162333", "800": "#0d1621", "900": "#050a12" },
      orange: { "100": "#f6f0eb", "200": "#b09c8d", "300": "#807770", "400": "#ecb081", "500": "#896b50", "600": "#42372c", "700": "#2c241d", "800": "#1b1612", "900": "#0d0907" },
      purple: { "100": "#f7f2ff", "200": "#af9eba", "300": "#7d7492", "400": "#a383e2", "500": "#685588", "600": "#3b3347", "700": "#241e2c", "800": "#130f18", "900": "#0c080e" },
      red: { "100": "#fff2f2", "200": "#b09492", "300": "#90706f", "400": "#ef6c6c", "500": "#90494a", "600": "#4a2e2e", "700": "#2e1f1f", "800": "#1a1313", "900": "#0d0909" },
      green: { "100": "#f1f1f1", "200": "#c5cfc5", "300": "#8f9c8f", "400": "#9ee77a", "500": "#499049", "600": "#2c422c", "700": "#1f2e1f", "800": "#131a13", "900": "#090d09" },
      accent: "$hue.blue",
      interactive: "$hue.blue",
      neutral: "$hue.gray",
    } as HueMap,
  },
  light: {
    hue: {
      gray: { "100": "#101010", "200": "#505050", "300": "#808080", "400": "#b5b5b5", "500": "#e6e6e6", "600": "#eeeeee", "700": "#f2f2f2", "800": "#fafafa", "900": "#ffffff" },
      blue: { "100": "#1b1f2e", "200": "#6e7380", "300": "#9ba1b2", "400": "#6c8ffe", "500": "#b9c9f5", "600": "#d3ddf8", "700": "#eaf0ff", "800": "#f4f7ff", "900": "#fbfcff" },
      orange: { "100": "#2e241b", "200": "#7d7670", "300": "#afa49d", "400": "#c4713a", "500": "#e8c7ad", "600": "#f0dcce", "700": "#fcf2ea", "800": "#fdf8f4", "900": "#fefdfb" },
      purple: { "100": "#231b2e", "200": "#74707c", "300": "#a29dae", "400": "#9d78df", "500": "#cdbee7", "600": "#e8e0f8", "700": "#f0ebfa", "800": "#f8f5fc", "900": "#fcfbfe" },
      red: { "100": "#2e1b1b", "200": "#7e6d6d", "300": "#b09999", "400": "#ec6262", "500": "#eab8b8", "600": "#fbdada", "700": "#fdeaea", "800": "#fff6f6", "900": "#fffbfb" },
      green: { "100": "#1b2e1b", "200": "#6d7e6d", "300": "#99b099", "400": "#62ec62", "500": "#b8eab8", "600": "#dafbda", "700": "#eafdea", "800": "#f6fff6", "900": "#fbfffb" },
      accent: "$hue.blue",
      interactive: "$hue.blue",
      neutral: "$hue.gray",
    } as HueMap,
    text: { feedback: { warning: { base: "#d68c27" } } },
    border: { base: "#b8b8b8" },
    scrollbar: { base: "#a0a0a0" },
    diff: {
      text: { added: "#1e725c", removed: "#c53b53", context: "#7086b5", hunkHeader: "#7086b5" },
      background: { added: "#d5e5d5", removed: "#f7d8db", context: "$hue.neutral.700" },
      highlight: { added: "#4db380", removed: "#f52a65" },
      lineNumber: { text: "#595959", background: { added: "#c5d5c5", removed: "#e7c8cb" } },
    },
    syntax: {
      comment: "#8a8a8a",
      keyword: "#d68c27",
      function: "#3b7dd8",
      variable: "#d1383d",
      string: "#3d9a57",
      number: "#d68c27",
      type: "#b0851f",
      operator: "#318795",
      punctuation: "#1a1a1a",
    },
    markdown: {
      text: "#1a1a1a",
      heading: "#d68c27",
      link: "#3b7dd8",
      linkText: "#318795",
      code: "#3d9a57",
      blockQuote: "#b0851f",
      emphasis: "#b0851f",
      strong: "#d68c27",
      horizontalRule: "#8a8a8a",
      listItem: "#3b7dd8",
      listEnumeration: "#318795",
      image: "#3b7dd8",
      imageText: "#318795",
      codeBlock: "#1a1a1a",
    },
    "@dialog": {
      background: {
        base: "$hue.neutral.800",
        raised: { high: "$hue.neutral.700" },
        action: {
          primary: { $hovered: "$hue.neutral.600" },
          secondary: { $hovered: "$hue.neutral.600" },
        },
      },
    },
  },
} as const;

type PlainObject = Record<string, unknown>;
const isPlainObject = (v: unknown): v is PlainObject =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function deepMerge(target: PlainObject, source: PlainObject): PlainObject {
  const out: PlainObject = { ...target };
  for (const [k, v] of Object.entries(source)) {
    if (v === undefined) continue;
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? deepMerge(out[k] as PlainObject, v) : v;
  }
  return out;
}

function getByPath(root: PlainObject, path: string[], seen = new Set<string>()): unknown {
  let cur: unknown = root;
  for (const seg of path) {
    if (!isPlainObject(cur)) return undefined;
    cur = cur[seg];
    // Ikuti alias hue seperti accent: "$hue.blue" dengan proteksi cycle
    if (typeof cur === "string" && cur.startsWith("$hue.")) {
      if (seen.has(cur)) {
        throw new Error(`Circular hue alias: ${[...seen, cur].join(" -> ")}`);
      }
      const nextSeen = new Set(seen);
      nextSeen.add(cur);
      cur = getByPath(root, cur.slice(1).split("."), nextSeen);
    }
  }
  return cur;
}

/** Katalog lengkap 35 tema bawaan (32 di Pe + opencode/agy-opencode, opencode-classic, system) */
export const BUILT_IN_THEMES = [
  "opencode",
  "opencode-classic",
  "system",
  "aura",
  "ayu",
  "catppuccin",
  "catppuccin-frappe",
  "catppuccin-macchiato",
  "cobalt2",
  "cursor",
  "dracula",
  "everforest",
  "flexoki",
  "github",
  "gruvbox",
  "kanagawa",
  "material",
  "matrix",
  "mercury",
  "monokai",
  "nightowl",
  "nord",
  "one-dark",
  "osaka-jade",
  "orng",
  "lucent-orng",
  "palenight",
  "rosepine",
  "solarized",
  "synthwave84",
  "tokyonight",
  "vesper",
  "vercel",
  "zenburn",
  "carbonfox",
] as const;

/** Alias kompatibilitas mundur terhadap baseline OpenCode v2 */
export const OPENCODE_THEME_V2 = AGY_OPENCODE_THEME;

/** Resolve seluruh token $ref (termasuk surface override @dialog, @dialog.@footer, & custom override) */
export function resolveTheme(
  mode: ThemeMode,
  surface: "root" | "dialog" | "dialog.footer" = "root",
  customOverride?: PlainObject,
): Record<string, any> {
  const modeOverride = mode === "light" ? AGY_OPENCODE_THEME.light : AGY_OPENCODE_THEME.dark;
  let merged = deepMerge(AGY_OPENCODE_THEME.base as unknown as PlainObject, modeOverride as unknown as PlainObject);

  if (customOverride) {
    const customMode = customOverride[mode];
    const { dark: _d, light: _l, base: customBase, ...topLevel } = customOverride;
    if (isPlainObject(customBase)) merged = deepMerge(merged, customBase);
    merged = deepMerge(merged, topLevel);
    if (isPlainObject(customMode)) merged = deepMerge(merged, customMode);
  }

  if (surface === "dialog" || surface === "dialog.footer") {
    const dialogOverride = merged["@dialog"];
    if (isPlainObject(dialogOverride)) {
      const { "@footer": footerOverride, ...dialogTokens } = dialogOverride;
      merged = deepMerge(merged, dialogTokens);
      if (surface === "dialog.footer" && isPlainObject(footerOverride)) {
        merged = deepMerge(merged, footerOverride);
      }
    }
  }

  const resolveValue = (val: unknown, stack: string[] = []): unknown => {
    if (typeof val === "string" && val.startsWith("$")) {
      if (stack.includes(val)) {
        throw new Error(`Circular token reference: ${[...stack, val].join(" -> ")}`);
      }
      const target = getByPath(merged, val.slice(1).split("."));
      if (target === undefined) throw new Error(`Unresolved token reference: ${val}`);
      return resolveValue(target, [...stack, val]);
    }
    if (Array.isArray(val)) return val.map((item) => resolveValue(item, stack));
    if (isPlainObject(val)) {
      const out: PlainObject = {};
      for (const [k, v] of Object.entries(val)) {
        if (k.startsWith("@")) continue;
        out[k] = resolveValue(v, stack);
      }
      return out;
    }
    return val;
  };

  const resolved = resolveValue(merged) as Record<string, any>;
  if (isPlainObject(resolved.text) && resolved.text.faint === undefined) {
    resolved.text.faint = resolved.text.muted;
  }
  return resolved;
}
