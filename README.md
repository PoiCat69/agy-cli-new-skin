# agyui

OpenCode-style terminal UI for **Antigravity CLI (`agy`)**, built with **Node.js v24**, **Ink v8**, React 19, and TypeScript.

Features Fullscreen Alt-Screen, Mini Split-Footer (native scrollback), Mono pure-ASCII mode, persistent `agy acp --stdio` integration (with `stream-json` fallback), 35 built-in themes + custom JSON themes, rainbow pixel-art Antigravity logo, mouse-reactive Sidebar & ModalPicker, hide/show thinking sequence, and line-based viewport scrolling.

## Prerequisites

- **Node.js** `>= 24.0.0` (verify with `node -v`)
- **npm** (comes bundled with Node.js)
- **Antigravity CLI (`agy`)** installed and available on your `PATH`

## Installation via npm (Recommended)

Install `agyui` globally directly from GitHub:

```bash
npm install -g github:PoiCat69/agy-cli-new-skin
```

Install a specific version/tag (e.g., **Demo 1**):

```bash
npm install -g github:PoiCat69/agy-cli-new-skin#demo-1
```

Or run it once without installing globally:

```bash
npx github:PoiCat69/agy-cli-new-skin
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

# Start with agent thinking sequence hidden
agyui --hide-thinking

# Show all CLI flags
agyui --help

# Standalone zero-dependency preview (from cloned repo)
npm run preview
```

## Key Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+P` | Open Command Palette |
| `Ctrl+O` | Toggle agent thinking sequence visibility |
| `Ctrl+B` | Toggle right Sidebar |
| `Ctrl+]` | Cycle right pane (`info` / `agents` / `shell`) |
| `Ctrl+T` | Open & focus integrated shell runner |
| `Tab` | Cycle mode (`auto` / `plan` / `accept-edits`) or accept autocomplete |
| `PgUp` / `PgDn` | Scroll conversation transcript (or mouse wheel) |
| `Esc` | Close modal/dock or cancel active turn |
| `Ctrl+C` | Cancel active turn (press again to quit) |

In **Fullscreen mode**, the Sidebar and ModalPicker support mouse hover, click, and wheel scrolling (tabs, `mode`/`effort`/`diff`, `model`, `thinking`, quota refresh, sparkline readout, MCP details, modified file `@` attach, and session resume).

## Slash Commands

`/model`, `/effort`, `/theme`, `/dark`, `/light`, `/mode`, `/sessions` (`/resume`), `/pane`, `/shell`, `/diff`, `/thinking` (`/think`), `/sound`, `/animations`, `/mini`, `/mono`, `/clear`, `/help`, `/exit`.

## Configuration & Custom Themes

- Config file: `~/.config/agyui/config.json` (automatically reads legacy `~/.config/agy-tui/config.json` if present)
- Custom JSON themes: `~/.config/agyui/themes/*.json`

## Update & Uninstall

Update to the latest version from GitHub:

```bash
npm install -g github:PoiCat69/agy-cli-new-skin
```

Uninstall globally:

```bash
npm uninstall -g agyui
```
