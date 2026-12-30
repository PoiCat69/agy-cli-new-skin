#!/usr/bin/env node
import os from "node:os";
import path from "node:path";
import React from "react";
import { render } from "ink";
import { App } from "./App.tsx";
import {
  parseAgyModeInput,
  splitModelIdAndEffort,
  type AgyEffort,
  type AgyMode,
  type AgySessionOptions,
} from "./core/agy-bridge.ts";
import { getThemesDir, loadConfig } from "./core/config.ts";
import { LAYOUT } from "./core/layout.ts";
import { DISABLE_SGR_MOUSE, ENABLE_SGR_MOUSE } from "./core/mouse.ts";
import { loadCustomThemes } from "./core/themes.ts";
import type { ThemeMode } from "./core/tokens.ts";
import { APP_VERSION } from "./core/version.ts";

const argv = process.argv.slice(2);
const flags = new Set(argv);

function getFlagValue(...names: string[]): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    for (const name of names) {
      if (name.startsWith("--") && arg.startsWith(`${name}=`)) {
        const val = arg.slice(name.length + 1);
        return val || undefined;
      }
      if (arg === name) {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("-")) {
          return next;
        }
      }
    }
  }
  return undefined;
}

function getFlagValues(name: string): string[] {
  const values: string[] = [];
  const eqPrefix = `${name}=`;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith(eqPrefix)) {
      const val = arg.slice(eqPrefix.length).trim();
      if (val) values.push(val);
    } else if (arg === name) {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("-")) {
        const val = next.trim();
        if (val) values.push(val);
        i++;
      }
    }
  }
  return values;
}

function main(): void {
  if (flags.has("--version") || flags.has("-v")) {
    process.stdout.write(`agyui v${APP_VERSION}\n`);
    return;
  }

  if (flags.has("--help") || flags.has("-h")) {
    process.stdout.write(`agyui v${APP_VERSION} — AGY CLI OpenCode-style TUI (Node.js v24 + Ink v8)

Usage:
  agyui [options]
  npm start -- [options]

Options:
  --mini                          Start in Mini Split-Footer mode (native scrollback)
  --theme=<name>                  Theme name (35 built-in + custom JSON in ~/.config/agyui/themes)
  --light                         Use light theme variant
  --dark                          Use dark theme variant
  --mono                          Use pure 7-bit ASCII monochrome mode
  --mode=build|auto|plan|accept-edits  AGY execution mode (build=auto)
  --model=<id>                    Target AGY model ID or label
  --effort=<level>                Reasoning effort (none|low|medium|high|xhigh|max)
  --agent=<name>                  Agent for the current AGY session
  --add-dir=<path>                Add a workspace directory (repeatable)
  --resume=<id>, -r <id>          Resume a saved AGY conversation by ID
  --conversation=<id>             Alias for --resume / -r
  --continue, -c                  Continue most recent conversation
  --project=<id|name>             Project ID or name for the current AGY session
  --server                        Attach to a running shared local AGY CLI server
  --no-server                     Run with an embedded language server (no shared server)
  --sound                         Enable opt-in terminal/OS attention notifications
  --show-thinking                 Show agent thinking sequence (hidden by default)
  --hide-thinking                 Hide agent thinking sequence (default; toggle with /thinking or Ctrl+O)
  --no-mouse                      Disable terminal mouse tracking for native drag-selection
  --no-animations                 Disable shimmer & spinner animations (reduced motion)
  --no-acp                        Skip persistent ACP stdio and use stream-json fallback
  --sandbox                       Enable --sandbox badge & flag when calling agy
  --dangerously-skip-permissions  Enable unsafe permission flag when calling agy
  -v, --version                   Show agyui version
  -h, --help                      Show this help message
`);
    return;
  }

  const saved = loadConfig();
  const legacyThemes =
    !process.env.AGYUI_CONFIG_DIR && !process.env.AGY_TUI_CONFIG_DIR
      ? loadCustomThemes(path.join(os.homedir(), ".config", "agy-tui", "themes"))
      : {};
  const customThemes = { ...legacyThemes, ...loadCustomThemes(getThemesDir()) };

  const rawMode = getFlagValue("--mode");
  const mode: AgyMode = (rawMode ? parseAgyModeInput(rawMode) : null) ?? saved.mode;

  const rawEffort = getFlagValue("--effort");
  const rawModel = getFlagValue("--model");
  const parsedModel = splitModelIdAndEffort(rawModel ?? saved.model);
  const validEfforts: readonly AgyEffort[] = ["none", "low", "medium", "high", "xhigh", "max"];
  const effort: AgyEffort = validEfforts.includes(rawEffort as AgyEffort)
    ? (rawEffort as AgyEffort)
    : rawModel && parsedModel.embeddedEffort && validEfforts.includes(parsedModel.embeddedEffort)
      ? parsedModel.embeddedEffort
      : saved.effort;

  const themeMode: ThemeMode = flags.has("--light")
    ? "light"
    : flags.has("--dark")
      ? "dark"
      : saved.themeMode;

  const themeName = getFlagValue("--theme") ?? saved.theme;
  const model = parsedModel.baseModelId || saved.model;
  const resumeId = getFlagValue("--resume", "-r", "--conversation");
  const agent = getFlagValue("--agent");
  const addDirs = getFlagValues("--add-dir");
  const project = getFlagValue("--project");

  let serverMode: AgySessionOptions["serverMode"];
  for (const arg of argv) {
    if (arg === "--server") serverMode = "attach";
    else if (arg === "--no-server") serverMode = "embedded";
  }

  const sound = flags.has("--sound") ? true : saved.sound;
  const showThinking = flags.has("--hide-thinking")
    ? false
    : flags.has("--show-thinking")
      ? true
      : saved.showThinking;
  const animations = flags.has("--no-animations") ? false : saved.animations;
  const mouseEnabled = flags.has("--no-mouse") ? false : saved.mouseEnabled;
  const isMini = flags.has("--mini");
  const startupCols = process.stdout.columns || Number(process.env.COLUMNS) || 80;
  // Don't let persisted `sidebar: "show"` hijack narrow startups into a fullscreen Sidebar hiding Home/logo
  const initialSidebar =
    saved.sidebar === "show" && startupCols < LAYOUT.PANEL_INLINE_THRESHOLD
      ? "auto"
      : saved.sidebar;

  // Fullscreen alt-screen & SGR mouse buffer management (tracked live across runtime `/mini` toggles)
  let inAltScreen = !isMini && Boolean(process.stdout.isTTY);
  if (inAltScreen) {
    process.stdout.write(`\x1b[?1049h\x1b[H${mouseEnabled ? ENABLE_SGR_MOUSE : ""}`);
  }

  let terminalRestored = false;
  const restoreTerminal = () => {
    if (terminalRestored) return;
    terminalRestored = true;
    if (process.stdout.isTTY) {
      process.stdout.write(DISABLE_SGR_MOUSE);
    }
    if (inAltScreen) {
      inAltScreen = false;
      process.stdout.write("\x1b[?1049l");
    }
    if (process.stdout.isTTY) {
      process.stdout.write("\x1b[?25h");
    }
  };

  let appCleanup: (() => void) | null = null;
  let instance: ReturnType<typeof render> | null = null;
  let shuttingDown = false;

  const shutdownOnSignal = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      appCleanup?.();
    } catch {
      // Ignore cleanup errors during signal shutdown
    }
    try {
      instance?.unmount();
    } catch {
      // Ignore unmount errors during signal shutdown
    }
    const finishExit = () => {
      restoreTerminal();
      process.exit(0);
    };
    if (!instance) {
      finishExit();
      return;
    }
    const forceTimer = setTimeout(finishExit, 250);
    forceTimer.unref();
    void instance
      .waitUntilExit()
      .catch(() => {})
      .finally(() => {
        clearTimeout(forceTimer);
        // Yield one macrotask so React 19 passive useEffect cleanups flush before exit
        setImmediate(finishExit);
      });
  };

  process.on("exit", restoreTerminal);
  process.on("SIGINT", shutdownOnSignal);
  process.on("SIGTERM", shutdownOnSignal);

  instance = render(
    <App
      initialMini={isMini}
      initialThemeName={themeName}
      initialThemeMode={themeMode}
      initialMono={flags.has("--mono")}
      initialMode={mode}
      initialModel={model}
      initialEffort={effort}
      initialSound={sound}
      initialSoundVolume={saved.soundVolume}
      initialCustomSoundPath={saved.customSoundPath}
      initialAnimations={animations}
      initialSidebar={initialSidebar}
      initialDiffView={saved.diffView}
      initialShowThinking={showThinking}
      initialMouseEnabled={mouseEnabled}
      initialScrollStep={saved.scrollStep}
      initialDiffMaxLines={saved.diffMaxLines}
      initialSpinnerPreset={saved.spinnerPreset}
      resumeConversationId={resumeId}
      continueRecent={flags.has("--continue") || flags.has("-c")}
      agent={agent}
      addDirs={addDirs.length > 0 ? addDirs : undefined}
      project={project}
      serverMode={serverMode}
      disableAcp={flags.has("--no-acp")}
      sandbox={flags.has("--sandbox")}
      dangerouslySkipPermissions={flags.has("--dangerously-skip-permissions")}
      onAltScreenChange={(active) => {
        inAltScreen = active;
      }}
      onRegisterCleanup={(fn) => {
        appCleanup = fn;
      }}
      customThemes={customThemes}
    />,
    { exitOnCtrlC: false, incrementalRendering: true },
  );

  void instance.waitUntilExit().then(() => {
    if (shuttingDown) return;
    try {
      appCleanup?.();
    } catch {
      // Ignore cleanup errors on normal exit
    }
    restoreTerminal();
  });
}

main();
