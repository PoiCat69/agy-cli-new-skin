// text-width.ts
// Grapheme-cluster-aware terminal display width & clipping utilities matching Ink v8 (`string-width`).
// Handles ASCII fast-path, astral 1-cell glyphs, East Asian wide/fullwidth, RGI emoji, ZWJ sequences,
// skin-tone modifiers, flags, variation selectors (VS16), and zero-width combining marks.

const segmenter = new Intl.Segmenter();

const ANSI_ESCAPE_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const PRINTABLE_ASCII_RE = /^[\x20-\x7e]*$/;
const VISIBLE_CHAR_RE =
  /[^\p{Default_Ignorable_Code_Point}\p{Control}\p{Format}\p{Nonspacing_Mark}\p{Enclosing_Mark}\p{Surrogate}]/u;
const SPACING_MARK_RE = /\p{Spacing_Mark}/u;
// Use RegExp constructor for `/v` Unicode Sets (`\p{RGI_Emoji}`) so TypeScript ES2023 target compiles cleanly on Node 24+.
const RGI_EMOJI_RE = new RegExp("^\\p{RGI_Emoji}$", "v");
const UNQUALIFIED_KEYCAP_RE = /^[\d#*]\u20E3$/;
const EXTENDED_PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/gu;

/** Strip CSI and OSC ANSI escape sequences from terminal output. */
export function stripAnsiEscapes(text: string): string {
  if (!text.includes("\x1b")) return text;
  return text.replace(ANSI_ESCAPE_RE, "");
}

function isEastAsianWide(cp: number): boolean {
  return (
    cp >= 0x1100 &&
    (cp <= 0x115f ||
      cp === 0x2329 ||
      cp === 0x232a ||
      (cp >= 0x2e80 && cp <= 0x303e) ||
      (cp >= 0x3040 && cp <= 0x3247 && cp !== 0x303f) ||
      (cp >= 0x3250 && cp <= 0x4dbf) ||
      (cp >= 0x4e00 && cp <= 0xa4c6) ||
      (cp >= 0xa960 && cp <= 0xa97c) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe10 && cp <= 0xfe19) ||
      (cp >= 0xfe30 && cp <= 0xfe6b) ||
      (cp >= 0xff01 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x16fe0 && cp <= 0x16fe4) ||
      (cp >= 0x17000 && cp <= 0x187f7) ||
      (cp >= 0x18800 && cp <= 0x18cd5) ||
      (cp >= 0x18d00 && cp <= 0x18d08) ||
      (cp >= 0x1aff0 && cp <= 0x1aff3) ||
      (cp >= 0x1aff5 && cp <= 0x1affb) ||
      (cp >= 0x1affd && cp <= 0x1affe) ||
      (cp >= 0x1b000 && cp <= 0x1b122) ||
      (cp >= 0x1b132 && cp <= 0x1b167) ||
      (cp >= 0x1b170 && cp <= 0x1b2fb) ||
      (cp >= 0x1f200 && cp <= 0x1f202) ||
      (cp >= 0x1f210 && cp <= 0x1f23b) ||
      (cp >= 0x1f240 && cp <= 0x1f248) ||
      (cp >= 0x1f250 && cp <= 0x1f251) ||
      (cp >= 0x20000 && cp <= 0x3fffd))
  );
}

function isDoubleWidthNonRgiEmoji(segment: string): boolean {
  if (segment.length > 50) return false;
  if (UNQUALIFIED_KEYCAP_RE.test(segment)) return true;
  if (segment.includes("\u200d")) {
    const matches = segment.match(EXTENDED_PICTOGRAPHIC_RE);
    return matches !== null && matches.length >= 2;
  }
  return false;
}

/** Terminal cell width of a single grapheme cluster segment. */
export function graphemeDisplayWidth(segment: string): number {
  const visIdx = segment.search(VISIBLE_CHAR_RE);
  if (visIdx === -1) return 0;
  if (RGI_EMOJI_RE.test(segment) || isDoubleWidthNonRgiEmoji(segment)) {
    return 2;
  }
  const visible = visIdx === 0 ? segment : segment.slice(visIdx);
  const cp = visible.codePointAt(0) ?? 0;
  let width = isEastAsianWide(cp) ? 2 : 1;

  let first = true;
  for (const ch of visible) {
    if (first) {
      first = false;
      continue;
    }
    if (SPACING_MARK_RE.test(ch) || (ch >= "\uff00" && ch <= "\uffef")) {
      const c = ch.codePointAt(0) ?? 0;
      width += isEastAsianWide(c) ? 2 : 1;
    }
  }
  return width;
}

/** Compute terminal display width (in cells) of a string, ignoring ANSI escape sequences. */
export function displayWidth(input: string): number {
  if (!input) return 0;
  const clean = input.includes("\x1b") ? stripAnsiEscapes(input) : input;
  if (!clean) return 0;
  if (PRINTABLE_ASCII_RE.test(clean)) return clean.length;

  let width = 0;
  for (const { segment } of segmenter.segment(clean)) {
    width += graphemeDisplayWidth(segment);
  }
  return width;
}

/**
 * Truncate text safely to `maxCols` display cells along grapheme boundaries (never splitting
 * ZWJ emoji, skin-tone modifiers, or surrogate pairs).
 */
export function fitDisplayWidth(text: string, maxCols: number, ellipsis = "~"): string {
  if (maxCols <= 0) return "";
  if (displayWidth(text) <= maxCols) return text;
  const ellWidth = displayWidth(ellipsis);
  if (maxCols <= ellWidth) {
    let out = "";
    let w = 0;
    for (const { segment } of segmenter.segment(text)) {
      const sw = graphemeDisplayWidth(segment);
      if (w + sw > maxCols) break;
      out += segment;
      w += sw;
    }
    return out || ellipsis.slice(0, maxCols);
  }

  let out = "";
  let w = 0;
  const limit = maxCols - ellWidth;
  for (const { segment } of segmenter.segment(text)) {
    const sw = graphemeDisplayWidth(segment);
    if (w + sw > limit) break;
    out += segment;
    w += sw;
  }
  return `${out}${ellipsis}`;
}

/** Pad `text` on the right with spaces to reach `targetCols` terminal display cells. */
export function padRightDisplayWidth(text: string, targetCols: number): string {
  const len = displayWidth(text);
  return len < targetCols ? text + " ".repeat(targetCols - len) : text;
}
