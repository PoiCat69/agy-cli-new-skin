// markdown-parser.ts
// Parser Markdown (heading, code block, syntax highlighting, grid table, blockquote, list, hr, inline links)
// untuk editorial rendering di terminal dengan dukungan penuh mode --mono.

import { monoSanitize } from "./frontend-modes.ts";
import { displayWidth, fitDisplayWidth, padRightDisplayWidth } from "./text-width.ts";

export type InlineSegment =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "link"; label: string; url: string }
  | { kind: "math"; text: string };

const MATH_FUNCTIONS = new Set([
  "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan",
  "sinh", "cosh", "tanh", "log", "ln", "exp", "lim", "max", "min",
  "sup", "inf", "det", "dim", "ker", "gcd", "lcm", "mod", "arg", "deg",
]);

const BLACKBOARD_MAP: Record<string, string> = {
  C: "\u2102", N: "\u2115", Q: "\u211a", R: "\u211d", Z: "\u2124",
};

const LATEX_SYMBOLS: Record<string, string> = {
  alpha: "\u03b1", beta: "\u03b2", gamma: "\u03b3", delta: "\u03b4", epsilon: "\u03b5",
  varepsilon: "\u03b5", zeta: "\u03b6", eta: "\u03b7", theta: "\u03b8", iota: "\u03b9",
  kappa: "\u03ba", lambda: "\u03bb", mu: "\u03bc", nu: "\u03bd", xi: "\u03be",
  pi: "\u03c0", rho: "\u03c1", sigma: "\u03c3", tau: "\u03c4", upsilon: "\u03c5",
  phi: "\u03c6", varphi: "\u03c6", chi: "\u03c7", psi: "\u03c8", omega: "\u03c9",
  Gamma: "\u0393", Delta: "\u0394", Theta: "\u0398", Lambda: "\u039b", Xi: "\u039e",
  Pi: "\u03a0", Sigma: "\u03a3", Phi: "\u03a6", Psi: "\u03a8", Omega: "\u03a9",
  infty: "\u221e", pm: "\u00b1", mp: "\u2213", times: "\u00d7", cdot: "\u00b7",
  div: "\u00f7", neq: "\u2260", ne: "\u2260", leq: "\u2264", le: "\u2264",
  geq: "\u2265", ge: "\u2265", approx: "\u2248", equiv: "\u2261", sim: "\u223c",
  sum: "\u2211", prod: "\u220f", int: "\u222b", partial: "\u2202", nabla: "\u2207",
  sqrt: "\u221a", forall: "\u2200", exists: "\u2203", in: "\u2208", notin: "\u2209",
  subset: "\u2282", subseteq: "\u2286", cup: "\u222a", cap: "\u2229", emptyset: "\u2205",
  to: "\u2192", rightarrow: "\u2192", leftarrow: "\u2190", Rightarrow: "\u21d2",
  Leftarrow: "\u21d0", Leftrightarrow: "\u21d4", iff: "\u21d4", mapsto: "\u21a6",
  land: "\u2227", lor: "\u2228", lnot: "\u00ac", neg: "\u00ac", dots: "\u2026",
  ldots: "\u2026", cdots: "\u22ef", degree: "\u00b0", prop: "\u221d", propto: "\u221d",
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  "0": "\u2070", "1": "\u00b9", "2": "\u00b2", "3": "\u00b3", "4": "\u2074",
  "5": "\u2075", "6": "\u2076", "7": "\u2077", "8": "\u2078", "9": "\u2079",
  "+": "\u207a", "-": "\u207b", "=": "\u207c", "(": "\u207d", ")": "\u207e",
  n: "\u207f", i: "\u2071",
};

const SUBSCRIPT_MAP: Record<string, string> = {
  "0": "\u2080", "1": "\u2081", "2": "\u2082", "3": "\u2083", "4": "\u2084",
  "5": "\u2085", "6": "\u2086", "7": "\u2087", "8": "\u2088", "9": "\u2089",
  "+": "\u208a", "-": "\u208b", "=": "\u208c", "(": "\u208d", ")": "\u208e",
  a: "\u2090", e: "\u2091", i: "\u1d62", j: "\u2c7c", k: "\u2096",
  m: "\u2098", n: "\u2099", o: "\u2092", p: "\u209a", r: "\u1d63",
  s: "\u209b", t: "\u209c", u: "\u1d64", v: "\u1d65", x: "\u2093",
};

/**
 * Render LaTeX math expressions to crisp Unicode terminal typography (FR-08).
 * Returns clean 7-bit ASCII when `mono` is true.
 */
export function renderUnicodeMath(expr: string, mono = false): string {
  let out = expr.trim();
  if (!out) return "";

  const protectedTexts: string[] = [];
  const stashText = (body: string) => {
    const idx = protectedTexts.length;
    protectedTexts.push(body);
    return `\u0000TXT${idx}\u0000`;
  };
  const restoreProtected = (s: string) =>
    s
      .replace(/\u0000TXT(\d+)\u0000/g, (_m, i: string) => protectedTexts[Number(i)] ?? "")
      .replace(/\u0000US\u0000/g, "_")
      .replace(/\u0000LB\u0000/g, "{")
      .replace(/\u0000RB\u0000/g, "}");

  // Protect literal text commands & escaped punctuation before structural passes
  out = out
    .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^{}]+)\}/g, (_m, b: string) => stashText(b))
    .replace(/\\_/g, "\u0000US\u0000")
    .replace(/\\\{/g, "\u0000LB\u0000")
    .replace(/\\\}/g, "\u0000RB\u0000")
    .replace(/\\([$%&#])/g, "$1");

  if (mono) {
    for (let pass = 0; pass < 4; pass++) {
      const next = out
        .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
        .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, "root($1, $2)")
        .replace(/\\sqrt\{([^{}]+)\}/g, "sqrt($1)")
        .replace(/\\mathbb\{([^{}]+)\}/g, "$1")
        .replace(/\\(?:left|right)([()[\]|.]|\u0000LB\u0000|\u0000RB\u0000)/g, "$1");
      if (next === out) break;
      out = next;
    }
    out = out
      .replace(/\\[,;:!]/g, " ")
      .replace(/\\quad\b|\\qquad\b/g, "  ")
      .replace(/\\([A-Za-z]+)/g, "$1")
      .replace(/[{}]/g, "");
    return monoSanitize(restoreProtected(out)).replace(/\s+/g, " ").trim();
  }

  const mapScript = (s: string, table: Record<string, string>, fallbackPrefix: string): string => {
    const chars = [...s];
    if (chars.every((c) => table[c] !== undefined)) {
      return chars.map((c) => table[c]).join("");
    }
    return chars.length === 1 ? `${fallbackPrefix}${s}` : `${fallbackPrefix}(${s})`;
  };

  // Fractions, roots, blackboard bold & delimiters (iterate to handle nested expressions cleanly)
  for (let pass = 0; pass < 4; pass++) {
    const next = out
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
      .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, (_m, deg: string, body: string) => {
        const d = deg.trim();
        if (d === "3") return `\u221b(${body})`;
        if (d === "4") return `\u221c(${body})`;
        return `${mapScript(d, SUPERSCRIPT_MAP, "^")}\u221a(${body})`;
      })
      .replace(/\\sqrt\{([^{}]+)\}/g, "\u221a($1)")
      .replace(/\\mathbb\{([A-Za-z]+)\}/g, (_m, sym: string) => BLACKBOARD_MAP[sym] ?? sym)
      .replace(/\\(?:left|right)([()[\]|.]|\u0000LB\u0000|\u0000RB\u0000)/g, "$1");
    if (next === out) break;
    out = next;
  }

  // Named LaTeX symbols, math functions & spacing commands
  out = out
    .replace(/\\[,;:!]/g, " ")
    .replace(/\\quad\b|\\qquad\b/g, "  ")
    .replace(/\\([A-Za-z]+)/g, (match, name: string) => {
      if (LATEX_SYMBOLS[name] !== undefined) return LATEX_SYMBOLS[name];
      if (MATH_FUNCTIONS.has(name)) return name;
      return match;
    });

  // Superscripts `^{...}` / `^x` and subscripts `_{...}` / `_x` (boundary-guarded so snake_case isn't corrupted)
  out = out
    .replace(/\^\{([^{}]+)\}/g, (_m, body: string) => mapScript(body, SUPERSCRIPT_MAP, "^"))
    .replace(/\^([0-9ni+\-])(?![A-Za-z])/g, (_m, c: string) => SUPERSCRIPT_MAP[c] ?? `^${c}`)
    .replace(/_\{([^{}]+)\}/g, (_m, body: string) => mapScript(body, SUBSCRIPT_MAP, "_"))
    .replace(/_([0-9a-z+\-])(?![A-Za-z])/g, (_m, c: string) => SUBSCRIPT_MAP[c] ?? `_${c}`);

  return restoreProtected(out).replace(/\s+/g, " ").trim();
}

/**
 * Find the next top-level Mermaid flowchart arrow outside quotes and node bracket delimiters.
 */
function findNextMermaidArrow(
  s: string,
): { index: number; length: number; arrowRaw: string; edgeLabel?: string } | null {
  let inQuote: '"' | "'" | null = null;
  let sq = 0;
  let par = 0;
  let cur = 0;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuote) {
      if (ch === "\\" && i + 1 < s.length) {
        i++;
      } else if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }
    if (ch === "[") { sq++; continue; }
    if (ch === "]" && sq > 0) { sq--; continue; }
    if (ch === "(") { par++; continue; }
    if (ch === ")" && par > 0) { par--; continue; }
    if (ch === "{") { cur++; continue; }
    if (ch === "}" && cur > 0) { cur--; continue; }

    if (sq === 0 && par === 0 && cur === 0) {
      const slice = s.slice(i);
      // Inline-labeled arrows (`A -- yes --> B`, `A -. ok .-> B`, `A == fast ==> B`)
      const inlineSolid = /^(\s*)--\s+([^-\n][^>\n]*?)\s+(-->|---)\s*/.exec(slice);
      if (inlineSolid) {
        return {
          index: i,
          length: inlineSolid[0].length,
          arrowRaw: inlineSolid[3],
          edgeLabel: inlineSolid[2].trim(),
        };
      }
      const inlineDotted = /^(\s*)-\.\s+([^.\n]+?)\s+\.->\s*/.exec(slice);
      if (inlineDotted) {
        return {
          index: i,
          length: inlineDotted[0].length,
          arrowRaw: "-.->",
          edgeLabel: inlineDotted[2].trim(),
        };
      }
      const inlineThick = /^(\s*)==\s+([^=\n]+?)\s+==>\s*/.exec(slice);
      if (inlineThick) {
        return {
          index: i,
          length: inlineThick[0].length,
          arrowRaw: "==>",
          edgeLabel: inlineThick[2].trim(),
        };
      }
      // Standard arrows (`-->`, `-.->`, `==>`, `---`, `--`) with optional `|label|`
      const std = /^(\s*)(-->|-\.->|==>|---|--)\s*(?:\|([^|]+)\|\s*)?/.exec(slice);
      if (std) {
        return {
          index: i,
          length: std[0].length,
          arrowRaw: std[2],
          edgeLabel: std[3]?.trim(),
        };
      }
    }
  }
  return null;
}

/**
 * Render a Mermaid diagram code block (`flowchart`/`graph`/`sequenceDiagram`) into
 * clean terminal diagram lines (FR-08), returning `null` if syntax is unrecognized
 * so callers can safely fall back to syntax-highlighted source.
 */
export function renderMermaidDiagram(
  lines: string[],
  maxWidth: number,
  mono = false,
): string[] | null {
  const cleaned = lines
    .map((l) => l.trim().replace(/;+\s*$/, ""))
    .filter((l) => l && !l.startsWith("%%"));
  if (cleaned.length === 0) return null;
  const header = cleaned[0];
  const safeMax = Math.max(16, maxWidth);
  const clip = (s: string) => fitDisplayWidth(s, safeMax, mono ? "." : "\u2026");

  if (/^(?:flowchart|graph)\b/i.test(header)) {
    const labels = new Map<string, string>();
    const edges: Array<{ from: string; to: string; edgeLabel?: string; arrow: string }> = [];
    const nodeRe =
      /^([A-Za-z0-9_.-]+)\s*(?:\(\((.+)\)\)|\(\[(.+)\]\)|\[\((.+)\)\]|\[\[(.+)\]\]|\{\{(.+)\}\}|\[(.+)\]|\((.+)\)|\{(.+)\}|>(.+)\])?$/;
    const registerNode = (token: string): string => {
      const trimmed = token.trim().replace(/;+\s*$/, "");
      const m = nodeRe.exec(trimmed);
      if (!m) return trimmed;
      const id = m[1];
      const rawLbl = m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6] ?? m[7] ?? m[8] ?? m[9] ?? m[10] ?? "";
      const lbl = rawLbl.trim().replace(/^["']|["']$/g, "").replace(/\\n|<br\s*\/?>/gi, " ").trim();
      if (lbl) labels.set(id, lbl);
      return id;
    };
    for (const line of cleaned.slice(1)) {
      if (/^(?:subgraph|end|classDef|class|style|linkStyle|click|direction)\b/i.test(line)) continue;
      let rest = line;
      let m = findNextMermaidArrow(rest);
      if (!m || m.index === 0) continue;
      let prevId = registerNode(rest.slice(0, m.index));
      while (m) {
        const arrowRaw = m.arrowRaw;
        const edgeLabel = m.edgeLabel;
        rest = rest.slice(m.index + m.length);
        const nextMatch = findNextMermaidArrow(rest);
        const nextNodeRaw = nextMatch ? rest.slice(0, nextMatch.index) : rest;
        const nextId = registerNode(nextNodeRaw);
        const arrow = mono
          ? arrowRaw === "-.->"
            ? "..>"
            : arrowRaw === "==>"
              ? "==>"
              : "-->"
          : arrowRaw === "-.->"
            ? "\u2504\u25b8"
            : arrowRaw === "==>"
              ? "\u2550\u25b8"
              : "\u2500\u25b8";
        if (prevId && nextId) {
          edges.push({ from: prevId, to: nextId, edgeLabel, arrow });
        }
        prevId = nextId;
        m = nextMatch;
      }
    }
    if (edges.length === 0) return null;
    const out: string[] = [];
    for (const e of edges) {
      const fromLabel = labels.get(e.from) ?? e.from;
      const toLabel = labels.get(e.to) ?? e.to;
      const rawLine = e.edgeLabel
        ? `[${fromLabel}] ${e.arrow} (${e.edgeLabel}) ${e.arrow} [${toLabel}]`
        : `[${fromLabel}] ${e.arrow} [${toLabel}]`;
      out.push(clip(mono ? monoSanitize(rawLine) : rawLine));
    }
    return out;
  }

  if (/^sequenceDiagram\b/i.test(header)) {
    const aliases = new Map<string, string>();
    const partRe = /^(?:participant|actor)\s+([A-Za-z0-9_.-]+)(?:\s+as\s+(.+))?$/i;
    const noteRe = /^Note\s+(?:left of|right of|over)\s+([^:]+):\s*(.+)$/i;
    const seqRe =
      /^([A-Za-z0-9_.]+(?:-[A-Za-z0-9_.]+)*)\s*(-->>|->>|-->|->|--x|-x|--\)|-\))([+-]?)\s*([A-Za-z0-9_.]+(?:-[A-Za-z0-9_.]+)*)\s*:\s*(.+)$/;
    const out: string[] = [];
    for (const line of cleaned.slice(1)) {
      const pm = partRe.exec(line);
      if (pm) {
        if (pm[2]) aliases.set(pm[1], pm[2].trim());
        continue;
      }
      const nm = noteRe.exec(line);
      if (nm) {
        const target = nm[1]
          .split(",")
          .map((p) => aliases.get(p.trim()) ?? p.trim())
          .join(", ");
        const rawNote = `  (Note ${target}: ${nm[2].trim()})`;
        out.push(clip(mono ? monoSanitize(rawNote) : rawNote));
        continue;
      }
      const m = seqRe.exec(line);
      if (!m) continue;
      const dashed = m[2].startsWith("--");
      const from = aliases.get(m[1]) ?? m[1];
      const to = aliases.get(m[4]) ?? m[4];
      const arrow = mono ? (dashed ? "..>" : "-->") : dashed ? "\u2504\u25b8" : "\u2500\u25b8";
      const rawLine = `${from} ${arrow} ${to}: ${m[5].trim()}`;
      out.push(clip(mono ? monoSanitize(rawLine) : rawLine));
    }
    return out.length > 0 ? out : null;
  }

  return null;
}

/**
 * Parse inline markdown (`code`, `[label](url)`, `**bold**`, `*italic*`) left-to-right.
 * Handles balanced parentheses inside URLs.
 */
export function parseInlineMarkdown(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let plainBuf = "";
  let i = 0;

  const flushPlain = () => {
    if (plainBuf) {
      segments.push({ kind: "text", text: plainBuf });
      plainBuf = "";
    }
  };

  while (i < text.length) {
    const ch = text[i];

    // Inline code: `...`
    if (ch === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1) {
        flushPlain();
        segments.push({ kind: "code", text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Markdown link: [label](url)
    if (ch === "[") {
      const labelEnd = text.indexOf("]", i + 1);
      if (labelEnd > i + 1 && text[labelEnd + 1] === "(") {
        let depth = 1;
        let p = labelEnd + 2;
        while (p < text.length && depth > 0) {
          if (text[p] === "(") depth += 1;
          else if (text[p] === ")") depth -= 1;
          if (depth > 0) p += 1;
        }
        if (depth === 0) {
          const url = text.slice(labelEnd + 2, p).trim();
          const label = text.slice(i + 1, labelEnd);
          if (url && !/\s/.test(url)) {
            flushPlain();
            segments.push({ kind: "link", label, url });
            i = p + 1;
            continue;
          }
        }
      }
    }

    // Inline display math: $$...$$ (never bridge across separate lines of a paragraph)
    if (ch === "$" && text[i + 1] === "$" && !isEscapedAt(text, i)) {
      const end = findUnescapedDoubleDollar(text, i + 2, true);
      if (end !== -1) {
        const expr = text.slice(i + 2, end).trim();
        if (expr) {
          flushPlain();
          segments.push({ kind: "math", text: expr });
          i = end + 2;
          continue;
        }
      }
    }

    // Inline math: $...$ (strict guard so currency like $5 / $10+foo, shell vars $FOO=$BAR, or escaped \$$ never match)
    if (
      ch === "$" &&
      text[i + 1] !== "$" &&
      text[i + 1] !== " " &&
      text[i + 1] !== undefined &&
      !isEscapedAt(text, i) &&
      (i === 0 || !/[A-Za-z0-9_$]/.test(text[i - 1]))
    ) {
      let end = -1;
      let p = i + 1;
      while (p < text.length) {
        if (text[p] === "\\" && p + 1 < text.length) {
          p += 2;
          continue;
        }
        if (text[p] === "\n") break;
        if (text[p] === "$") {
          if (text[p + 1] !== "$") {
            end = p;
          }
          break;
        }
        p++;
      }
      if (
        end > i + 1 &&
        text[end - 1] !== " " &&
        !/^[A-Za-z0-9_$\\]/.test(text[end + 1] ?? "")
      ) {
        const expr = text.slice(i + 1, end);
        // Reject unbalanced parentheses (prevents `$10+foo ($\alpha = 1$)` matching `$10+foo ($`)
        let parenBal = 0;
        let balanced = true;
        for (const c of expr) {
          if (c === "(") parenBal++;
          else if (c === ")") {
            parenBal--;
            if (parenBal < 0) {
              balanced = false;
              break;
            }
          }
        }
        if (parenBal !== 0) balanced = false;
        const looksLikeMath =
          balanced &&
          /\\[A-Za-z]+|[\^_=+<>]/.test(expr) &&
          !/^\d+(?:[.,]\d+)?$/.test(expr);
        if (looksLikeMath) {
          flushPlain();
          segments.push({ kind: "math", text: expr });
          i = end + 1;
          continue;
        }
      }
    }

    // Bold: **...**
    if (ch === "*" && text[i + 1] === "*") {
      const end = text.indexOf("**", i + 2);
      if (end > i + 2) {
        flushPlain();
        segments.push({ kind: "bold", text: text.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    // Italic: *...*
    if (ch === "*" && text[i + 1] !== " " && text[i + 1] !== undefined) {
      const end = text.indexOf("*", i + 1);
      if (end > i + 1 && text[end - 1] !== " ") {
        flushPlain();
        segments.push({ kind: "italic", text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    plainBuf += ch;
    i += 1;
  }

  flushPlain();
  return segments;
}

/**
 * Format a clickable OSC 8 terminal hyperlink (strips control chars from URL).
 * In `--mono` mode returns pure 7-bit ASCII `label (url)` with zero escape sequences.
 */
export function formatOsc8Link(label: string, url: string, mono = false): string {
  const safeUrl = url.replace(/[\x00-\x1f\x7f]/g, "");
  if (mono) {
    return `${monoSanitize(label)} (${monoSanitize(safeUrl)})`;
  }
  if (!safeUrl) return label;
  return `\x1b]8;;${safeUrl}\x07${label}\x1b]8;;\x07`;
}

export type SyntaxTokenKind =
  | "plain"
  | "comment"
  | "keyword"
  | "string"
  | "number"
  | "type"
  | "function"
  | "operator"
  | "punctuation";

export interface SyntaxToken {
  kind: SyntaxTokenKind;
  text: string;
}

export type MarkdownBlock =
  | { type: "heading"; level: number; text: string }
  | { type: "code"; lang: string; lines: string[] }
  | { type: "math"; lines: string[] }
  | { type: "blockquote"; lines: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "hr" }
  | { type: "paragraph"; text: string };

const KEYWORDS = new Set([
  "async", "await", "break", "case", "catch", "class", "const", "continue", "default",
  "delete", "do", "else", "enum", "export", "extends", "false", "finally", "for", "from",
  "function", "if", "implements", "import", "in", "instanceof", "interface", "let", "new",
  "null", "of", "package", "private", "protected", "public", "readonly", "return", "static",
  "super", "switch", "this", "throw", "true", "try", "type", "typeof", "undefined", "var",
  "void", "while", "yield", "def", "elif", "except", "lambda", "None", "pass", "raise",
  "True", "False", "with", "fn", "pub", "struct", "impl", "match", "mut", "use",
]);

const TOKEN_RE_SLASH =
  /(\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Z][A-Za-z0-9_]*\b|\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*\()|\b[A-Za-z_][A-Za-z0-9_]*\b|[+\-*/%=!<>&|^~?:]+|[{}()[\].,;#])/gm;
const TOKEN_RE_HASH =
  /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Z][A-Za-z0-9_]*\b|\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*\()|\b[A-Za-z_][A-Za-z0-9_]*\b|[+\-*/%=!<>&|^~?:]+|[{}()[\].,;])/gm;

/** Tokenizer sintaks ringan untuk blok kode terminal */
export function tokenizeCodeLine(line: string, lang = ""): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  const lowerLang = lang.toLowerCase();
  const hashComment = lowerLang === "py" || lowerLang === "python" || lowerLang === "sh" || lowerLang === "bash" || lowerLang === "yaml" || lowerLang === "yml" || lowerLang === "powershell" || lowerLang === "ps1" || lowerLang === "toml" || lowerLang === "rb" || lowerLang === "ruby";
  const re = hashComment ? TOKEN_RE_HASH : TOKEN_RE_SLASH;

  let lastIndex = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    if (m.index > lastIndex) {
      tokens.push({ kind: "plain", text: line.slice(lastIndex, m.index) });
    }
    const text = m[0];
    let kind: SyntaxTokenKind = "plain";
    if (text.startsWith("//") || (hashComment && text.startsWith("#"))) {
      kind = "comment";
    } else if (text.startsWith('"') || text.startsWith("'") || text.startsWith("`")) {
      kind = "string";
    } else if (/^\d/.test(text)) {
      kind = "number";
    } else if (KEYWORDS.has(text)) {
      kind = "keyword";
    } else if (/^[A-Z]/.test(text)) {
      kind = "type";
    } else if (/^[A-Za-z_]/.test(text)) {
      kind = /^\s*\(/.test(line.slice(re.lastIndex)) ? "function" : "plain";
    } else if (/^[+\-*/%=!<>&|^~?:]+$/.test(text)) {
      kind = "operator";
    } else {
      kind = "punctuation";
    }
    tokens.push({ kind, text });
    lastIndex = re.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ kind: "plain", text: line.slice(lastIndex) });
  }
  return tokens;
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function isEscapedAt(s: string, index: number): boolean {
  let slashes = 0;
  for (let k = index - 1; k >= 0 && s[k] === "\\"; k--) {
    slashes++;
  }
  return slashes % 2 === 1;
}

function findUnescapedDoubleDollar(s: string, fromIndex = 0, stopAtNewline = false): number {
  for (let idx = fromIndex; idx < s.length - 1; idx++) {
    if (stopAtNewline && (s[idx] === "\n" || s[idx] === "\r")) {
      return -1;
    }
    if (s[idx] === "$" && s[idx + 1] === "$" && !isEscapedAt(s, idx)) {
      return idx;
    }
  }
  return -1;
}

function hasTrailingUnescapedDoubleDollar(trimmed: string): boolean {
  return trimmed.length >= 2 && trimmed.endsWith("$$") && !isEscapedAt(trimmed, trimmed.length - 2);
}

function matchDisplayMathStart(
  rawLines: string[],
  lineIdx: number,
): { kind: "single"; inner: string } | { kind: "multiline"; firstBody: string } | null {
  const trimmed = rawLines[lineIdx].trim();
  if (!trimmed.startsWith("$$")) return null;

  const closeIdx = findUnescapedDoubleDollar(trimmed, 2);
  if (closeIdx !== -1) {
    // Only a standalone single-line display block if the first closing `$$` is at the end of the line.
    // Lines like `$$E = mc^2$$ is Einstein's formula.` or `$$a$$ + $$b$$` stay inline inside a paragraph.
    if (closeIdx === trimmed.length - 2) {
      return { kind: "single", inner: trimmed.slice(2, closeIdx).trim() };
    }
    return null;
  }

  const firstBody = trimmed.slice(2).trim();
  if (!firstBody) {
    return { kind: "multiline", firstBody: "" };
  }

  // An opening line with trailing text (e.g. `$$ \int_0^1`) only opens a multi-line display block
  // if a matching closing `$$` exists within the same contiguous block (never crossing blank lines,
  // fenced code blocks, or stealing a later standalone `$$ ... $$` line).
  for (let j = lineIdx + 1; j < rawLines.length; j++) {
    const nextTrim = rawLines[j].trim();
    if (!nextTrim || matchCodeFenceStart(nextTrim)) {
      return null;
    }
    if (nextTrim === "$$") {
      return { kind: "multiline", firstBody };
    }
    if (!nextTrim.startsWith("$$") && hasTrailingUnescapedDoubleDollar(nextTrim)) {
      return { kind: "multiline", firstBody };
    }
  }
  return null;
}

function matchCodeFenceStart(trimmed: string): { fenceLen: number; lang: string } | null {
  const fence = /^(`{3,})([A-Za-z0-9_+#.-]*)(.*)$/.exec(trimmed);
  if (!fence) return null;
  // CommonMark §4.5: backtick fence info strings cannot contain backticks (prevents inline ```foo``` opening a block)
  if ((fence[3] ?? "").includes("`")) return null;
  return { fenceLen: fence[1].length, lang: fence[2] ?? "" };
}

/** Parse teks Markdown menjadi blok terstruktur */
export function parseMarkdown(markdown: string): MarkdownBlock[] {
  const rawLines = markdown.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block (supports >= 3 backticks so nested ``` blocks don't close early)
    const fence = matchCodeFenceStart(trimmed);
    if (fence) {
      const { fenceLen, lang } = fence;
      const codeLines: string[] = [];
      const closeRe = new RegExp(`^\`{${fenceLen},}\\s*$`);
      i++;
      while (i < rawLines.length && !closeRe.test(rawLines[i].trim())) {
        codeLines.push(rawLines[i]);
        i++;
      }
      if (i < rawLines.length) i++;
      blocks.push({ type: "code", lang, lines: codeLines });
      continue;
    }

    // Display math block: $$...$$ (single-line, multi-line, or closing $$ on last formula line)
    const mathStart = matchDisplayMathStart(rawLines, i);
    if (mathStart) {
      if (mathStart.kind === "single") {
        if (mathStart.inner) blocks.push({ type: "math", lines: [mathStart.inner] });
        i++;
        continue;
      }
      const mathLines: string[] = [];
      if (mathStart.firstBody) mathLines.push(mathStart.firstBody);
      i++;
      while (i < rawLines.length) {
        const curTrim = rawLines[i].trim();
        if (curTrim === "$$") {
          i++;
          break;
        }
        if (curTrim.startsWith("$$") && findUnescapedDoubleDollar(curTrim, 2) === -1) {
          const trailing = curTrim.slice(2).trim();
          if (trailing) {
            rawLines[i] = trailing;
          } else {
            i++;
          }
          break;
        }
        if (hasTrailingUnescapedDoubleDollar(curTrim)) {
          const bodyBeforeClose = curTrim.slice(0, -2).trimEnd();
          if (bodyBeforeClose) mathLines.push(bodyBeforeClose);
          i++;
          break;
        }
        mathLines.push(rawLines[i]);
        i++;
      }
      blocks.push({ type: "math", lines: mathLines });
      continue;
    }

    // Heading
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2].trim() });
      i++;
      continue;
    }

    // Horizontal rule
    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Markdown table
    if (trimmed.includes("|") && i + 1 < rawLines.length && isTableSeparator(rawLines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < rawLines.length && rawLines[i].trim().includes("|")) {
        rows.push(splitTableRow(rawLines[i]));
        i++;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith(">")) {
        quoteLines.push(rawLines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // Unordered or ordered list
    if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed);
      const items: string[] = [];
      while (
        i < rawLines.length &&
        (ordered ? /^\d+\.\s+/.test(rawLines[i].trim()) : /^[-*+]\s+/.test(rawLines[i].trim()))
      ) {
        items.push(rawLines[i].trim().replace(ordered ? /^\d+\.\s+/ : /^[-*+]\s+/, ""));
        i++;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    // Paragraph (kumpulkan baris berurutan)
    const para: string[] = [];
    while (i < rawLines.length) {
      const curTrim = rawLines[i].trim();
      if (curTrim === "") break;
      if (
        para.length > 0 &&
        (matchCodeFenceStart(curTrim) ||
          matchDisplayMathStart(rawLines, i) ||
          /^(#{1,6}\s|>|[-*+]\s|\d+\.\s|([-*_])\2{2,}$)/.test(curTrim))
      ) {
        break;
      }
      if (curTrim.includes("|") && i + 1 < rawLines.length && isTableSeparator(rawLines[i + 1])) {
        break;
      }
      para.push(rawLines[i]);
      i++;
    }
    blocks.push({ type: "paragraph", text: para.join("\n") });
  }

  return blocks;
}

/** Render grid table (`cellPaddingX: 1`) sebagai baris siap cetak yang aman lebar `maxWidth` */
export function formatGridTable(
  headers: string[],
  rows: string[][],
  maxWidth: number,
  mono = false,
): string[] {
  const colCount = Math.max(headers.length, ...rows.map((r) => r.length), 1);
  const cleanCell = (v: string) => {
    const noTabs = v.replace(/\t/g, "  ");
    return mono ? monoSanitize(noTabs) : noTabs;
  };
  const norm = (r: string[]) => Array.from({ length: colCount }, (_, idx) => cleanCell(r[idx] ?? ""));
  const allRows = [norm(headers), ...rows.map(norm)];
  const naturalWidths = Array.from({ length: colCount }, (_, c) =>
    Math.max(1, ...allRows.map((r) => displayWidth(r[c]))),
  );

  // Border overhead: (colCount + 1) vertical bars + colCount * 2 padding spaces
  const safeMax = Math.max(4, maxWidth);
  const overhead = colCount + 1 + colCount * 2;
  const available = Math.max(colCount, safeMax - overhead);
  const totalNatural = naturalWidths.reduce((a, b) => a + b, 0);
  const colWidths =
    totalNatural <= available
      ? [...naturalWidths]
      : naturalWidths.map((w) => Math.max(1, Math.floor((w / totalNatural) * available)));

  // Pastikan jumlah colWidths tidak pernah melebihi `available` akibat clamping Math.max(1, ...)
  let sumWidths = colWidths.reduce((a, b) => a + b, 0);
  while (sumWidths > available) {
    let maxIdx = -1;
    let maxVal = 1;
    for (let c = 0; c < colWidths.length; c++) {
      if (colWidths[c] > maxVal) {
        maxVal = colWidths[c];
        maxIdx = c;
      }
    }
    if (maxIdx < 0) break;
    colWidths[maxIdx] -= 1;
    sumWidths -= 1;
  }

  const h = mono ? "-" : "\u2500";
  const v = mono ? "|" : "\u2502";
  const tl = mono ? "+" : "\u250c";
  const tm = mono ? "+" : "\u252c";
  const tr = mono ? "+" : "\u2510";
  const ml = mono ? "+" : "\u251c";
  const mm = mono ? "+" : "\u253c";
  const mr = mono ? "+" : "\u2524";
  const bl = mono ? "+" : "\u2514";
  const bm = mono ? "+" : "\u2534";
  const br = mono ? "+" : "\u2518";

  const clipLine = (s: string) =>
    displayWidth(s) <= safeMax ? s : fitDisplayWidth(s, safeMax, "");
  const sep = (l: string, m: string, r: string) =>
    clipLine(`${l}${colWidths.map((w) => h.repeat(w + 2)).join(m)}${r}`);
  const fit = (s: string, w: number) => {
    const fitted =
      displayWidth(s) <= w
        ? s
        : w <= 1
          ? fitDisplayWidth(s, w, "")
          : fitDisplayWidth(s, w, mono ? "." : "\u2026");
    return padRightDisplayWidth(fitted, w);
  };
  const fmtRow = (r: string[]) =>
    clipLine(`${v}${r.map((cell, c) => ` ${fit(cell, colWidths[c])} `).join(v)}${v}`);

  const out: string[] = [sep(tl, tm, tr), fmtRow(allRows[0]), sep(ml, mm, mr)];
  for (let r = 1; r < allRows.length; r++) {
    out.push(fmtRow(allRows[r]));
  }
  out.push(sep(bl, bm, br));
  return out;
}
