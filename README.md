# agyui

OpenCode-style terminal UI for **Antigravity CLI (`agy`)**, built with **Node.js v24**, **Ink v8**, React 19, and TypeScript.

Features Fullscreen Alt-Screen, Mini Split-Footer (native scrollback), Mono pure-ASCII mode, persistent `agy acp --stdio` integration (with automatic 1-time reconnect & `stream-json` fallback), 35 built-in themes + custom JSON themes, multi-line composer with smart bracketed paste & persistent history, smart auto-unified & expandable diffs, OSC 8 clickable Markdown links, full mouse interactivity with a transcript scrollbar & non-yanking sticky scroll, and editorial-balanced thinking visibility (`Ctrl+O`).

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
| `Ctrl+Left` / `Ctrl+Right` | Jump backward / forward by word |
| `Ctrl+W` / `Ctrl+Backspace` | Delete previous word |
| `Ctrl+U` | Clear current composer line up to cursor |
| `Ctrl+P` | Open Command Palette |
| `Ctrl+O` | Toggle agent thinking sequence (`▸ Thinking · Ctrl+O`) |
| `Ctrl+B` | Toggle right Sidebar |
| `Ctrl+]` | Cycle right pane (`info` / `agents` / `shell`) |
| `Ctrl+T` | Open & focus integrated shell runner |
| `Tab` | Cycle mode (`auto` / `plan` / `accept-edits`) or accept autocomplete |
| `PgUp` / `PgDn` | Scroll conversation transcript (or mouse wheel / scrollbar click) |
| `Esc` | Close modal/dock or cancel active turn |
| `Ctrl+C` | Cancel active turn (press again to quit) |

## Smart Paste & Mouse Interactivity

- **Smart Bracketed Paste**: Pasting `<= 3` lines inserts inline; pasting `>= 4` lines collapses into an editable `[Pasted N lines]` chip that expands verbatim when sent.
- **Full Mouse Coverage (Fullscreen mode)**: Hover and click the Sidebar, ModalPicker, PromptBox footer pills (`mode`, `model`, `effort`, `ctrl+p commands`), `PermissionDock` buttons, `AutocompletePopover` items, expandable diff footers, collapsed thinking chips, the 1-column transcript scrollbar, and the `↓ New messages` jump-to-bottom pill. Run `/mouse off` (or `--no-mouse`) anytime for native terminal drag-selection.

## Slash Commands

`/new`, `/reconnect`, `/model`, `/effort`, `/theme`, `/dark`, `/light`, `/mode`, `/sessions` (`/resume`), `/copy` (`/copy code`), `/expand` (`all` | `collapse`), `/pane`, `/shell`, `/diff`, `/thinking` (`/think`), `/mouse` (`on` | `off`), `/sound`, `/animations`, `/mini`, `/mono`, `/clear`, `/help`, `/exit`.

## Configuration, History & Custom Themes

- Config file: `~/.config/agyui/config.json` (automatically reads legacy `~/.config/agy-tui/config.json` if present)
- Prompt history: `~/.config/agyui/history.json` (capped at 100 entries)
- Custom JSON themes: `~/.config/agyui/themes/*.json`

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
