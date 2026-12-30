// diagnostics.ts
// Git status/diff helpers, /doctor report formatter, and 24h-cached npm update notifier

import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { getConfigDir, getConfigFilePath, getThemesDir } from "./config.ts";
import { getHistoryFilePath } from "./history.ts";
import { getGlobalCommandsDir } from "./snippets.ts";
import type { AgyServerStatus } from "./agy-control.ts";

const execFileAsync = promisify(execFile);

export interface GitStatusInfo {
  branch: string;
  dirtyCount: number;
}

/** Inspect Git branch and dirty file count safely; returns `null` outside a git repo. */
export async function fetchGitStatus(cwd = process.cwd()): Promise<GitStatusInfo | null> {
  try {
    const [branchRes, statusRes] = await Promise.all([
      execFileAsync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
        cwd,
        windowsHide: true,
        timeout: 3000,
      }),
      execFileAsync("git", ["status", "--porcelain"], {
        cwd,
        windowsHide: true,
        timeout: 3000,
      }),
    ]);
    const branch = branchRes.stdout.trim();
    if (!branch) return null;
    const dirtyLines = statusRes.stdout
      .replace(/\r\n/g, "\n")
      .split("\n")
      .filter((l) => l.trim().length > 0);
    return { branch, dirtyCount: dirtyLines.length };
  } catch {
    return null;
  }
}

/**
 * Fetch git diff for a single file (unstaged -> staged -> untracked file preview).
 */
export async function fetchGitFileDiff(
  cwd: string,
  filePath: string,
): Promise<{ title: string; diffText: string; isDiff: boolean }> {
  const safePath = filePath.replace(/\\/g, "/");
  try {
    const unstaged = await execFileAsync("git", ["diff", "--", safePath], {
      cwd,
      windowsHide: true,
      timeout: 3000,
      maxBuffer: 1024 * 1024,
    });
    if (unstaged.stdout.trim()) {
      return { title: safePath, diffText: unstaged.stdout.replace(/\r\n/g, "\n"), isDiff: true };
    }
  } catch {
    // Fall through to staged/untracked checks
  }

  try {
    const staged = await execFileAsync("git", ["diff", "--cached", "--", safePath], {
      cwd,
      windowsHide: true,
      timeout: 3000,
      maxBuffer: 1024 * 1024,
    });
    if (staged.stdout.trim()) {
      return { title: `${safePath} (staged)`, diffText: staged.stdout.replace(/\r\n/g, "\n"), isDiff: true };
    }
  } catch {
    // Fall through to untracked file preview
  }

  try {
    const absPath = path.resolve(cwd, filePath);
    if (fs.existsSync(absPath)) {
      const stat = fs.statSync(absPath);
      if (stat.isFile()) {
        if (stat.size > 512 * 1024) {
          return {
            title: `${safePath} (untracked preview)`,
            diffText: `File too large to preview (${Math.round(stat.size / 1024)} KB)`,
            isDiff: false,
          };
        }
        const content = fs.readFileSync(absPath, "utf8").replace(/\r\n/g, "\n");
        const allLines = content.split("\n");
        const previewLines = allLines.slice(0, 200);
        const diffLines = [
          "--- /dev/null",
          `+++ b/${safePath}`,
          `@@ -0,0 +1,${previewLines.length} @@`,
          ...previewLines.map((l) => `+${l}`),
        ];
        if (allLines.length > 200) {
          diffLines.push(`... (${allLines.length - 200} more lines truncated)`);
        }
        return {
          title: `${safePath} (untracked preview)`,
          diffText: diffLines.join("\n"),
          isDiff: true,
        };
      }
    }
  } catch {
    // Fall through to no-diff fallback
  }

  return {
    title: safePath,
    diffText: `No git diff available for ${safePath}`,
    isDiff: false,
  };
}

/**
 * Compare two semver strings (`major.minor.patch`), ignoring leading `v` and prerelease suffixes.
 * Returns `-1` if `a < b`, `0` if equal, `1` if `a > b`.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string): [number, number, number] => {
    const clean = v.trim().replace(/^v/i, "").split(/[-+]/)[0] ?? "";
    const parts = clean.split(".").map((n) => Number.parseInt(n, 10));
    return [
      Number.isFinite(parts[0]) ? parts[0] : 0,
      Number.isFinite(parts[1]) ? parts[1] : 0,
      Number.isFinite(parts[2]) ? parts[2] : 0,
    ];
  };
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] < pb[i]) return -1;
    if (pa[i] > pb[i]) return 1;
  }
  return 0;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  fromCache: boolean;
}

export function getUpdateCachePath(overrideConfigDir?: string): string {
  return path.join(getConfigDir(overrideConfigDir), "update-check.json");
}

const DEFAULT_UPDATE_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Non-blocking, 24-hour cached npm update check against `https://registry.npmjs.org/agyui/latest`.
 */
export async function checkForUpdateCached(
  currentVersion: string,
  opts?: {
    configDir?: string;
    now?: number;
    ttlMs?: number;
    disabled?: boolean;
    fetchFn?: typeof fetch;
  },
): Promise<UpdateCheckResult> {
  if (opts?.disabled || process.env.AGYUI_NO_UPDATE_CHECK === "1") {
    return { currentVersion, latestVersion: null, updateAvailable: false, fromCache: false };
  }

  const now = opts?.now ?? Date.now();
  const ttlMs = opts?.ttlMs ?? DEFAULT_UPDATE_TTL_MS;
  const cachePath = getUpdateCachePath(opts?.configDir);

  try {
    if (fs.existsSync(cachePath)) {
      const cached = JSON.parse(fs.readFileSync(cachePath, "utf8")) as {
        checkedAt?: unknown;
        latestVersion?: unknown;
      };
      if (
        typeof cached.checkedAt === "number" &&
        typeof cached.latestVersion === "string" &&
        now - cached.checkedAt < ttlMs
      ) {
        return {
          currentVersion,
          latestVersion: cached.latestVersion,
          updateAvailable: compareSemver(cached.latestVersion, currentVersion) > 0,
          fromCache: true,
        };
      }
    }
  } catch {
    // Ignore corrupt cache and refresh below
  }

  const fetchImpl = opts?.fetchFn ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    return { currentVersion, latestVersion: null, updateAvailable: false, fromCache: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetchImpl("https://registry.npmjs.org/agyui/latest", {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      return { currentVersion, latestVersion: null, updateAvailable: false, fromCache: false };
    }
    const data = (await res.json()) as { version?: unknown };
    const latestVersion = typeof data.version === "string" ? data.version.trim() : "";
    if (!latestVersion) {
      return { currentVersion, latestVersion: null, updateAvailable: false, fromCache: false };
    }
    try {
      const dir = getConfigDir(opts?.configDir);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${cachePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ checkedAt: now, latestVersion }, null, 2) + "\n", "utf8");
      fs.renameSync(tmp, cachePath);
    } catch {
      // Ignore write failures
    }
    return {
      currentVersion,
      latestVersion,
      updateAvailable: compareSemver(latestVersion, currentVersion) > 0,
      fromCache: false,
    };
  } catch {
    return { currentVersion, latestVersion: null, updateAvailable: false, fromCache: false };
  } finally {
    clearTimeout(timer);
  }
}

export interface DoctorReportOptions {
  appVersion: string;
  agyAvailable: boolean;
  agyVersion?: string;
  agyError?: string;
  transportLabel: string;
  acpLatencyMs: number | null;
  mcpEnabledCount: number;
  mcpTotalCount: number;
  pluginsEnabledCount?: number;
  pluginsTotalCount?: number;
  agentsCount?: number;
  activeAgent?: string;
  serverStatus?: AgyServerStatus | null;
  terminalCols: number;
  terminalRows: number;
  mouseEnabled: boolean;
  mono: boolean;
  snippetCount: number;
  gitStatus?: GitStatusInfo | null;
  configDir?: string;
  env?: NodeJS.ProcessEnv;
}

/** Build a compact one-screen diagnostic report for `/doctor`. */
export function formatDoctorReport(opts: DoctorReportOptions): string {
  const env = opts.env ?? process.env;
  const colorTerm = env.COLORTERM ?? "";
  const trueColor = colorTerm.toLowerCase().includes("truecolor") || colorTerm.toLowerCase().includes("24bit");
  const cleanAgyVer = opts.agyVersion ? opts.agyVersion.replace(/^v/i, "") : "";
  const agySummary = opts.agyAvailable
    ? `ok${cleanAgyVer ? ` (v${cleanAgyVer})` : ""}`
    : `missing${opts.agyError ? ` (${opts.agyError})` : ""}`;
  const latency = opts.acpLatencyMs !== null ? `${opts.acpLatencyMs} ms` : "n/a";
  const gitSummary = opts.gitStatus
    ? `${opts.gitStatus.branch}${opts.gitStatus.dirtyCount > 0 ? ` (*${opts.gitStatus.dirtyCount})` : " (clean)"}`
    : "not a git repo";

  const lines = [
    `agyui Doctor (v${opts.appVersion})`,
    `  node:      ${process.version} (${process.platform}/${process.arch})`,
    `  agy:       ${agySummary}`,
    `  transport: ${opts.transportLabel} | handshake: ${latency}`,
    `  mcp:       ${opts.mcpEnabledCount}/${opts.mcpTotalCount} enabled`,
  ];
  if (opts.serverStatus) {
    const srvParts = [opts.serverStatus.rawStatus || opts.serverStatus.status];
    if (opts.serverStatus.pid !== undefined) srvParts.push(`pid ${opts.serverStatus.pid}`);
    if (opts.serverStatus.activeTurns !== undefined) srvParts.push(`${opts.serverStatus.activeTurns} active turns`);
    if (opts.serverStatus.skew) srvParts.push(`skew: ${opts.serverStatus.skew}`);
    lines.push(`  server:    ${srvParts.join(" | ")}`);
  }
  if (opts.pluginsTotalCount !== undefined) {
    lines.push(`  plugins:   ${opts.pluginsEnabledCount ?? 0}/${opts.pluginsTotalCount} enabled`);
  }
  if (opts.agentsCount !== undefined || opts.activeAgent) {
    const agentParts: string[] = [];
    if (opts.agentsCount !== undefined) agentParts.push(`${opts.agentsCount} available`);
    if (opts.activeAgent) agentParts.push(`active: ${opts.activeAgent}`);
    lines.push(`  agents:    ${agentParts.join(" | ")}`);
  }
  lines.push(
    `  git:       ${gitSummary}`,
    `  terminal:  ${opts.terminalCols}x${opts.terminalRows} | truecolor: ${trueColor ? "yes" : "unknown"} | sgr-mouse: ${opts.mouseEnabled ? "on" : "off"} | osc8: ${opts.mono ? "off (mono)" : "on"}`,
    `  snippets:  ${opts.snippetCount} loaded`,
    `  config:    ${getConfigFilePath(opts.configDir)}`,
    `  history:   ${getHistoryFilePath(opts.configDir)}`,
    `  themes:    ${getThemesDir(opts.configDir)}`,
    `  commands:  ${getGlobalCommandsDir(opts.configDir)}`,
  );
  return lines.join("\n");
}
