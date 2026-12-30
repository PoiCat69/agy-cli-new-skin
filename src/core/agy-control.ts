// agy-control.ts
// Control-plane CLI queries ke `agy.exe` v1.6.4 (`models`, `usage --json`, `conversations list`, `mcp list`)
// + Braille sparkline renderer (23 col) & workspace file scanner untuk `@` mentions.

import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { splitModelIdAndEffort, stripModelEffortLabel } from "./agy-bridge.ts";
import { stripAnsiEscapes } from "./text-width.ts";

export interface AgyModelItem {
  id: string;
  label: string;
}

export interface AgyUsageBucket {
  id: string;
  name: string;
  window: string;
  remainingFraction: number; // 0..1
  resetTime?: string;
}

export interface AgyUsageGroup {
  name: string;
  buckets: AgyUsageBucket[];
}

export interface AgyConversationItem {
  id: string;
  size: string;
  modified: string;
  status: string;
  title: string;
}

export interface AgyMcpItem {
  name: string;
  type: string;
  status: "enabled" | "disabled" | string;
  command: string;
}

export interface AgyAgentItem {
  name: string;
  description: string;
  source?: string;
}

export interface AgyPluginItem {
  name: string;
  enabled: boolean;
  version?: string;
  source?: string;
  components?: string;
}

export interface AgyServerStatus {
  status: "running" | "inactive" | "unknown";
  rawStatus: string;
  pid?: number;
  activeTurns?: number;
  skew?: string;
  detail?: string;
}

/** Parse output TSV dari `agy models` */
export function parseAgyModelsOutput(stdout: string): AgyModelItem[] {
  const items: AgyModelItem[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("Fetching ")) continue;
    const tabIdx = trimmed.indexOf("\t");
    if (tabIdx > 0) {
      const id = trimmed.slice(0, tabIdx).trim();
      const label = trimmed.slice(tabIdx + 1).trim() || id;
      if (id) items.push({ id, label });
    } else {
      const parts = trimmed.split(/\s{2,}/);
      if (parts.length >= 2) {
        items.push({ id: parts[0].trim(), label: parts.slice(1).join(" ").trim() });
      }
    }
  }
  return items;
}

/**
 * Normalisasi & deduplikasi varian model per-effort dari `agy models`
 * menjadi daftar base model bersih (mis. 4 varian Gemini Helium -> 1 "Gemini Helium").
 */
export function normalizeBaseModels(items: AgyModelItem[]): AgyModelItem[] {
  const seen = new Set<string>();
  const out: AgyModelItem[] = [];
  for (const item of items) {
    const { baseModelId } = splitModelIdAndEffort(item.id);
    if (!baseModelId || seen.has(baseModelId)) continue;
    seen.add(baseModelId);
    out.push({
      id: baseModelId,
      label: stripModelEffortLabel(item.label) || baseModelId,
    });
  }
  return out;
}

/** Parse JSON dari `agy usage --json` */
export function parseAgyUsageJson(stdout: string): AgyUsageGroup[] {
  const trimmed = stdout.trim();
  if (!trimmed) return [];
  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return [];
  }
  const rawGroups = parsed?.command?.data?.groups;
  if (!Array.isArray(rawGroups)) return [];
  const groups: AgyUsageGroup[] = [];
  for (const g of rawGroups) {
    if (!g || typeof g !== "object") continue;
    const buckets: AgyUsageBucket[] = [];
    if (Array.isArray(g.buckets)) {
      for (const b of g.buckets) {
        if (!b || typeof b !== "object") continue;
        const frac = typeof b.remaining_fraction === "number" && Number.isFinite(b.remaining_fraction)
          ? Math.max(0, Math.min(1, b.remaining_fraction))
          : 0;
        buckets.push({
          id: String(b.id ?? ""),
          name: String(b.name ?? b.window ?? "Quota"),
          window: String(b.window ?? ""),
          remainingFraction: frac,
          resetTime: typeof b.reset_time === "string" ? b.reset_time : undefined,
        });
      }
    }
    groups.push({ name: String(g.name ?? "Models"), buckets });
  }
  return groups;
}

/** Parse tabel `agy conversations list` */
export function parseAgyConversationsOutput(stdout: string): AgyConversationItem[] {
  const items: AgyConversationItem[] = [];
  const rowRe =
    /^([0-9a-fA-F-]{8,})\s+(\d+(?:\.\d+)?\s*[KMGT]?B)\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s+(\S+)\s+(.*)$/;
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = rowRe.exec(trimmed);
    if (m) {
      items.push({
        id: m[1],
        size: m[2],
        modified: m[3],
        status: m[4],
        title: m[5].trim() || "(untitled)",
      });
    }
  }
  return items;
}

/** Parse tabel `agy mcp list` */
export function parseAgyMcpOutput(stdout: string): AgyMcpItem[] {
  const items: AgyMcpItem[] = [];
  const lines = stdout.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || /^NAME\s+TYPE\s+STATUS/i.test(trimmed)) continue;
    const parts = trimmed.split(/\s{2,}/);
    if (parts.length >= 3) {
      items.push({
        name: parts[0].trim(),
        type: parts[1].trim(),
        status: parts[2].trim().toLowerCase(),
        command: parts.slice(3).join(" ").trim(),
      });
    }
  }
  return items;
}

/**
 * Defensive parser for `agy agents` (supports JSON, TSV, columnar table, bulleted list, or plain names).
 */
export function parseAgyAgentsOutput(stdout: string): AgyAgentItem[] {
  const cleanOut = stripAnsiEscapes(stdout);
  const trimmedAll = cleanOut.trim();
  if (!trimmedAll) return [];

  if (trimmedAll.startsWith("[") || trimmedAll.startsWith("{")) {
    try {
      const parsed: any = JSON.parse(trimmedAll);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.agents)
          ? parsed.agents
          : Array.isArray(parsed?.command?.data?.agents)
            ? parsed.command.data.agents
            : null;
      if (list) {
        const seen = new Set<string>();
        const out: AgyAgentItem[] = [];
        for (const item of list) {
          if (typeof item === "string") {
            const name = item.trim();
            if (name && !seen.has(name)) {
              seen.add(name);
              out.push({ name, description: "" });
            }
            continue;
          }
          if (!item || typeof item !== "object") continue;
          const name = String(item.name ?? item.id ?? "").trim();
          if (!name || seen.has(name)) continue;
          seen.add(name);
          const description = typeof item.description === "string" ? item.description.trim() : "";
          const source = typeof item.source === "string" && item.source.trim() ? item.source.trim() : undefined;
          out.push({ name, description, source });
        }
        return out;
      }
    } catch {
      // Fall through to text parser
    }
  }

  const items: AgyAgentItem[] = [];
  const seen = new Set<string>();
  const addItem = (name: string, description: string, source?: string) => {
    const cleanName = name.trim();
    if (!cleanName || seen.has(cleanName)) return;
    seen.add(cleanName);
    items.push({ name: cleanName, description: description.trim(), source: source?.trim() || undefined });
  };

  for (const rawLine of cleanOut.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (
      /^(?:fetching\b|available agents\s*:|installed agents\s*:|no\s+(?:custom\s+)?agents\b|usage\s*:|error\s*:|warning\s*:|flags\s*:|commands\s*:|options\s*:|failed\b)/i.test(
        trimmed,
      ) ||
      /^NAME\s+(?:SOURCE|TYPE|MODEL|DESCRIPTION)\b/i.test(trimmed) ||
      /^[-=]{3,}$/.test(trimmed)
    ) {
      continue;
    }

    // Indented metadata lines under a bullet item (e.g. `    Source: ...`); ignore orphan indented lines
    if (/^\s{2,}/.test(rawLine)) {
      if (items.length === 0) continue;
      const srcMatch = /^Source:\s*(.+)$/i.exec(trimmed);
      if (srcMatch) {
        items[items.length - 1].source = srcMatch[1].trim();
        continue;
      }
      const descMatch = /^Description:\s*(.+)$/i.exec(trimmed);
      if (descMatch) {
        items[items.length - 1].description = descMatch[1].trim();
        continue;
      }
      continue;
    }

    // Bullet item: `- coder (project): Full-stack coder` or `- coder - description`
    const bullet = /^[-*]\s+([^\s:(]+)(?:\s*\(([^)]+)\))?(?:\s*:\s*(.*)|\s+-\s+(.*)|\s{2,}(.*))?$/.exec(trimmed);
    if (bullet) {
      addItem(bullet[1], bullet[3] ?? bullet[4] ?? bullet[5] ?? "", bullet[2]);
      continue;
    }

    // TSV line
    if (trimmed.includes("\t")) {
      const cols = trimmed.split("\t").map((c) => c.trim());
      if (cols.length >= 3) {
        addItem(cols[0], cols.slice(2).join(" "), cols[1]);
      } else if (cols.length === 2) {
        addItem(cols[0], cols[1]);
      }
      continue;
    }

    // Multi-space columnar table
    const cols = trimmed.split(/\s{2,}/);
    if (cols.length >= 3) {
      addItem(cols[0], cols.slice(2).join(" "), cols[1]);
      continue;
    }
    if (cols.length === 2) {
      addItem(cols[0], cols[1]);
      continue;
    }

    // Plain single-token agent name (exclude CLI headers ending in `:` or flags starting with `-`)
    if (/^[A-Za-z0-9_][A-Za-z0-9_.:/-]*$/.test(trimmed) && !trimmed.endsWith(":")) {
      addItem(trimmed, "");
    }
  }
  return items;
}

function summarizePluginComponents(rec: Record<string, unknown>): string | undefined {
  if (typeof rec.components === "string" && rec.components.trim()) {
    return rec.components.trim();
  }
  const parts: string[] = [];
  const countArr = (key: string, singular: string, plural: string) => {
    const val = rec[key];
    if (Array.isArray(val) && val.length > 0) {
      parts.push(`${val.length} ${val.length === 1 ? singular : plural}`);
    }
  };
  countArr("skills", "skill", "skills");
  countArr("rules", "rule", "rules");
  countArr("mcpServers", "MCP server", "MCP servers");
  countArr("hooks", "hook", "hooks");
  return parts.length > 0 ? parts.join(", ") : undefined;
}

/**
 * Defensive parser for `agy plugin list` (supports both `--json` and text output from agy.exe v1.6.4).
 */
export function parseAgyPluginsOutput(stdout: string): AgyPluginItem[] {
  const cleanOut = stripAnsiEscapes(stdout);
  const trimmedAll = cleanOut.trim();
  if (!trimmedAll) return [];

  if (trimmedAll.startsWith("[") || trimmedAll.startsWith("{")) {
    try {
      const parsed: any = JSON.parse(trimmedAll);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.plugins)
          ? parsed.plugins
          : Array.isArray(parsed?.command?.data?.plugins)
            ? parsed.command.data.plugins
            : null;
      if (list) {
        const seen = new Set<string>();
        const out: AgyPluginItem[] = [];
        for (const item of list) {
          if (!item || typeof item !== "object") continue;
          const rec = item as Record<string, unknown>;
          const name = String(rec.name ?? "").trim();
          if (!name || seen.has(name)) continue;
          seen.add(name);
          const enabled =
            typeof rec.enabled === "boolean"
              ? rec.enabled
              : String(rec.status ?? "").trim().toLowerCase() === "enabled";
          const version = typeof rec.version === "string" && rec.version.trim() ? rec.version.trim() : undefined;
          const source = typeof rec.source === "string" && rec.source.trim() ? rec.source.trim() : undefined;
          const components = summarizePluginComponents(rec);
          out.push({ name, enabled, version, source, components });
        }
        return out;
      }
    } catch {
      // Fall through to text parser
    }
  }

  const items: AgyPluginItem[] = [];
  const seen = new Set<string>();
  for (const rawLine of cleanOut.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (
      !trimmed ||
      /^(?:installed plugins\s*:|no plugins\b|fetching\b|usage\s*:|error\s*:)/i.test(trimmed) ||
      /^NAME\s+(?:STATUS|ENABLED|VERSION)\b/i.test(trimmed)
    ) {
      continue;
    }

    // Indented metadata lines (`Source: ...`, `Components: ...`)
    if (/^\s{2,}/.test(rawLine) && items.length > 0) {
      const srcMatch = /^Source:\s*(.+)$/i.exec(trimmed);
      if (srcMatch) {
        items[items.length - 1].source = srcMatch[1].trim();
        continue;
      }
      const compMatch = /^Components:\s*(.+)$/i.exec(trimmed);
      if (compMatch) {
        items[items.length - 1].components = compMatch[1].trim();
        continue;
      }
      continue;
    }

    // Native `agy plugin list` bullet format: `- agy-fast (enabled, 0.4.1)` or with trailing description
    const bullet = /^[-*]\s+([^\s(]+)(?:\s*\(([^)]*)\))?(?:\s+(?:[-—–:]\s*)?.*)?$/.exec(trimmed);
    if (bullet) {
      const name = bullet[1].trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      let enabled = true;
      let version: string | undefined;
      if (bullet[2]) {
        for (const tok of bullet[2].split(",").map((t) => t.trim()).filter(Boolean)) {
          const lower = tok.toLowerCase();
          if (lower === "enabled") enabled = true;
          else if (lower === "disabled") enabled = false;
          else if (!version) version = tok;
        }
      }
      items.push({ name, enabled, version });
      continue;
    }

    // Tabular fallback: `NAME  STATUS  VERSION`
    const cols = trimmed.split(/\s{2,}/);
    if (cols.length >= 2) {
      const name = cols[0].trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const statusLower = cols[1].trim().toLowerCase();
      const enabled = statusLower === "enabled" || statusLower === "true" || statusLower === "active";
      const version = cols[2]?.trim() || undefined;
      items.push({ name, enabled, version });
    }
  }
  return items;
}

/**
 * Defensive parser for `agy server status` (supports `Status: inactive`, multi-line key/value, and JSON).
 */
export function parseAgyServerStatusOutput(stdout: string): AgyServerStatus {
  const cleanOut = stripAnsiEscapes(stdout);
  const trimmedAll = cleanOut.trim();
  if (!trimmedAll) {
    return { status: "unknown", rawStatus: "unknown" };
  }

  const classify = (raw: string): "running" | "inactive" | "unknown" => {
    const lower = raw.toLowerCase();
    if (/\b(?:inactive|stopped|offline|not running|down)\b/.test(lower)) return "inactive";
    if (/\b(?:running|active|online|healthy|listening)\b/.test(lower)) return "running";
    return "unknown";
  };

  if (trimmedAll.startsWith("{")) {
    try {
      const parsed: any = JSON.parse(trimmedAll);
      const data = parsed?.command?.data ?? parsed;
      const rawStatus =
        typeof data?.status === "string"
          ? data.status.trim()
          : typeof data?.state === "string"
            ? data.state.trim()
            : typeof data?.running === "boolean"
              ? data.running
                ? "running"
                : "inactive"
              : "unknown";
      const pid = typeof data?.pid === "number" && Number.isFinite(data.pid) ? data.pid : undefined;
      const activeRaw = data?.active_turns ?? data?.activeTurns;
      const activeTurns = typeof activeRaw === "number" && Number.isFinite(activeRaw) ? activeRaw : undefined;
      const skew = typeof data?.skew === "string" && data.skew.trim() ? data.skew.trim() : undefined;
      return {
        status: classify(rawStatus),
        rawStatus,
        pid,
        activeTurns,
        skew,
      };
    } catch {
      // Fall through to text parser
    }
  }

  let rawStatus = "";
  let pid: number | undefined;
  let activeTurns: number | undefined;
  let skew: string | undefined;
  const lines = trimmedAll.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    const statusMatch = /^Status:\s*(.+)$/i.exec(line);
    if (statusMatch) {
      rawStatus = statusMatch[1].trim();
    }
    const pidMatch = /\bPID[:=\s]+(\d+)\b/i.exec(line);
    if (pidMatch && pid === undefined) {
      pid = Number.parseInt(pidMatch[1], 10);
    }
    const turnsMatch =
      /\bActive\s+turns?[:=\s]+(\d+)\b/i.exec(line) ?? /\b(\d+)\s+active\s+turns?\b/i.exec(line);
    if (turnsMatch && activeTurns === undefined) {
      activeTurns = Number.parseInt(turnsMatch[1], 10);
    }
    const skewMatch = /^Skew:\s*(.+)$/i.exec(line);
    if (skewMatch && skew === undefined) {
      skew = skewMatch[1].trim();
    }
  }

  if (!rawStatus) {
    rawStatus = lines[0] ?? "unknown";
  }

  return {
    status: classify(rawStatus),
    rawStatus,
    pid,
    activeTurns,
    skew,
    detail: lines.length > 1 ? lines.join(" | ") : lines[0],
  };
}

/**
 * Braille sparkline (23 kolom default, `lc()` di chunk-kd7kaknr.js).
 * Memetakan array nilai [0..1] ke karakter Braille 4-level (atau pure-ASCII ` .:-=#` di mode mono).
 */
export function renderBrailleSparkline(
  values: number[],
  width = 23,
  mono = false,
): string {
  const targetWidth = Math.max(1, width);
  if (values.length === 0) {
    return (mono ? "." : "\u2800").repeat(targetWidth);
  }
  const sampled: number[] = [];
  for (let i = 0; i < targetWidth * (mono ? 1 : 2); i++) {
    const idx = Math.min(values.length - 1, Math.floor((i / (targetWidth * (mono ? 1 : 2))) * values.length));
    const v = values[idx];
    sampled.push(Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
  }

  if (mono) {
    const ramp = " .:-=#";
    return sampled
      .map((v) => ramp[Math.min(ramp.length - 1, Math.round(v * (ramp.length - 1)))])
      .join("");
  }

  // Braille dot bits: left col bottom->top = 0x40, 0x04, 0x02, 0x01; right col = 0x80, 0x20, 0x10, 0x08
  const leftLevels = [0x00, 0x40, 0x44, 0x46, 0x47];
  const rightLevels = [0x00, 0x80, 0xa0, 0xb0, 0xb8];
  let out = "";
  for (let col = 0; col < targetWidth; col++) {
    const lv = Math.round((sampled[col * 2] ?? 0) * 4);
    const rv = Math.round((sampled[col * 2 + 1] ?? 0) * 4);
    const bits = (leftLevels[lv] ?? 0) | (rightLevels[rv] ?? 0);
    out += String.fromCodePoint(0x2800 + bits);
  }
  return out;
}

/**
 * Render an inline progress bar split into filled and empty segments.
 * Guarantees `[...filled].length + [...empty].length === width`.
 * Uses pure 7-bit ASCII `#`/`-` in `--mono` and `█`/`▌`/`░` in color mode.
 */
export function renderQuotaBarParts(
  fraction: number,
  width: number,
  mono = false,
): { filled: string; empty: string } {
  const safeWidth = Number.isFinite(width) ? Math.max(0, Math.floor(width)) : 0;
  if (safeWidth === 0) return { filled: "", empty: "" };
  const clamped = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;

  if (mono) {
    const filledCount = Math.round(clamped * safeWidth);
    return {
      filled: "#".repeat(filledCount),
      empty: "-".repeat(safeWidth - filledCount),
    };
  }

  const exact = clamped * safeWidth;
  const full = Math.floor(exact);
  const rem = exact - full;
  const hasHalf = full < safeWidth && rem >= 0.5;
  const emptyCount = Math.max(0, safeWidth - full - (hasHalf ? 1 : 0));
  return {
    filled: "\u2588".repeat(full) + (hasHalf ? "\u258c" : ""),
    empty: "\u2591".repeat(emptyCount),
  };
}

function runAgySubcommand(args: string[], timeoutMs = 8000): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      "agy",
      args,
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
      (err, stdout) => {
        if (err && !stdout) {
          resolve("");
          return;
        }
        resolve(stdout ?? "");
      },
    );
  });
}

export async function fetchAgyModels(): Promise<AgyModelItem[]> {
  const out = await runAgySubcommand(["models"], 10_000);
  return parseAgyModelsOutput(out);
}

export async function fetchAgyUsage(): Promise<AgyUsageGroup[]> {
  const out = await runAgySubcommand(["usage", "--json"], 10_000);
  return parseAgyUsageJson(out);
}

export async function fetchAgyConversations(): Promise<AgyConversationItem[]> {
  const out = await runAgySubcommand(["conversations", "list"], 8000);
  return parseAgyConversationsOutput(out);
}

export async function fetchAgyMcpServers(): Promise<AgyMcpItem[]> {
  const out = await runAgySubcommand(["mcp", "list"], 8000);
  return parseAgyMcpOutput(out);
}

export async function fetchAgyAgents(): Promise<AgyAgentItem[]> {
  const out = await runAgySubcommand(["agents"], 8000);
  return parseAgyAgentsOutput(out);
}

export async function fetchAgyPlugins(): Promise<AgyPluginItem[]> {
  const jsonOut = await runAgySubcommand(["plugin", "list", "--json"], 8000);
  const trimmedJson = jsonOut.trim();
  if (trimmedJson.startsWith("[") || trimmedJson.startsWith("{")) {
    try {
      const parsedJson: unknown = JSON.parse(trimmedJson);
      if (
        Array.isArray(parsedJson) ||
        (parsedJson &&
          typeof parsedJson === "object" &&
          (Array.isArray((parsedJson as Record<string, unknown>).plugins) ||
            Array.isArray(
              ((parsedJson as Record<string, unknown>).command as Record<string, any> | undefined)?.data?.plugins,
            )))
      ) {
        return parseAgyPluginsOutput(trimmedJson);
      }
    } catch {
      // Fall through to text parser
    }
  }
  const textOut = await runAgySubcommand(["plugin", "list"], 8000);
  return parseAgyPluginsOutput(textOut);
}

export async function fetchAgyServerStatus(): Promise<AgyServerStatus> {
  const out = await runAgySubcommand(["server", "status"], 6000);
  return parseAgyServerStatusOutput(out);
}

export async function toggleAgyMcpServer(
  name: string,
  enable: boolean,
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    execFile(
      "agy",
      ["mcp", enable ? "enable" : "disable", name],
      { timeout: 8000, windowsHide: true, maxBuffer: 1024 * 1024 },
      (err, _stdout, stderr) => {
        if (err) {
          resolve({ ok: false, error: (stderr || err.message || "Unknown error").trim() });
          return;
        }
        resolve({ ok: true });
      },
    );
  });
}

const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", ".turbo", "coverage"]);

/**
 * Format tool targets/paths relative to `cwd`, normalizing `file:///` URIs and Windows slashes.
 * Shortens paths under the user's home directory (outside `cwd`) to `~/...`.
 */
export function formatRelativeToolPath(text: string, cwd = process.cwd()): string {
  if (!text) return text;
  const normalize = (p: string) =>
    p
      .replace(/^file:\/\/\/+/i, "")
      .replace(/\\/g, "/")
      .replace(/^\/([A-Za-z]:\/)/, "$1")
      .replace(/\/+$/, "");

  const normCwd = normalize(cwd);
  const normHome = normalize(os.homedir());
  const isWin = process.platform === "win32" || /^[A-Za-z]:\//.test(normCwd);

  const decodeUriSafe = (raw: string): string => {
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  };

  const simplifySinglePath = (raw: string): string => {
    const cleaned = normalize(/^file:\/\//i.test(raw) ? decodeUriSafe(raw) : raw);
    if (!cleaned) return raw;
    const compareCleaned = isWin ? cleaned.toLowerCase() : cleaned;
    if (normCwd) {
      const compareCwd = isWin ? normCwd.toLowerCase() : normCwd;
      if (compareCleaned === compareCwd) return ".";
      if (compareCleaned.startsWith(`${compareCwd}/`)) {
        return cleaned.slice(normCwd.length + 1);
      }
    }
    if (normHome) {
      const compareHome = isWin ? normHome.toLowerCase() : normHome;
      if (compareCleaned === compareHome) return "~";
      if (compareCleaned.startsWith(`${compareHome}/`)) {
        return `~/${cleaned.slice(normHome.length + 1)}`;
      }
    }
    return raw;
  };

  // Replace file:/// URIs, Windows absolute paths, and POSIX absolute paths inside free text
  let out = text.replace(/file:\/\/\/[^\s"'`)]+/gi, (m) => simplifySinglePath(m));
  if (normCwd) {
    const cwdVariants = [normCwd, normCwd.replace(/\//g, "\\")];
    for (const v of cwdVariants) {
      const escaped = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(?:/?)${escaped}(?:([/\\\\][^\\s"'\`)]*)|(?=$|\\s|["'\`)]))`, isWin ? "gi" : "g");
      out = out.replace(re, (_matched, rest: string | undefined) => {
        if (!rest || rest === "/" || rest === "\\") return ".";
        return rest.replace(/^[/\\]+/, "").replace(/\\/g, "/");
      });
    }
  }
  if (normHome) {
    const homeVariants = [normHome, normHome.replace(/\//g, "\\")];
    for (const v of homeVariants) {
      const escaped = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(?:/?)${escaped}(?=[/\\\\]|$|\\s|["'\`)])`, isWin ? "gi" : "g");
      out = out.replace(re, "~");
    }
  }
  return out;
}

/** Format elapsed tool duration compactly (e.g. `0.3s`, `1.2s`, `14s`, `1m 12s`). */
export function formatElapsedDuration(ms: number): string {
  const safeMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  if (safeMs < 10_000) {
    return `${(safeMs / 1000).toFixed(1)}s`;
  }
  const totalSec = Math.floor(safeMs / 1000);
  if (totalSec < 60) {
    return `${totalSec}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
}

/** Preflight check for the `agy` CLI binary on PATH. */
export function checkAgyBinaryAvailable(
  command = "agy",
): Promise<{ available: boolean; version?: string; error?: string }> {
  return new Promise((resolve) => {
    execFile(
      command,
      ["--version"],
      { timeout: 4000, windowsHide: true },
      (err, stdout) => {
        if (err) {
          resolve({
            available: false,
            error: (err as NodeJS.ErrnoException).code === "ENOENT"
              ? `"${command}" was not found on PATH`
              : err.message,
          });
          return;
        }
        const version = stdout.trim().split(/\r?\n/)[0]?.trim() || undefined;
        resolve({ available: true, version });
      },
    );
  });
}

/** Pindai file workspace untuk autocomplete `@file` (dibatasi `maxFiles` agar cepat) */
export function scanWorkspaceFiles(rootDir: string, maxFiles = 200): string[] {
  const results: string[] = [];
  const queue: string[] = [""];

  while (queue.length > 0 && results.length < maxFiles) {
    const relDir = queue.shift()!;
    const absDir = relDir ? path.join(rootDir, relDir) : rootDir;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (entry.name.startsWith(".") && entry.name !== ".env.example") continue;
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          queue.push(rel);
        }
      } else if (entry.isFile()) {
        results.push(rel);
      }
    }
  }
  return results.sort();
}
