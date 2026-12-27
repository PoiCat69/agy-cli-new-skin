// primitives.ts
// Rekonstruksi persis dari chunk-ye2qt5ns.js (_E, Za), chunk-w5trv8p5.js (h9, c1),
// dan chunk-mkbv2mrg.js (D, H)

export const EMPTY_BORDER = {
  topLeft: "",
  bottomLeft: "",
  vertical: "",
  topRight: "",
  bottomRight: "",
  horizontal: " ",
  bottomT: "",
  topT: "",
  cross: "",
  leftT: "",
  rightT: "",
} as const;

/** Signature vertical-only heavy accent border (Za) */
export const SPLIT_BORDER = {
  border: ["left", "right"] as const,
  customBorderChars: {
    ...EMPTY_BORDER,
    vertical: "\u2503", // ┃
  },
} as const;

/** Prompt composer border dengan ujung bawah ╹ (U+2579) untuk optical half-block cap */
export const PROMPT_BORDER_CHARS = {
  ...SPLIT_BORDER.customBorderChars,
  bottomLeft: "\u2579", // ╹
} as const;

export const PROMPT_CAP_LEFT_CHARS = (hasOpaqueSurface: boolean) => ({
  ...EMPTY_BORDER,
  vertical: hasOpaqueSurface ? "\u2579" : " ", // ╹
});

export const PROMPT_CAP_BOTTOM_CHARS = (hasOpaqueSurface: boolean) => ({
  ...EMPTY_BORDER,
  horizontal: hasOpaqueSurface ? "\u2580" : " ", // ▀
});

/** Custom borderStyle untuk Ink (<Box borderStyle={...}>) — vertical-only heavy accent (Za) */
export const INK_SPLIT_BORDER_STYLE = {
  topLeft: "",
  topRight: "",
  bottomLeft: "",
  bottomRight: "",
  top: "",
  bottom: "",
  left: "\u2503",  // ┃
  right: "\u2503", // ┃
} as const;

/** Custom borderStyle Ink untuk Prompt Box kiri-saja (┃) */
export const INK_PROMPT_BORDER_STYLE = {
  topLeft: "",
  topRight: "",
  bottomLeft: "\u2579", // ╹
  bottomRight: "",
  top: "",
  bottom: "",
  left: "\u2503", // ┃
  right: "",
} as const;

/** Matriks 3D Logo AGY CLI (25 col: 14 kiri + 1 spasi + 10 kanan) dengan marker _, ^, ~ */
export const LOGO_AGY_FULL = {
  left: [
    "              ",
    "\u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2580 \u2588__\u2588",
    "\u2588^^\u2588 \u2588_^\u2588 \u2580^^\u2588",
    "\u2580~~\u2580 \u2580\u2580\u2580\u2580 \u2584\u2584\u2584\u2580",
  ],
  right: [
    "     \u2584   \u2584",
    "\u2588\u2580\u2580\u2580 \u2588   \u2588",
    "\u2588___ \u2588__ \u2588",
    "\u2580\u2580\u2580\u2580 \u2580\u2580\u2580 \u2580",
  ],
} as const;

export const LOGO_AGY_COMPACT = {
  left: ["    ", "\u2588\u2580\u2580\u2588", "\u2588^^\u2588", "\u2580~~\u2580"],
  right: ["    ", "\u2588\u2580\u2580\u2580", "\u2588_^\u2588", "\u2580\u2580\u2580\u2580"],
} as const;

/** Referensi matriks baseline 3D Logo OpenCode dari chunk-w5trv8p5.js (h9 & c1) */
export const LOGO_OPENCODE_FULL = {
  left: [
    "                   ",
    "\u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2584",
    "\u2588__\u2588 \u2588__\u2588 \u2588^^^ \u2588__\u2588",
    "\u2580\u2580\u2580\u2580 \u2588\u2580\u2580\u2580 \u2580\u2580\u2580\u2580 \u2580~~\u2580",
  ],
  right: [
    "             \u2584     ",
    "\u2588\u2580\u2580\u2580 \u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2588",
    "\u2588___ \u2588__\u2588 \u2588__\u2588 \u2588^^^",
    "\u2580\u2580\u2580\u2580 \u2580\u2580\u2580\u2580 \u2580\u2580\u2580\u2580 \u2580\u2580\u2580\u2580",
  ],
} as const;

export const LOGO_OPENCODE_COMPACT = {
  left: ["    ", "\u2588\u2580\u2580\u2580", "\u2588_^\u2588", "\u2580\u2580\u2580\u2580"],
  right: ["    ", "\u2588\u2580\u2580\u2588", "\u2588__\u2588", "\u2580\u2580\u2580\u2580"],
} as const;

/** Alias default menuju logo AGY CLI */
export const LOGO_FULL = LOGO_AGY_FULL;
export const LOGO_COMPACT = LOGO_AGY_COMPACT;

export interface LogoCell {
  char: string;
  mark: "full" | "mix" | "top" | "text";
}

/** Parser marker bayangan 3D (_, ^, ~) persis dari fungsi D di chunk-mkbv2mrg.js */
export function parseLogoLine(line: string): LogoCell[] {
  const cells: LogoCell[] = [];
  for (const ch of line) {
    if (ch === "_") {
      cells.push({ char: " ", mark: "full" });
    } else if (ch === "^") {
      cells.push({ char: "\u2580", mark: "mix" });
    } else if (ch === "~") {
      cells.push({ char: "\u2580", mark: "top" });
    } else {
      cells.push({ char: ch, mark: "text" });
    }
  }
  return cells;
}

/** Render satu baris logo ke string ANSI 24-bit TrueColor */
export function renderLogoLineAnsi(
  line: string,
  fgHex: string,
  shadowHex: string,
): string {
  const toRgb = (hex: string) => {
    const clean = hex.replace(/^#/, "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const n = Number.parseInt(full.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
  };
  const [fr, fg, fb] = toRgb(fgHex);
  const [sr, sg, sb] = toRgb(shadowHex);
  const fgEsc = `\x1b[38;2;${fr};${fg};${fb}m`;
  const bgShadowEsc = `\x1b[48;2;${sr};${sg};${sb}m`;
  const fgShadowEsc = `\x1b[38;2;${sr};${sg};${sb}m`;
  const reset = "\x1b[0m";

  return (
    parseLogoLine(line)
      .map((cell) => {
        if (cell.mark === "full" || cell.mark === "mix") {
          return `${fgEsc}${bgShadowEsc}${cell.char}${reset}`;
        }
        if (cell.mark === "top") {
          return `${fgShadowEsc}${cell.char}${reset}`;
        }
        return `${fgEsc}${cell.char}${reset}`;
      })
      .join("")
  );
}

/** Matriks piksel 12×10 logo pelangi Antigravity ("A") */
export const LOGO_AGY_PIXEL_MARK: ReadonlyArray<ReadonlyArray<string | null>> = [
  [null, null, null, null, null, "#f2922e", "#f07236", null, null, null, null, null],
  [null, null, null, null, "#dbb131", "#f6912e", "#f37337", "#f0583b", null, null, null, null],
  [null, null, null, "#9ec345", "#b5b43e", "#e2993d", "#f67a34", "#f86a35", "#ef5442", null, null, null],
  [null, null, null, "#86c64e", "#75b45e", "#cc954d", "#ef7947", "#e16652", "#e14f59", null, null, null],
  [null, null, "#7cc251", "#71c25c", "#5ca98f", "#5c91b3", "#8373b0", "#746fc3", "#995da8", "#9c5b97", null, null],
  [null, null, "#80c654", "#54b881", "#4097de", null, null, "#4a7ee4", "#706ece", "#8f64b4", null, null],
  [null, null, "#61c37d", "#43aeab", null, null, null, null, "#4a80ea", "#6c73d8", null, null],
  [null, "#6dc694", "#62bad5", "#47a8dc", null, null, null, null, "#3d89fb", "#4a81f0", "#6579e1", null],
  [null, "#6bc7a3", "#64b6f6", null, null, null, null, null, null, "#3886fb", "#4881f4", null],
  ["#67b9f4", "#64b6f6", null, null, null, null, null, null, null, null, "#3883f9", "#3d85fc"],
];

export interface PixelLogoCell {
  char: " " | "\u2580" | "\u2584";
  fg?: string;
  bg?: string;
}

/** Pasangkan setiap 2 baris piksel menjadi 1 baris sel terminal half-block (`▀` / `▄`). */
export function buildPixelLogoRows(
  grid: ReadonlyArray<ReadonlyArray<string | null>> = LOGO_AGY_PIXEL_MARK,
): PixelLogoCell[][] {
  const rows: PixelLogoCell[][] = [];
  const width = grid.reduce((max, row) => Math.max(max, row.length), 0);
  for (let r = 0; r < grid.length; r += 2) {
    const topRow = grid[r] ?? [];
    const bottomRow = grid[r + 1] ?? [];
    const cells: PixelLogoCell[] = [];
    for (let c = 0; c < width; c++) {
      const top = topRow[c] ?? null;
      const bottom = bottomRow[c] ?? null;
      if (top && bottom) {
        cells.push({ char: "\u2580", fg: top, bg: bottom });
      } else if (top) {
        cells.push({ char: "\u2580", fg: top });
      } else if (bottom) {
        cells.push({ char: "\u2584", fg: bottom });
      } else {
        cells.push({ char: " " });
      }
    }
    rows.push(cells);
  }
  return rows;
}
