// markdown-parser.ts
// Parser Markdown (heading, code block, syntax highlighting, grid table, blockquote, list, hr)
// untuk editorial rendering di terminal dengan dukungan penuh mode --mono.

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
      const nextChar = line[re.lastIndex];
      kind = nextChar === "(" ? "function" : "plain";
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

    // Fenced code block
    const fence = /^```([A-Za-z0-9_+-]*)/.exec(trimmed);
    if (fence) {
      const lang = fence[1] ?? "";
      const codeLines: string[] = [];
      i++;
      while (i < rawLines.length && !rawLines[i].trim().startsWith("```")) {
        codeLines.push(rawLines[i]);
        i++;
      }
      if (i < rawLines.length) i++;
      blocks.push({ type: "code", lang, lines: codeLines });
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
    while (
      i < rawLines.length &&
      rawLines[i].trim() !== "" &&
      !/^(```|#{1,6}\s|>|[-*+]\s|\d+\.\s|([-*_])\2{2,}$)/.test(rawLines[i].trim())
    ) {
      if (rawLines[i].trim().includes("|") && i + 1 < rawLines.length && isTableSeparator(rawLines[i + 1])) {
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
  const norm = (r: string[]) => Array.from({ length: colCount }, (_, idx) => r[idx] ?? "");
  const allRows = [norm(headers), ...rows.map(norm)];
  const naturalWidths = Array.from({ length: colCount }, (_, c) =>
    Math.max(1, ...allRows.map((r) => [...r[c]].length)),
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

  const clipLine = (s: string) => {
    const chars = [...s];
    return chars.length <= safeMax ? s : chars.slice(0, safeMax).join("");
  };
  const sep = (l: string, m: string, r: string) =>
    clipLine(`${l}${colWidths.map((w) => h.repeat(w + 2)).join(m)}${r}`);
  const fit = (s: string, w: number) => {
    const chars = [...s];
    if (chars.length <= w) return s + " ".repeat(w - chars.length);
    return w <= 1 ? chars.slice(0, w).join("") : `${chars.slice(0, w - 1).join("")}${mono ? "." : "\u2026"}`;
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
