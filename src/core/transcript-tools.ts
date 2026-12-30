// transcript-tools.ts
// Pure helpers for in-transcript search (Ctrl+F / /find), turn jumping (Ctrl+Up/Down), and /export

export interface TranscriptMessageLike {
  id: string;
  role: string;
  text: string;
  path?: string;
  status?: string;
}

export interface TranscriptSearchMatch {
  messageId: string;
  messageIndex: number;
  snippet: string;
  count: number;
}

/**
 * Case-insensitive search across transcript messages, returning ordered matches
 * with occurrence counts and concise <=80-char context snippets.
 */
export function searchTranscript(
  messages: TranscriptMessageLike[],
  query: string,
): TranscriptSearchMatch[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const matches: TranscriptSearchMatch[] = [];
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const haystack = msg.path && !msg.text.includes(msg.path)
      ? `${msg.path}\n${msg.text}`
      : msg.text;
    if (!haystack) continue;
    const lower = haystack.toLowerCase();

    let count = 0;
    let firstIdx = -1;
    let searchFrom = 0;
    while (searchFrom <= lower.length - needle.length) {
      const found = lower.indexOf(needle, searchFrom);
      if (found === -1) break;
      if (firstIdx === -1) firstIdx = found;
      count += 1;
      searchFrom = found + needle.length;
    }

    if (count > 0 && firstIdx >= 0) {
      const contextStart = Math.max(0, firstIdx - 24);
      const contextEnd = Math.min(haystack.length, firstIdx + needle.length + 48);
      const rawSnippet = haystack.slice(contextStart, contextEnd).replace(/\s+/g, " ").trim();
      const prefix = contextStart > 0 ? "..." : "";
      const suffix = contextEnd < haystack.length ? "..." : "";
      const combined = `${prefix}${rawSnippet}${suffix}`;
      const snippet = combined.length > 80 ? `${combined.slice(0, 77)}...` : combined;
      matches.push({
        messageId: msg.id,
        messageIndex: i,
        snippet,
        count,
      });
    }
  }
  return matches;
}

/**
 * Find the adjacent user turn index relative to `currentMessageIndex`.
 * Returns `null` if no user turn exists in that direction.
 */
export function findAdjacentUserTurn(
  messages: TranscriptMessageLike[],
  currentMessageIndex: number,
  delta: -1 | 1,
): number | null {
  const userIndices: number[] = [];
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role === "user") userIndices.push(i);
  }
  if (userIndices.length === 0) return null;

  if (delta === -1) {
    for (let i = userIndices.length - 1; i >= 0; i--) {
      if (userIndices[i] < currentMessageIndex) return userIndices[i];
    }
    return null;
  }

  for (let i = 0; i < userIndices.length; i++) {
    if (userIndices[i] > currentMessageIndex) return userIndices[i];
  }
  return null;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Default export filename in local time: `agyui-session-YYYYMMDD-HHmm.md`. */
export function formatDefaultExportFilename(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  return `agyui-session-${yyyy}${mm}${dd}-${hh}${min}.md`;
}

/** Format an entire session transcript into clean Markdown for `/export`. */
export function formatSessionMarkdown(opts: {
  title: string;
  cwd: string;
  model: string;
  mode: string;
  effort?: string;
  timestamp?: Date;
  messages: TranscriptMessageLike[];
}): string {
  const ts = opts.timestamp ?? new Date();
  const lines: string[] = [
    `# ${opts.title}`,
    "",
    `- **Date:** ${ts.toISOString()}`,
    `- **Workspace:** \`${opts.cwd}\``,
    `- **Model:** \`${opts.model}\``,
    `- **Mode:** \`${opts.mode}\``,
  ];
  if (opts.effort) {
    lines.push(`- **Effort:** \`${opts.effort}\``);
  }
  lines.push("", "---", "");

  for (const msg of opts.messages) {
    if (msg.role === "user") {
      lines.push("## User", "", msg.text, "");
    } else if (msg.role === "assistant") {
      lines.push("## Assistant", "", msg.text, "");
    } else if (msg.role === "reasoning") {
      lines.push("<details>", "<summary>Thinking</summary>", "", msg.text, "", "</details>", "");
    } else if (msg.role === "tool") {
      const status = msg.status ?? "completed";
      lines.push(`- **Tool** (\`${status}\`): ${msg.text}`, "");
    } else if (msg.role === "diff") {
      const filePath = msg.path ?? "file";
      const backtickRuns = msg.text.match(/`+/g) ?? [];
      const maxRun = backtickRuns.reduce((m, s) => Math.max(m, s.length), 2);
      const fence = "`".repeat(Math.max(3, maxRun + 1));
      lines.push(`### Diff: \`${filePath}\``, "", `${fence}diff`, msg.text, fence, "");
    } else if (msg.role === "divider") {
      lines.push("---", `*${msg.text}*`, "---", "");
    } else if (msg.role === "error") {
      lines.push(`> **Error:** ${msg.text}`, "");
    } else {
      lines.push(`> ${msg.text}`, "");
    }
  }

  return lines.join("\n").trimEnd() + "\n";
}
