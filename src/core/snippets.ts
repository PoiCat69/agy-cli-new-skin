// snippets.ts
// Loader for user-defined Markdown slash commands in ~/.config/agyui/commands/*.md and <cwd>/.agyui/commands/*.md

import fs from "node:fs";
import path from "node:path";
import { getConfigDir } from "./config.ts";

export interface CustomSnippet {
  name: string;
  description: string;
  template: string;
  source: "global" | "project";
  filePath: string;
}

export function getGlobalCommandsDir(overrideConfigDir?: string): string {
  return path.join(getConfigDir(overrideConfigDir), "commands");
}

export function getProjectCommandsDir(cwd = process.cwd()): string {
  return path.join(cwd, ".agyui", "commands");
}

function sanitizeCommandName(fileName: string): string | null {
  const stem = path
    .basename(fileName)
    .replace(/\.md$/i, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  if (!stem) return null;
  return `/${stem}`;
}

function extractDescription(template: string): string {
  const lines = template.replace(/\r\n/g, "\n").split("\n");
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const cleaned = line.startsWith("#") ? line.replace(/^#+\s*/, "").trim() : line;
    if (!cleaned) continue;
    return cleaned.length > 60 ? `${cleaned.slice(0, 57)}...` : cleaned;
  }
  return "Custom command";
}

function readSnippetsFromDir(
  dir: string,
  source: "global" | "project",
  target: Map<string, CustomSnippet>,
): void {
  let entries: string[];
  try {
    if (!fs.existsSync(dir)) return;
    entries = fs.readdirSync(dir);
  } catch {
    return;
  }
  for (const fileName of entries) {
    if (!fileName.toLowerCase().endsWith(".md")) continue;
    const name = sanitizeCommandName(fileName);
    if (!name) continue;
    const filePath = path.join(dir, fileName);
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) continue;
      const template = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
      target.set(name, {
        name,
        description: extractDescription(template),
        template,
        source,
        filePath,
      });
    } catch {
      // Skip unreadable snippet files
    }
  }
}

/**
 * Load custom Markdown slash commands from global config and project `.agyui/commands`.
 * Project commands override global commands with the same name.
 */
export function loadCustomSnippets(opts?: {
  cwd?: string;
  configDir?: string;
}): CustomSnippet[] {
  const map = new Map<string, CustomSnippet>();
  readSnippetsFromDir(getGlobalCommandsDir(opts?.configDir), "global", map);
  readSnippetsFromDir(getProjectCommandsDir(opts?.cwd ?? process.cwd()), "project", map);
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Expand a custom snippet template with `$ARGUMENTS` safely (no regex replace).
 * When `$ARGUMENTS` is absent and `args` is non-empty, appends args after a blank line.
 */
export function expandSnippetTemplate(template: string, args: string): string {
  const normalized = template.replace(/\r\n/g, "\n");
  if (normalized.includes("$ARGUMENTS")) {
    return normalized.split("$ARGUMENTS").join(args).trim();
  }
  const trimmedArgs = args.trim();
  if (trimmedArgs.length > 0) {
    return `${normalized.trimEnd()}\n\n${trimmedArgs}`;
  }
  return normalized.trim();
}
