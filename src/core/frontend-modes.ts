// frontend-modes.ts
// Rekonstruksi akurat dari chunk-rajqhhqx.js & chunk-mkbv2mrg.js

export type ScreenMode = "alt-screen" | "split-footer" | "main-screen";

export interface RendererBootstrapConfig {
  screenMode: ScreenMode;
  footerHeight?: number;
  externalOutputMode?: "capture-stdout" | "passthrough";
  consoleMode?: "enabled" | "disabled";
  clearOnShutdown: boolean;
  mono: boolean;
}

export const FULLSCREEN_RENDERER_CONFIG: RendererBootstrapConfig = {
  screenMode: "alt-screen",
  clearOnShutdown: true,
  mono: false,
};

export const MINI_SPLIT_FOOTER_CONFIG: RendererBootstrapConfig = {
  screenMode: "split-footer",
  footerHeight: 4, // var De = 4 di chunk-rajqhhqx.js
  externalOutputMode: "capture-stdout",
  consoleMode: "disabled",
  clearOnShutdown: false,
  mono: false,
};

/** Border karakter pure-ASCII dari chunk-mkbv2mrg.js (var A) */
export const ASCII_BORDER_CHARS = {
  topLeft: "+",
  topRight: "+",
  bottomLeft: "+",
  bottomRight: "+",
  horizontal: "-",
  vertical: "|",
  topT: "+",
  bottomT: "+",
  leftT: "+",
  rightT: "+",
  cross: "+",
} as const;

/** Tabel transliterasi simbol prefix & tipografi Unicode -> 7-bit ASCII (var R & O) */
const PREFIX_ASCII_MAP: Record<number, string> = {
  0x2192: "->", // →
  0x2190: "<-", // ←
  0x2731: "*",  // ✱
  0x2699: "*",  // ⚙
  0x2716: "!",  // ✖
  0x2717: "!",  // ✗
  0x25c8: "*",  // ◈
  0x25c9: "*",  // ◉
  0x27f3: "*",  // ⟳
};

const GENERAL_ASCII_MAP: Record<number, string> = {
  ...PREFIX_ASCII_MAP,
  0x00a0: " ",    // NBSP
  0x00b7: "-",    // ·
  0x00d7: "x",    // ×
  0x2010: "-",    // ‐
  0x2011: "-",    // ‑
  0x2012: "-",    // ‒
  0x2013: "-",    // –
  0x2014: "--",   // —
  0x2018: "'",    // ‘
  0x2019: "'",    // ’
  0x201c: '"',    // “
  0x201d: '"',    // ”
  0x2022: "*",    // •
  0x2026: "...",  // …
  0x2191: "up",   // ↑
  0x2193: "down", // ↓
  0x2610: "[ ]",  // ☐
  0x2611: "[x]",  // ☑
  0x2713: "OK",   // ✓
  0x2500: "-",    // ─
  0x2502: "|",    // │
  0x2503: "|",    // ┃
};

/** Sanitasi string arbitrer agar aman di mode mono 7-bit ASCII */
export function monoSanitize(input: string): string {
  return input.replace(/[^\t\n\x20-\x7e]/gu, (ch) => {
    const cp = ch.codePointAt(0);
    return (cp !== undefined ? GENERAL_ASCII_MAP[cp] : undefined) ?? "?";
  });
}

/** Format judul/metadata header Mini CLI yang adaptif terhadap lebar terminal (P4 di chunk-mkbv2mrg.js) */
export function formatMiniHeader(opts: {
  width: number;
  brand?: string;
  version?: string;
  detail?: string;
  mono?: boolean;
}): { label: string; metadata: string } {
  const rawBrand = opts.brand ?? "agy mini";
  const rawDetail = opts.detail ?? "";
  const rawVersion = opts.version ?? "";
  const brand = opts.mono ? monoSanitize(rawBrand) : rawBrand;
  const detail = opts.mono ? monoSanitize(rawDetail) : rawDetail;
  const version = opts.mono ? monoSanitize(rawVersion) : rawVersion;
  const parts = detail.split(/[/\\]/).filter(Boolean);
  const tail = parts.at(-1) ?? detail;
  const sep = opts.mono ? " - " : " \u00b7 ";
  const ellipsis = opts.mono ? "..." : "\u2026";
  const slash = detail.includes("\\") ? "\\" : "/";

  const shortenedPaths = parts
    .slice(1)
    .map((_, idx) => `${ellipsis}${slash}${parts.slice(idx + 1).join(slash)}`)
    .reverse()
    .filter((p) => p.length < detail.length);

  let state = {
    label: brand.slice(0, Math.max(0, opts.width)),
    version: "",
    path: "",
    metadata: "",
  };

  const candidates: Array<Partial<typeof state>> = [
    { label: `${opts.mono ? "[A]" : "\u25aa"} ${brand}` },
    ...(tail ? [{ path: tail }] : []),
    ...(version ? [{ version }] : []),
    ...shortenedPaths.concat(detail ? [detail] : []).map((path) => ({ path })),
  ];

  for (const patch of candidates) {
    const next = { ...state, ...patch };
    const metadata =
      (next.version ? ` v${next.version}` : "") + (next.path ? `${sep}${next.path}` : "");
    if (next.label.length + metadata.length > opts.width) break;
    state = { ...next, metadata };
  }

  return { label: state.label, metadata: state.metadata };
}
