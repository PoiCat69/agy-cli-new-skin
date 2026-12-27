// agy-control.ts
// Control-plane CLI queries ke `agy.exe` v1.6.4 (`models`, `usage --json`, `conversations list`, `mcp list`)
// + Braille sparkline renderer (23 col) & workspace file scanner untuk `@` mentions.

import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { splitModelIdAndEffort, stripModelEffortLabel } from "./agy-bridge.ts";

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

const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", ".turbo", "coverage"]);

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
