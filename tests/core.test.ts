import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import {
  AGY_FLAG_BADGES,
  AGY_MODE_ACCENT,
  buildAgyAcpArgs,
  buildAgyStreamJsonArgs,
  mapAgyEventToSound,
  parseAgyNdjsonLine,
} from "../src/core/agy-bridge.ts";
import {
  blendHex,
  clampOklchGamut,
  generateSystemNeutralRamp,
  hexToRgb,
  oklchToRgb,
  quantizeTo256Palette,
  rgbToHex,
  rgbToOklch,
  wcagContrast,
} from "../src/core/color-engine.ts";
import {
  ASCII_BORDER_CHARS,
  formatMiniHeader,
  monoSanitize,
} from "../src/core/frontend-modes.ts";
import {
  LAYOUT,
  canFitSidebarAlongsideMain,
  clampSidebarWidth,
  getDialogTopOffset,
  getDialogWidth,
  getPromptHorizontalPadding,
  resolveDiffViewMode,
  shouldAutoShowSidebar,
  shouldRenderRightPaneFullscreen,
} from "../src/core/layout.ts";
import {
  ICONS,
  SPINNER_PRESETS,
  TITLE_SHIMMER_CONSTANTS,
  computeTitleShimmerWeights,
  octantGlyph,
  sampleSpinner,
} from "../src/core/motion.ts";
import {
  INK_PROMPT_BORDER_STYLE,
  INK_SPLIT_BORDER_STYLE,
  LOGO_AGY_COMPACT,
  LOGO_AGY_FULL,
  LOGO_FULL,
  LOGO_OPENCODE_FULL,
  parseLogoLine,
  renderLogoLineAnsi,
} from "../src/core/primitives.ts";
import {
  AGY_OPENCODE_THEME,
  BUILT_IN_THEMES,
  OPENCODE_THEME_V2,
  resolveTheme,
} from "../src/core/tokens.ts";

function assertNoDollarValues(obj: unknown, pathStr: string): void {
  if (!obj || typeof obj !== "object") return;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (typeof v === "string") {
      assert.equal(v.startsWith("$"), false, `Unresolved token at ${pathStr}.${k}: ${v}`);
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      assertNoDollarValues(v, `${pathStr}.${k}`);
    }
  }
}

test("frontend-modes: monoSanitize & formatMiniHeader", () => {
  assert.equal(ASCII_BORDER_CHARS.topLeft, "+");
  const dirty = "→←✱⚙✖✗◈◉⟳·—…↑↓☐☑─│┃";
  assert.equal(/[^\t\n\x20-\x7e]/.test(monoSanitize(dirty)), false);

  const hdr = formatMiniHeader({ width: 40, version: "1.6.4", detail: "/home/dev/agy" });
  assert.equal(hdr.label.includes("agy mini"), true);
  assert.equal(hdr.label.length + hdr.metadata.length <= 40, true);

  const hdrMono = formatMiniHeader({ width: 40, version: "1.6.4", detail: "/home/dev/agy", mono: true });
  assert.equal(hdrMono.label.startsWith("[A] "), true);
  assert.equal(hdrMono.label.length + hdrMono.metadata.length <= 40, true);

  for (const width of [0, 5, 10, 20, 35, 80]) {
    const h = formatMiniHeader({ width, version: "1.6.4", detail: "C:\\Users\\dev\\very\\deep\\project" });
    assert.equal(h.label.length + h.metadata.length <= width, true, `Overflow at width=${width}`);
  }
});

test("agy-bridge: args, accents, NDJSON parser & sound mapping", () => {
  assert.deepEqual(
    buildAgyAcpArgs({ addDirs: ["C:/repo"], agent: "coder", sandbox: true, dangerouslySkipPermissions: true }),
    ["acp", "--stdio", "--add-dir", "C:/repo", "--agent", "coder", "--sandbox", "--dangerously-skip-permissions"],
  );
  assert.deepEqual(
    buildAgyStreamJsonArgs({
      continueRecent: true,
      conversationId: "conv-1",
      mode: "plan",
      model: "gemini-4-neon-high",
      effort: "high",
      agent: "coder",
      project: "demo",
      addDirs: ["C:/repo"],
      sandbox: true,
      dangerouslySkipPermissions: true,
      serverMode: "attach",
    }),
    [
      "-p", "--input-format", "stream-json", "--output-format", "stream-json",
      "--continue", "--conversation", "conv-1", "--mode", "plan",
      "--model", "gemini-4-neon-high", "--effort", "high", "--agent", "coder",
      "--project", "demo", "--add-dir", "C:/repo", "--sandbox",
      "--dangerously-skip-permissions", "--server",
    ],
  );
  assert.equal(buildAgyStreamJsonArgs({ serverMode: "embedded" }).includes("--no-server"), true);
  assert.equal(AGY_MODE_ACCENT.auto.hue, "blue");
  assert.equal(AGY_MODE_ACCENT.plan.hue, "purple");
  assert.equal(AGY_MODE_ACCENT["accept-edits"].hue, "green");
  assert.equal(AGY_FLAG_BADGES.sandbox.hue, "orange");
  assert.equal(AGY_FLAG_BADGES.skipPermissions.hue, "red");

  assert.equal(parseAgyNdjsonLine(""), null);
  assert.equal(parseAgyNdjsonLine("{broken"), null);
  assert.deepEqual(parseAgyNdjsonLine('{"type":"text_delta","text":"hi"}'), { type: "text_delta", text: "hi" });
  assert.deepEqual(parseAgyNdjsonLine('{"type":"reasoning_delta","text":"think"}'), { type: "reasoning_delta", text: "think" });
  assert.deepEqual(parseAgyNdjsonLine('{"type":"tool_start","tool":"edit","target":"a.ts"}'), { type: "tool_start", tool: "edit", target: "a.ts" });
  assert.deepEqual(parseAgyNdjsonLine('{"type":"tool_diff","path":"a.ts","diff":"+1"}'), { type: "tool_diff", path: "a.ts", diff: "+1" });
  assert.deepEqual(parseAgyNdjsonLine('{"type":"permission_request","id":"p1","summary":"run"}'), { type: "permission_request", id: "p1", summary: "run" });
  assert.deepEqual(parseAgyNdjsonLine('{"type":"usage_update","inputTokens":10,"outputTokens":5}'), { type: "usage_update", inputTokens: 10, outputTokens: 5 });
  assert.deepEqual(parseAgyNdjsonLine('{"type":"turn_done"}'), { type: "turn_done" });
  assert.deepEqual(parseAgyNdjsonLine('{"type":"error","message":"boom"}'), { type: "error", message: "boom" });

  assert.equal(mapAgyEventToSound({ type: "turn_done" }), "done");
  assert.equal(mapAgyEventToSound({ type: "permission_request", id: "1", summary: "ok" }), "permission");
  assert.equal(mapAgyEventToSound({ type: "error", message: "e" }), "error");
  assert.equal(mapAgyEventToSound({ type: "text_delta", text: "x" }), null);
});

test("tokens: 35 built-in themes, 6 mode x surface resolutions, override & cycle guard", () => {
  assert.equal(BUILT_IN_THEMES.length, 35);
  assert.equal(OPENCODE_THEME_V2, AGY_OPENCODE_THEME);
  for (const mode of ["dark", "light"] as const) {
    for (const surface of ["root", "dialog", "dialog.footer"] as const) {
      const resolved = resolveTheme(mode, surface);
      assertNoDollarValues(resolved, `${mode}/${surface}`);
      assert.equal(resolved.text.faint, resolved.text.muted);
    }
  }
  const overridden = resolveTheme("dark", "dialog", {
    "@dialog": { background: { base: "#123456" } },
  });
  assert.equal(overridden.background.base, "#123456");

  assert.throws(
    () => resolveTheme("dark", "root", { hue: { accent: "$hue.interactive", interactive: "$hue.accent" } }),
    /Circular/i,
  );
  assert.throws(
    () => resolveTheme("dark", "root", { text: { base: "$text.muted", muted: "$text.base" } }),
    /Circular/i,
  );
});

test("color-engine: OKLCH, WCAG, OKLab 256 & NaN-safe system ramp", () => {
  const accent = hexToRgb("#7699fe");
  const back = oklchToRgb(clampOklchGamut(rgbToOklch(accent)));
  assert.ok(Math.abs(back.r - accent.r) < 0.02);
  assert.ok(wcagContrast(hexToRgb("#ffffff"), hexToRgb("#080808")) > 15);
  assert.equal(blendHex("#000000", "#ffffff", 0), "#000000");
  assert.equal(blendHex("#000000", "#ffffff", 1), "#ffffff");
  assert.equal(typeof quantizeTo256Palette(accent).index, "number");
  assert.equal(rgbToHex(hexToRgb("#fff")), "#ffffff");

  for (const hex of ["#000000", "#ffffff"]) {
    for (const isDark of [true, false]) {
      const ramp = generateSystemNeutralRamp(hexToRgb(hex), isDark);
      for (let i = 1; i <= 12; i++) {
        assert.ok(Number.isFinite(ramp[i].r) && Number.isFinite(ramp[i].g) && Number.isFinite(ramp[i].b));
      }
    }
  }
});

test("primitives: AGY logo geometry, borders & 3/6-char hex ANSI", () => {
  assert.equal(LOGO_FULL, LOGO_AGY_FULL);
  assert.equal(LOGO_AGY_FULL.left.length, 4);
  assert.equal(LOGO_AGY_FULL.right.length, 4);
  for (const r of LOGO_AGY_FULL.left) assert.equal(r.length, 14);
  for (const r of LOGO_AGY_FULL.right) assert.equal(r.length, 10);
  assert.equal(LOGO_AGY_COMPACT.left.length, 4);
  assert.equal(LOGO_OPENCODE_FULL.left.length, 4);
  assert.equal(INK_SPLIT_BORDER_STYLE.left, "\u2503");
  assert.equal(INK_SPLIT_BORDER_STYLE.right, "\u2503");
  assert.equal(INK_PROMPT_BORDER_STYLE.bottomLeft, "\u2579");
  assert.equal(parseLogoLine("_^~█").length, 4);
  assert.equal(renderLogoLineAnsi("█", "#fff", "#000").includes("38;2;255;255;255m"), true);
  assert.equal(renderLogoLineAnsi("█", "#7699fe", "#141414").includes("38;2;118;153;254m"), true);
});

test("layout: constants, breakpoints & clamping", () => {
  assert.equal(LAYOUT.Z_INDEX.TOAST, 2600);
  assert.equal(LAYOUT.Z_INDEX.DIALOG, 3000);
  assert.equal(LAYOUT.Z_INDEX.MIGRATION_AND_RECONNECT, 10000);
  assert.equal(LAYOUT.PANEL_INLINE_THRESHOLD, 108);
  assert.equal(getPromptHorizontalPadding(43), 1);
  assert.equal(getPromptHorizontalPadding(44), 2);
  assert.equal(getDialogWidth("medium"), 60);
  assert.equal(getDialogWidth("large"), 88);
  assert.equal(getDialogWidth("xlarge"), 116);
  assert.equal(getDialogTopOffset(40, false), 10);
  assert.equal(getDialogTopOffset(40, true), 0);
  assert.equal(canFitSidebarAlongsideMain(106), true);
  assert.equal(canFitSidebarAlongsideMain(105), false);
  assert.equal(clampSidebarWidth(100, 120), 72);
  assert.equal(resolveDiffViewMode(120), "unified");
  assert.equal(resolveDiffViewMode(121), "split");
  assert.equal(shouldAutoShowSidebar(120), false);
  assert.equal(shouldAutoShowSidebar(121), true);
  assert.equal(shouldRenderRightPaneFullscreen(107, true), true);
  assert.equal(shouldRenderRightPaneFullscreen(80, true), true);
  assert.equal(shouldRenderRightPaneFullscreen(108, true), false);
  assert.equal(shouldRenderRightPaneFullscreen(120, true), false);
  assert.equal(shouldRenderRightPaneFullscreen(80, false), false);
});

test("motion: 256 unique octants, 20 presets, adaptive pacing, shimmer & icons", () => {
  const uniq = new Set(Array.from({ length: 256 }, (_, i) => octantGlyph(i)));
  assert.equal(uniq.size, 256);
  assert.equal(Object.keys(SPINNER_PRESETS).length, 20);
  assert.equal(sampleSpinner(SPINNER_PRESETS["seed-settle"], 5000).complete, true);
  assert.equal(typeof sampleSpinner(SPINNER_PRESETS.seed, -100).glyph, "string");
  assert.equal(TITLE_SHIMMER_CONSTANTS.PERIOD_MS, 1200);
  const w0 = computeTitleShimmerWeights(12, 0);
  const w1 = computeTitleShimmerWeights(12, 1200);
  assert.equal(w0.length, 12);
  assert.deepEqual(w0, w1);
  assert.equal(ICONS.onboarding, "\u2b16");
  assert.equal(ICONS.dismiss, "\u2715");
  assert.equal(ICONS.reducedMotionEllipsis, "\u22ef");
});

test("preview.mjs: 35 width x mode matrix", () => {
  const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "");
  const widths = [24, 38, 44, 50, 80, 120, 140];
  const combos: Array<[string, string[]]> = [
    ["dark-auto", ["--static", "--mode=auto"]],
    ["dark-plan", ["--static", "--mode=plan"]],
    ["dark-accept", ["--static", "--mode=accept-edits"]],
    ["light-auto", ["--static", "--light", "--mode=auto"]],
    ["mono-auto", ["--static", "--mono", "--mode=auto"]],
  ];
  for (const w of widths) {
    for (const [label, flags] of combos) {
      const out = execFileSync(process.execPath, ["preview.mjs", ...flags], {
        env: { ...process.env, COLUMNS: String(w) },
        encoding: "utf8",
      });
      const stripped = stripAnsi(out);
      for (const line of stripped.split(/\r?\n/)) {
        assert.equal([...line].length <= w, true, `Overflow ${label}@${w}: ${line}`);
      }
      if (w === 140) assert.equal(stripped.includes("(split diff)"), true);
      if (w === 80) assert.equal(stripped.includes("(unified diff)"), true);
      if (label === "mono-auto") {
        assert.equal(/\x1b\[/.test(out), false);
        assert.equal(/[^\t\r\n\x20-\x7e]/.test(stripped), false);
      }
      if (label === "dark-plan" && w === 80) {
        assert.equal(out.includes("163;131;226"), true);
      }
      if (label === "dark-accept" && w === 80) {
        assert.equal(out.includes("158;231;122"), true);
      }
    }
  }
});
