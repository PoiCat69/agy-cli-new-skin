// config.ts
// Konfigurasi persisten agyui di ~/.config/agyui/config.json
// dan direktori tema kustom ~/.config/agyui/themes/*.json

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AgyEffort, AgyMode } from "./agy-bridge.ts";
import { splitModelIdAndEffort } from "./agy-bridge.ts";
import type { DiffViewMode } from "./layout.ts";
import type { ThemeMode } from "./tokens.ts";

export interface AgyTuiConfig {
  theme: string;
  themeMode: ThemeMode;
  mode: AgyMode;
  model: string;
  effort: AgyEffort;
  spinnerPreset: string;
  animations: boolean;
  sound: boolean;
  soundVolume: number;
  customSoundPath?: string;
  sidebar: "auto" | "show" | "hide";
  diffView: "auto" | DiffViewMode;
  showThinking: boolean;
  mouseEnabled: boolean;
  scrollStep: number;
  diffMaxLines: number;
}

export const DEFAULT_CONFIG: AgyTuiConfig = {
  theme: "agy-opencode",
  themeMode: "dark",
  mode: "auto",
  model: "gemini-4-neon",
  effort: "high",
  spinnerPreset: "block-soft-slide",
  animations: true,
  sound: false, // Opt-in secara default sesuai keputusan /grill-me #7
  soundVolume: 0.7,
  sidebar: "auto",
  diffView: "auto",
  showThinking: false, // Editorial balanced: hidden by default, toggle with Ctrl+O or /thinking
  mouseEnabled: true,
  scrollStep: 3,
  diffMaxLines: 20,
};

const VALID_MODES = new Set<AgyMode>(["auto", "plan", "accept-edits"]);
const VALID_EFFORTS = new Set<AgyEffort>(["none", "low", "medium", "high", "xhigh", "max"]);
const VALID_SIDEBAR = new Set(["auto", "show", "hide"]);
const VALID_DIFF = new Set(["auto", "split", "unified"]);

export function getConfigDir(overrideDir?: string): string {
  if (overrideDir) return overrideDir;
  if (process.env.AGYUI_CONFIG_DIR) return process.env.AGYUI_CONFIG_DIR;
  if (process.env.AGY_TUI_CONFIG_DIR) return process.env.AGY_TUI_CONFIG_DIR;
  return path.join(os.homedir(), ".config", "agyui");
}

export function getConfigFilePath(overrideDir?: string): string {
  return path.join(getConfigDir(overrideDir), "config.json");
}

export function getThemesDir(overrideDir?: string): string {
  return path.join(getConfigDir(overrideDir), "themes");
}

function sanitizeConfig(raw: unknown): AgyTuiConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const vol = typeof obj.soundVolume === "number" && Number.isFinite(obj.soundVolume)
    ? Math.max(0, Math.min(1, obj.soundVolume))
    : DEFAULT_CONFIG.soundVolume;

  return {
    theme: typeof obj.theme === "string" && obj.theme.trim() ? obj.theme.trim() : DEFAULT_CONFIG.theme,
    themeMode: obj.themeMode === "light" || obj.themeMode === "dark" ? obj.themeMode : DEFAULT_CONFIG.themeMode,
    mode: VALID_MODES.has(obj.mode as AgyMode) ? (obj.mode as AgyMode) : DEFAULT_CONFIG.mode,
    model:
      typeof obj.model === "string" && obj.model.trim()
        ? splitModelIdAndEffort(obj.model.trim()).baseModelId || DEFAULT_CONFIG.model
        : DEFAULT_CONFIG.model,
    effort: VALID_EFFORTS.has(obj.effort as AgyEffort) ? (obj.effort as AgyEffort) : DEFAULT_CONFIG.effort,
    spinnerPreset:
      typeof obj.spinnerPreset === "string" && obj.spinnerPreset.trim()
        ? obj.spinnerPreset.trim()
        : DEFAULT_CONFIG.spinnerPreset,
    animations: typeof obj.animations === "boolean" ? obj.animations : DEFAULT_CONFIG.animations,
    sound: typeof obj.sound === "boolean" ? obj.sound : DEFAULT_CONFIG.sound,
    soundVolume: vol,
    customSoundPath:
      typeof obj.customSoundPath === "string" && obj.customSoundPath.trim()
        ? obj.customSoundPath.trim()
        : undefined,
    sidebar: VALID_SIDEBAR.has(String(obj.sidebar))
      ? (obj.sidebar as AgyTuiConfig["sidebar"])
      : DEFAULT_CONFIG.sidebar,
    diffView: VALID_DIFF.has(String(obj.diffView))
      ? (obj.diffView as AgyTuiConfig["diffView"])
      : DEFAULT_CONFIG.diffView,
    showThinking: typeof obj.showThinking === "boolean" ? obj.showThinking : DEFAULT_CONFIG.showThinking,
    mouseEnabled: typeof obj.mouseEnabled === "boolean" ? obj.mouseEnabled : DEFAULT_CONFIG.mouseEnabled,
    scrollStep:
      typeof obj.scrollStep === "number" && Number.isFinite(obj.scrollStep)
        ? Math.max(1, Math.min(12, Math.round(obj.scrollStep)))
        : DEFAULT_CONFIG.scrollStep,
    diffMaxLines:
      typeof obj.diffMaxLines === "number" && Number.isFinite(obj.diffMaxLines)
        ? Math.max(5, Math.min(200, Math.round(obj.diffMaxLines)))
        : DEFAULT_CONFIG.diffMaxLines,
  };
}

/** Muat config persisten dengan fallback otomatis ke ~/.config/agy-tui/config.json jika ada */
export function loadConfig(overrideDir?: string): AgyTuiConfig {
  const filePath = getConfigFilePath(overrideDir);
  if (!fs.existsSync(filePath)) {
    if (!overrideDir && !process.env.AGYUI_CONFIG_DIR && !process.env.AGY_TUI_CONFIG_DIR) {
      const legacyPath = path.join(os.homedir(), ".config", "agy-tui", "config.json");
      if (fs.existsSync(legacyPath)) {
        try {
          const text = fs.readFileSync(legacyPath, "utf8");
          return sanitizeConfig(JSON.parse(text));
        } catch {
          return { ...DEFAULT_CONFIG };
        }
      }
    }
    return { ...DEFAULT_CONFIG };
  }
  try {
    const text = fs.readFileSync(filePath, "utf8");
    return sanitizeConfig(JSON.parse(text));
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

/** Simpan config persisten secara atomik ke ~/.config/agyui/config.json */
export function saveConfig(
  patch: Partial<AgyTuiConfig>,
  overrideDir?: string,
): AgyTuiConfig {
  const dir = getConfigDir(overrideDir);
  const filePath = getConfigFilePath(overrideDir);
  const current = loadConfig(overrideDir);
  const merged = sanitizeConfig({ ...current, ...patch });
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(getThemesDir(overrideDir), { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(merged, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, filePath);
  } catch {
    // Jangan gagalkan UI jika direktori config read-only
  }
  return merged;
}
