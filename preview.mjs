// preview.mjs — Standalone Zero-Dependency AGY CLI (OpenCode-Style) Skin Preview (Node.js ESM)
// Jalankan: node preview.mjs [--light] [--mono] [--static] [--mode=auto|plan|accept-edits]

const args = process.argv.slice(2);
const flagSet = new Set(args);
const isLight = flagSet.has("--light");
const isMono = flagSet.has("--mono");
const isStatic = flagSet.has("--static");

const modeArg = args.find((a) => a.startsWith("--mode="))?.slice("--mode=".length);
const agyMode = modeArg === "plan" || modeArg === "accept-edits" ? modeArg : "auto";

const MODE_ACCENTS = {
  auto: isLight ? "#6c8ffe" : "#7699fe",           // blue
  plan: isLight ? "#9d78df" : "#a383e2",           // purple
  "accept-edits": isLight ? "#62ec62" : "#9ee77a", // green
};

// 1. Subset Resolved Tokens dari agy-opencode (identik opencode v2 zr)
const theme = isLight
  ? {
      bgBase: "#ffffff",
      bgRaised: "#f2f2f2",
      bgRaisedHigh: "#eeeeee",
      bgDialog: "#fafafa",
      textBase: "#101010",
      textMuted: "#808080",
      accent: MODE_ACCENTS[agyMode],
      success: "#62ec62",
      warning: "#d68c27",
      error: "#ec6262",
      diffAddBg: "#d5e5d5",
      diffAddFg: "#1e725c",
    }
  : {
      bgBase: "#080808",
      bgRaised: "#141414",
      bgRaisedHigh: "#202020",
      bgDialog: "#141414",
      textBase: "#ffffff",
      textMuted: "#808080",
      accent: MODE_ACCENTS[agyMode],
      success: "#9ee77a",
      warning: "#f5a742",
      error: "#ef6c6c",
      diffAddBg: "#20303b",
      diffAddFg: "#4fd6be",
    };

const rgb = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const fg = (hex, s) => {
  if (isMono) return s;
  const [r, g, b] = rgb(hex);
  return `\x1b[38;2;${r};${g};${b}m${s}\x1b[0m`;
};
const bg = (hex, s) => {
  if (isMono) return s;
  const [r, g, b] = rgb(hex);
  return `\x1b[48;2;${r};${g};${b}m${s}\x1b[0m`;
};
const paint = (fgHex, bgHex, s) => {
  if (isMono) return s;
  const [fr, fg_, fb] = rgb(fgHex);
  const [br, bg_, bb] = rgb(bgHex);
  return `\x1b[38;2;${fr};${fg_};${fb};48;2;${br};${bg_};${bb}m${s}\x1b[0m`;
};

// 2. Rainbow pixel-art Antigravity ("A") logo mark (12x10 pixels -> 12x5 half-block rows)
const LOGO_AGY_PIXEL_MARK = [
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

function renderPixelLogoRows() {
  const out = [];
  for (let r = 0; r < LOGO_AGY_PIXEL_MARK.length; r += 2) {
    const topRow = LOGO_AGY_PIXEL_MARK[r] ?? [];
    const bottomRow = LOGO_AGY_PIXEL_MARK[r + 1] ?? [];
    let line = "";
    for (let c = 0; c < 12; c++) {
      const top = topRow[c] ?? null;
      const bottom = bottomRow[c] ?? null;
      if (top && bottom) {
        line += paint(top, bottom, "\u2580");
      } else if (top) {
        line += paint(top, theme.bgBase, "\u2580");
      } else if (bottom) {
        line += paint(bottom, theme.bgBase, "\u2584");
      } else {
        line += bg(theme.bgBase, " ");
      }
    }
    out.push(line);
  }
  return out;
}

// 3. Octant Spinner (block-soft-slide + fallback ASCII)
const SLIDE_FRAMES = isMono
  ? ["-", "\\", "|", "/"]
  : ["\u{1FBE6}", "\u{1FBE6}", "\u{1FBE6}", "\u{1FBE6}", "\u{1FBE6}", "\u{1FBE7}", "\u{1FBE7}", "\u{1FBE7}", "\u{1FBE7}", "\u{1FBE7}"];
const SLIDE_LEVELS = [0.55, 0.85, 1, 0.85, 0.55, 0.55, 0.85, 1, 0.85, 0.55];

function blendHex(bgHex, fgHex, t) {
  const [br, bg_, bb] = rgb(bgHex);
  const [fr, fg_, fb] = rgb(fgHex);
  const mix = (a, b) => Math.round(a + (b - a) * t).toString(16).padStart(2, "0");
  return `#${mix(br, fr)}${mix(bg_, fg_)}${mix(bb, fb)}`;
}

function fitText(text, maxWidth) {
  if (maxWidth <= 0) return "";
  if (text.length <= maxWidth) return text;
  if (maxWidth <= 3) return text.slice(0, maxWidth);
  return text.slice(0, maxWidth - 3) + "...";
}

function renderFrame(tick) {
  const rawCols = Math.max(20, process.stdout.columns || Number(process.env.COLUMNS) || 80);
  const frameCols = Math.min(rawCols, 96);
  const marginX = rawCols < 44 ? 2 : 6;
  const promptW = Math.min(75, Math.max(16, frameCols - marginX));
  const padX = rawCols < 44 ? 1 : 2;
  const innerW = Math.max(8, promptW - 1 - padX * 2); // left-only border (┃) seperti chunk-kd7kaknr.js
  const indent = " ".repeat(Math.max(0, Math.floor((frameCols - promptW) / 2)));

  const lines = [];
  lines.push("");

  // Logo Antigravity ("A" rainbow pixel mark: 12 cols x 5 rows; compact jika < 14 atau --mono)
  if (isMono) {
    const label = fitText("[A] AGY CLI (mono)", rawCols);
    const logoIndent = " ".repeat(Math.max(0, Math.floor((frameCols - label.length) / 2)));
    lines.push(logoIndent + label);
  } else if (rawCols < 14) {
    const label = fitText("\u25aa AGY", rawCols);
    const logoIndent = " ".repeat(Math.max(0, Math.floor((frameCols - label.length) / 2)));
    lines.push(logoIndent + fg(theme.textBase, label));
  } else {
    const logoIndent = " ".repeat(Math.max(0, Math.floor((frameCols - 12) / 2)));
    for (const row of renderPixelLogoRows()) {
      lines.push(logoIndent + row);
    }
  }
  lines.push("");

  // Toast preview (zIndex: 2600, SplitBorder kiri+kanan, background.raised.high)
  const toastBar = isMono ? "|" : "\u2503";
  const maxToastInner = Math.max(6, Math.min(58, promptW - 2));
  const toastRaw = ` ${isMono ? "OK" : "\u2713"} Theme loaded: agy-opencode (${isLight ? "light" : "dark"}) ${isMono ? "-" : "\u00b7"} agy v1.6.4 `;
  const toastText = fitText(toastRaw, maxToastInner);
  const toastTotalW = toastText.length + 2;
  lines.push(
    indent +
      " ".repeat(Math.max(0, promptW - toastTotalW)) +
      paint(theme.success, theme.bgRaisedHigh, toastBar) +
      paint(theme.textBase, theme.bgRaisedHigh, toastText) +
      paint(theme.success, theme.bgRaisedHigh, toastBar),
  );
  lines.push("");

  // Prompt Box: border kiri-saja (┃) warna mode AGY + permukaan raised + Half-Block Optical Cap (╹ + ▀)
  const vBar = isMono ? "|" : "\u2503";
  const capLeft = isMono ? "+" : "\u2579";
  const capFill = isMono ? "-" : "\u2580";
  const pad = " ".repeat(padX);
  const promptText = fitText("Ask AGY anything... (try /model, /effort, /mode, or @file)", innerW).padEnd(innerW, " ");
  const blankInner = " ".repeat(innerW);

  lines.push(
    indent +
      paint(theme.accent, theme.bgRaised, vBar) +
      paint(theme.textMuted, theme.bgRaised, `${pad}${promptText}${pad}`),
  );
  lines.push(
    indent +
      paint(theme.accent, theme.bgRaised, vBar) +
      paint(theme.textBase, theme.bgRaised, `${pad}${blankInner}${pad}`),
  );
  lines.push(
    indent +
      paint(theme.accent, theme.bgBase, capLeft) +
      paint(theme.bgRaised, theme.bgBase, capFill.repeat(promptW - 1)),
  );

  // Prompt Footer (pengukuran lebar eksak tanpa overflow pada terminal sempit)
  const sep = isMono ? "-" : "\u00b7";
  const idx = tick % SLIDE_FRAMES.length;
  const spinChar = SLIDE_FRAMES[idx];
  const spinColor = blendHex(theme.bgBase, theme.accent, SLIDE_LEVELS[idx % SLIDE_LEVELS.length]);
  const spinner = fg(spinColor, spinChar);
  const leftAgent = agyMode;
  const leftModel = ` ${sep} Gemini Neon ${sep} high`;
  const rightPlain = `tab mode ${sep} ctrl+p commands`;
  const footerBudget = Math.max(8, promptW - 1);
  const fullLeftWidth = 1 + 1 + leftAgent.length + leftModel.length; // spinner selalu 1 sel terminal (walau UTF-16 surrogate pair length === 2)

  let footerContent;
  if (fullLeftWidth + 2 + rightPlain.length <= footerBudget) {
    const gap = footerBudget - fullLeftWidth - rightPlain.length;
    footerContent =
      `${spinner} ${fg(theme.textBase, leftAgent)}${fg(theme.textMuted, leftModel)}` +
      " ".repeat(gap) +
      fg(theme.textMuted, rightPlain);
  } else {
    const fittedModel = fitText(leftModel, Math.max(0, footerBudget - 2 - leftAgent.length));
    footerContent = `${spinner} ${fg(theme.textBase, fitText(leftAgent, Math.max(1, footerBudget - 2)))}${fg(theme.textMuted, fittedModel)}`;
  }
  lines.push(`${indent} ${footerContent}`);
  lines.push("");

  // Diff & Tool Pill Preview (menggunakan rawCols > 120 agar breakpoint split diff benar-benar aktif)
  const diffMode = rawCols > 120 ? "split" : "unified";
  const toolPrefix = isMono ? "<- Edit" : "\u2190 Edit";
  const toolHeader = fitText(`${toolPrefix} src/agy-bridge.ts (${diffMode} diff)`, promptW);
  lines.push(
    `${indent}${fg(theme.textMuted, toolPrefix)}${fg(theme.textBase, toolHeader.slice(toolPrefix.length))}`,
  );
  if (diffMode === "split") {
    const colW = Math.floor((promptW - 1) / 2);
    const leftCol = fitText(" - 14  mode: 'plan', effort: 'medium'", colW).padEnd(colW, " ");
    const rightCol = fitText(` + 14  mode: '${agyMode}', effort: 'high'`, promptW - colW - 1).padEnd(promptW - colW - 1, " ");
    lines.push(
      indent +
        paint(theme.error, theme.bgRaised, leftCol) +
        paint(theme.textMuted, theme.bgBase, isMono ? "|" : "\u2502") +
        paint(theme.diffAddFg, theme.diffAddBg, rightCol),
    );
  } else {
    const diffLine = fitText(` + 14  mode: '${agyMode}', effort: 'high' // agy acp --stdio`, promptW).padEnd(promptW, " ");
    lines.push(`${indent}${paint(theme.diffAddFg, theme.diffAddBg, diffLine)}`);
  }
  lines.push("");

  return lines.join("\n");
}

if (isStatic) {
  process.stdout.write(renderFrame(2) + "\n");
} else {
  let tick = 0;
  process.stdout.write("\x1b[?25l");
  const draw = () => {
    process.stdout.write("\x1b[H\x1b[2J" + renderFrame(tick++));
  };
  draw();
  const timer = setInterval(draw, 100);
  process.stdout.on("resize", draw);
  const cleanup = () => {
    clearInterval(timer);
    process.stdout.off("resize", draw);
    process.stdout.write("\x1b[?25h\n");
    process.exit(0);
  };
  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
}
