// clipboard.ts
// Cross-platform OS clipboard helper + transcript extraction for `/copy` & `/copy code`

import { spawnSync } from "node:child_process";
import { parseMarkdown } from "./markdown-parser.ts";

export interface ClipboardResult {
  ok: boolean;
  method: string;
  error?: string;
}

export interface ExtractedCodeBlock {
  lang: string;
  code: string;
  lineCount: number;
}

export interface NumberedCodeBlock extends ExtractedCodeBlock {
  index: number;
}

function tryCommand(command: string, args: string[], input: string): ClipboardResult | null {
  try {
    const res = spawnSync(command, args, {
      input,
      encoding: "utf8",
      stdio: ["pipe", "ignore", "pipe"],
      windowsHide: true,
      timeout: 5000,
    });
    if (res.error) return null;
    if (res.status === 0) {
      return { ok: true, method: command };
    }
    return {
      ok: false,
      method: command,
      error: (res.stderr || `exit ${res.status ?? "null"}`).trim(),
    };
  } catch (err) {
    return {
      ok: false,
      method: command,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Copy UTF-8 text to the OS clipboard cleanly on Windows, macOS, and Linux. */
export function copyToClipboard(text: string): ClipboardResult {
  if (process.platform === "win32") {
    const ps = tryCommand(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "[Console]::InputEncoding = [System.Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())",
      ],
      text,
    );
    if (ps?.ok) return ps;
    const clip = tryCommand("clip.exe", [], text);
    if (clip?.ok) return clip;
    return ps ?? clip ?? { ok: false, method: "none", error: "No Windows clipboard utility found" };
  }

  if (process.platform === "darwin") {
    return tryCommand("pbcopy", [], text) ?? { ok: false, method: "pbcopy", error: "pbcopy unavailable" };
  }

  const candidates: Array<[string, string[]]> = [
    ["wl-copy", []],
    ["xclip", ["-selection", "clipboard"]],
    ["xsel", ["--clipboard", "--input"]],
  ];
  let lastError = "No clipboard tool found (install wl-copy, xclip, or xsel)";
  for (const [cmd, args] of candidates) {
    const res = tryCommand(cmd, args, text);
    if (res?.ok) return res;
    if (res?.error) lastError = res.error;
  }
  return { ok: false, method: "none", error: lastError };
}

/** Extract the text of the most recent non-empty assistant message. */
export function extractLastAssistantText(
  messages: Array<{ role: string; text: string }>,
): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role === "assistant" && msg.text.trim().length > 0) {
      return msg.text;
    }
  }
  return null;
}

/** Extract the last fenced code block across assistant messages (newest first). */
export function extractLastCodeBlock(
  messages: Array<{ role: string; text: string }>,
): ExtractedCodeBlock | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== "assistant" || !msg.text) continue;
    const blocks = parseMarkdown(msg.text);
    for (let b = blocks.length - 1; b >= 0; b--) {
      const block = blocks[b];
      if (block.type === "code") {
        const code = block.lines.join("\n");
        return {
          lang: block.lang,
          code,
          lineCount: block.lines.length,
        };
      }
    }
  }
  return null;
}

/** Collect all fenced code blocks across assistant messages in chronological order with 1-based indices. */
export function extractAllCodeBlocks(
  messages: Array<{ role: string; text: string }>,
): NumberedCodeBlock[] {
  const result: NumberedCodeBlock[] = [];
  let index = 1;
  for (const msg of messages) {
    if (msg.role !== "assistant" || !msg.text) continue;
    const blocks = parseMarkdown(msg.text);
    for (const block of blocks) {
      if (block.type === "code") {
        result.push({
          index: index++,
          lang: block.lang,
          code: block.lines.join("\n"),
          lineCount: block.lines.length,
        });
      }
    }
  }
  return result;
}

/** Extract a specific fenced code block by its 1-based transcript index. */
export function extractCodeBlockByIndex(
  messages: Array<{ role: string; text: string }>,
  index1Based: number,
): NumberedCodeBlock | null {
  if (!Number.isInteger(index1Based) || index1Based < 1) return null;
  const all = extractAllCodeBlocks(messages);
  return all[index1Based - 1] ?? null;
}
