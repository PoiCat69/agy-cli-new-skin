# agyui

OpenCode-style terminal UI for **Antigravity CLI (`agy`)**, built with **Node.js v24**, **Ink v8**, React 19, and TypeScript.

Features Fullscreen Alt-Screen, Mini Split-Footer (native scrollback), Mono pure-ASCII mode, persistent `agy acp --stdio` integration (with automatic 1-time reconnect & `stream-json` fallback), 35 built-in themes + custom JSON themes with live preview, interactive top **Session Tab Bar**, automatic fullscreen right pane below 108 columns, OpenCode-style **Plan & Build** workflow (`Tab` toggle, clickable `Plan ready` handoff bar, `/plan`, `/build`), interactive **MCP Servers** modal (`/mcp` or Sidebar click), multi-line composer with FIFO queueing, undo/redo, smart bracketed paste, `$EDITOR` compose & persistent history, clickable `[#N copy]` code badges, `Ctrl+F` transcript search, Markdown export, custom `.agyui/commands/*.md` snippets, Git status pill, `/doctor`, `F1` shortcuts modal, and full Yoga-measured mouse interactivity.

## Prerequisites

- **Node.js** `>= 24.0.0` (verify with `node -v`)
- **npm** (comes bundled with Node.js)
- **Antigravity CLI (`agy`)** installed and available on your `PATH` *(shows an actionable banner if missing)*

## Installation via npm (Recommended)

Install `agyui` globally:

```bash
npm i -g agyui
```

Or install locally in a project and run with `npx agyui`:

```bash
npm i agyui
```

Or run it once without installing globally:

```bash
npx agyui
```

Install directly from GitHub:

```bash
npm i -g github:PoiCat69/agy-cli-new-skin
```

## Installation from Source (Development)

```bash
git clone https://github.com/PoiCat69/agy-cli-new-skin.git
cd agy-cli-new-skin
npm install
npm link
```

After `npm link`, you can run `agyui` from any directory.

## Usage & Modes

```bash
# Default Fullscreen Alt-Screen TUI
agyui

# Mini Split-Footer mode (preserves native terminal scrollback)
agyui --mini

# Pure 7-bit ASCII monochrome mode
agyui --mono

# Light mode with a built-in theme
agyui --theme=tokyonight --light

# Start directly in Build mode (accepts --mode=build|auto|plan|accept-edits)
agyui --mode=build

# Show agent thinking sequence expanded (hidden by default)
agyui --show-thinking

# Disable mouse tracking for effortless native drag-selection
agyui --no-mouse

# Show all CLI flags
agyui --help

# Standalone zero-dependency preview (from cloned repo)
npm run preview
```

## Key Shortcuts

| Shortcut | Action |
| --- | --- |
| `Shift+Enter` / `Alt+Enter` / `Ctrl+J` | Insert newline in multi-line composer (auto-grows up to 6 lines) |
| `Up` / `Down` | Move across composer lines, or recall persistent prompt history |
| `Ctrl+R` | Fuzzy reverse prompt history search modal |
| `Ctrl+Z` / `Ctrl+Y` | Composer undo / redo |
| `Ctrl+G` | Open current prompt in external `$EDITOR` (`VISUAL`/`EDITOR`/`code --wait`/`notepad`) |
| `Alt+Up` | Pop latest queued follow-up prompt back into the composer |
| `Ctrl+Left` / `Ctrl+Right` | Jump backward / forward by word |
| `Ctrl+W` / `Ctrl+Backspace` | Delete previous word |
| `Ctrl+U` | Clear current composer line up to cursor |
| `Ctrl+F` | In-transcript search bar (`Enter`/`n` next, `Shift+Enter`/`N` prev, `Esc` close) |
| `Ctrl+Up` / `Ctrl+Down` | Jump to previous / next user turn |
| `F1` | Toggle categorized Keyboard & Mouse Shortcuts modal (`/keys`) |
| `Ctrl+P` | Open Command Palette |
| `Ctrl+O` | Toggle agent thinking sequence (`▸ Thinking · Ctrl+O`) |
| `Ctrl+B` | Toggle right Sidebar |
| `Ctrl+]` | Cycle right pane (`info` / `agents` / `shell`) |
| `Ctrl+T` | Open & focus integrated shell runner |
| `Tab` | Toggle Build / Plan mode (or accept autocomplete; `/mode accept-edits` still available) |
| `PgUp` / `PgDn` | Scroll conversation transcript (or mouse wheel / scrollbar click) |
| `Esc` | Close modal/dock/search or cancel active turn |
| `Ctrl+C` | Cancel active turn (press again to quit) |

## Smart Paste, Queueing & Mouse Interactivity

- **FIFO Message Queueing**: Keep typing and press `Enter` while AGY is mid-turn to queue follow-up prompts; click the `Queued (N)` chip or press `Alt+Up` to pull the latest queued prompt back into the editor.
- **Smart Bracketed Paste**: Pasting `<= 3` lines inserts inline; pasting `>= 4` lines collapses into an editable `[Pasted N lines]` chip that expands verbatim when sent. Click any chip (or run `/paste`) to preview it, or `/paste expand` to expand inline.
- **Plan & Build Workflow**: Press `Tab` to toggle between **Build** (`auto`) and **Plan** (`plan`) modes, or use `/plan [prompt]` and `/build [instructions]` (and `--mode=build`). After Plan-mode responses, a clickable `Plan ready` handoff bar appears with `[Build & Execute]` and `[Dismiss]` actions.
- **Interactive MCP Servers Modal**: Run `/mcp` or click the Sidebar `MCP (N)` header/rows to open a searchable modal showing `Connected ✓` / `Disabled ×` status; press `Space`, `Enter`, or click to toggle servers live (`agy mcp enable|disable <name>`) without closing the modal.
- **Full Mouse Coverage (Fullscreen mode)**: Exact Yoga-measured hover and click across the Sidebar (including clickable MCP header/rows and progress bars), ModalPicker (live `/theme` preview, close button, footer actions), ShortcutsModal & PreviewModal (`e expand inline`), ToastNotification (hover-to-pause & click-to-dismiss), `Plan ready` handoff bar, PromptBox (click-to-position cursor in multi-line input, `tab mode`, `model`, `effort`, `badge`, `ctrl+p commands`), BottomBar pills, FindBar controls, `PermissionDock` buttons, `AutocompletePopover` items (including inline slash-command arguments), per-code-block `[#N copy]` badges, expandable diff footers, collapsed thinking chips/headers, the 1-column transcript scrollbar (click & drag), preflight `[dismiss]`, and the `↓ New messages` jump-to-bottom pill. Shift+click or Right-click a Sidebar `Modified (N)` file to preview its `git diff`. Run `/mouse off` (or `--no-mouse`) anytime for native terminal drag-selection.

## Slash Commands

`/new`, `/reconnect`, `/plan` (`[prompt]`), `/build` (`[instructions]`), `/mcp`, `/agents`, `/plugins`, `/server`, `/model`, `/effort`, `/theme`, `/dark`, `/light`, `/mode`, `/sessions` (`/resume`), `/copy` (`reply` | `code` | `code <N>`), `/find` (`[query]`), `/export` (`[file.md]`), `/edit`, `/paste` (`[expand]`), `/expand` (`all` | `collapse`), `/pane`, `/shell`, `/diff` (`auto` | `split` | `unified`), `/thinking` (`/think`), `/mouse` (`on` | `off`), `/sound`, `/animations`, `/git`, `/doctor`, `/keys`, `/mini`, `/mono`, `/clear`, `/help`, `/exit`.

## Configuration, History, Custom Themes & Snippets

- Config file: `~/.config/agyui/config.json` (automatically reads legacy `~/.config/agy-tui/config.json` if present)
  - Supports `scrollStep` (default `3`, range `1..12`) and `diffMaxLines` (default `20`, range `5..200`)
- Prompt history: `~/.config/agyui/history.json` (capped at 100 entries)
- Custom JSON themes: `~/.config/agyui/themes/*.json`
- Custom slash command snippets: `~/.config/agyui/commands/*.md` and `<cwd>/.agyui/commands/*.md` (project overrides global; supports `$ARGUMENTS` expansion)
- Disable background npm update check: set `AGYUI_NO_UPDATE_CHECK=1`

## Development & Verification

```bash
npm run typecheck
npm test
npm run preview:static
```

See [CHANGELOG.md](CHANGELOG.md) for release notes and [LICENSE](LICENSE) for license details (MIT).

## Update & Uninstall

Update to the latest version:

```bash
npm i -g agyui@latest
```

Uninstall globally:

```bash
npm uninstall -g agyui
```
