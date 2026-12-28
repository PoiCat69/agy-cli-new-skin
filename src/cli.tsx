#!/usr/bin/env node
import React from "react";
import { render } from "ink";
import { App } from "./App.tsx";
import { parseAgyModeInput, splitModelIdAndEffort, type AgyEffort, type AgyMode } from "./core/agy-bridge.ts";
import { getThemesDir, loadConfig } from "./core/config.ts";
import { DISABLE_SGR_MOUSE, ENABLE_SGR_MOUSE } from "./core/mouse.ts";
import { loadCustomThemes } from "./core/themes.ts";
import type { ThemeMode } from "./core/tokens.ts";

const argv = process.argv.slice(2);
const flags = new Set(argv);

function getFlagValue(name: string, shortAlias?: string): string | undefined {
  const eqPrefix = `${name}=`;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith(eqPrefix)) {
      return arg.slice(eqPrefix.length);
    }
    if (arg === name || (shortAlias && arg === shortAlias)) {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("-")) {
        return next;
      }
    }
  }
  return undefined;
}

if (flags.has("--help") || flags.has("-h")) {
  process.stdout.write(`agyui — AGY CLI OpenCode-style TUI (Node.js v24 + Ink v8)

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
  --resume=<id>, -r <id>          Resume a saved AGY conversation by ID
  --continue, -c                  Continue most recent conversation
  --sound                         Enable opt-in terminal/OS attention notifications
  --show-thinking                 Show agent thinking sequence (hidden by default)
  --hide-thinking                 Hide agent thinking sequence (default; toggle with /thinking or Ctrl+O)
  --no-mouse                      Disable terminal mouse tracking for native drag-selection
  --no-animations                 Disable shimmer & spinner animations (reduced motion)
  --no-acp                        Skip persistent ACP stdio and use stream-json fallback
  --sandbox                       Enable --sandbox badge & flag when calling agy
  --dangerously-skip-permissions  Enable unsafe permission flag when calling agy
  -h, --help                      Show this help message
`);
  process.exit(0);
}

const saved = loadConfig();
const customThemes = loadCustomThemes(getThemesDir());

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
const resumeId = getFlagValue("--resume", "-r");
const sound = flags.has("--sound") ? true : saved.sound;
const showThinking = flags.has("--hide-thinking")
  ? false
  : flags.has("--show-thinking")
    ? true
    : saved.showThinking;
const animations = flags.has("--no-animations") ? false : saved.animations;
const mouseEnabled = flags.has("--no-mouse") ? false : saved.mouseEnabled;
const isMini = flags.has("--mini");

// Fullscreen alt-screen & SGR mouse buffer management (pemulihan idempoten saat exit / SIGINT)
const useAltScreen = !isMini && process.stdout.isTTY;
if (useAltScreen) {
  process.stdout.write(`\x1b[?1049h\x1b[H${mouseEnabled ? ENABLE_SGR_MOUSE : ""}`);
}

let terminalRestored = false;
const restoreTerminal = () => {
  if (terminalRestored) return;
  terminalRestored = true;
  if (process.stdout.isTTY) {
    process.stdout.write(DISABLE_SGR_MOUSE);
  }
  if (useAltScreen) {
    process.stdout.write("\x1b[?1049l");
  }
  if (process.stdout.isTTY) {
    process.stdout.write("\x1b[?25h");
  }
};

process.on("exit", restoreTerminal);
process.on("SIGINT", () => {
  restoreTerminal();
  process.exit(0);
});
process.on("SIGTERM", () => {
  restoreTerminal();
  process.exit(0);
});

const instance = render(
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
    initialSidebar={saved.sidebar}
    initialDiffView={saved.diffView}
    initialShowThinking={showThinking}
    initialMouseEnabled={mouseEnabled}
    initialScrollStep={saved.scrollStep}
    initialDiffMaxLines={saved.diffMaxLines}
    initialSpinnerPreset={saved.spinnerPreset}
    resumeConversationId={resumeId}
    continueRecent={flags.has("--continue") || flags.has("-c")}
    disableAcp={flags.has("--no-acp")}
    sandbox={flags.has("--sandbox")}
    dangerouslySkipPermissions={flags.has("--dangerously-skip-permissions")}
    customThemes={customThemes}
  />,
  { exitOnCtrlC: false, incrementalRendering: true },
);

void instance.waitUntilExit().then(() => {
  restoreTerminal();
});
