# Changelog

All notable changes to **agyui** are documented in this file.

## [0.3.6] - 2026-12-30

### Added
- **Interactive Top Session Tab Bar (`src/components/SessionTabBar.tsx`, `src/core/mouse.ts`, `src/App.tsx`)**:
  - 1-row top tab bar featuring `New session`, recent conversation tabs, `+ New session` pill, horizontal mouse-wheel & arrow scrolling, and right-click `/sessions` menu with full SGR 1006 mouse support.
- **Automatic Fullscreen Right Pane `< 108` cols (`FR-04`, `src/App.tsx`, `src/core/layout.ts`)**:
  - Automatically promotes the right pane to fullscreen below `PANEL_INLINE_THRESHOLD = 108` columns with clickable `esc`, `Esc`/`Ctrl+B` exit, live resize handling, and automatic `PermissionDock` yield.
- **FR-09 CLI Flags & Control-Plane Commands (`src/cli.tsx`, `src/core/agy-control.ts`, `src/App.tsx`)**:
  - Added `--agent`, repeatable `--add-dir`, `--conversation`, `--project`, `--server`/`--no-server`, and `-v`/`--version` flags, plus `/agents`, `/plugins`, `/server`, and expanded `/doctor` commands with ANSI-safe output parsing.
- **Grapheme Display-Width & Version Single Source of Truth (`src/core/text-width.ts`, `src/core/version.ts`)**:
  - Grapheme/ZWJ/VS16-aware display-width helpers matching Ink v8 rendering, and centralized `APP_VERSION` derived directly from `package.json`.
- **Lightweight Unicode LaTeX/Math & Mermaid Rendering (`FR-08`, `src/core/markdown-parser.ts`, `src/components/MarkdownView.tsx`)**:
  - Zero-dependency rendering for LaTeX math and Mermaid `flowchart`/`graph`/`sequenceDiagram` blocks in transcripts.

### Fixed
- **Rainbow Antigravity `"A"` Logo Visibility (`src/App.tsx`, `src/cli.tsx`)**:
  - Restored empty-state `<AgyLogo />` rendering when saved config has `"sidebar": "show"` (and downgraded persisted `"sidebar": "show"` to `"auto"` on `< 108`-column launches).
- **Signal Forwarding & Runtime `/mini` Cleanup (`bin/agyui.mjs`, `src/cli.tsx`)**:
  - Forwarded `SIGINT`/`SIGTERM` cleanly with escalation via `spawn` and tracked runtime `/mini` alt-screen transitions for synchronous exit cleanup.
- **ACP, Bridge, Diff & Stdin Hardening (`src/core/acp-client.ts`, `src/core/agy-bridge.ts`, `src/core/diff-parser.ts`, `src/core/mouse.ts`)**:
  - Guarded ACP `child.stdin` against `EPIPE`, prevented post-abort emits in `runAgyTurnStream`, switched `buildUnifiedDiffText` to LCS with real `git diff` metadata/deleted-file paths, and decoded split multi-byte UTF-8 stdin chunks with `StringDecoder("utf8")`.
- **UI, Search, Narrow-Viewport & Markdown Edge Cases (`src/App.tsx`, `src/components/Sidebar.tsx`, `src/components/MarkdownView.tsx`, `src/components/DiffViewer.tsx`, `src/components/Overlays.tsx`)**:
  - Fixed Home `Ctrl+F`/`/find` freeze, false `↓ New messages` badge when expanding thinking/diffs while idle, fullscreen `ToastNotification` tab-bar overlap, narrow `Sidebar`/ZWJ/VS16 padding, narrow `MarkdownView`/`DiffViewer`/`20x12` App Toast borders, `ModalPicker` narrow chrome wrapping, `MarkdownView` blockquote/heading `Ctrl+F` highlight wrapping, and LaTeX/Mermaid parsing edge cases (inline/unclosed `$$`, closing trailing prose, CommonMark backtick info strings, `\left\{...\right\}`, `--mono` escaped braces, `\$$`/`\\$`).

## [0.3.5] - 2026-12-28

### Added
- **Plan & Build Workflow (`src/App.tsx`, `src/core/agy-bridge.ts`, `src/core/mouse.ts`, `src/cli.tsx`)**:
  - `Tab` now toggles between **Build** (`auto`) and **Plan** (`plan`) modes directly (matching OpenCode; `/mode accept-edits` and `--mode=accept-edits` remain supported, and `--mode=build` is now accepted).
  - Clickable Yoga-measured `Plan ready` handoff bar with `[Build & Execute]` and `[Dismiss]` actions after Plan-mode responses (switches to Build mode and executes the plan in one click).
  - `/plan [prompt]` and `/build [instructions]` slash commands.
  - Colored assistant response mode attribution footers (`Plan · <model> · <dur>s` / `Build · <model> · <dur>s`).
- **Interactive MCP Servers Modal (`src/App.tsx`, `src/components/Selectors.tsx`, `src/components/Sidebar.tsx`, `src/core/agy-control.ts`)**:
  - OpenCode-style searchable **MCP Servers** modal via `/mcp` or clicking the Sidebar `MCP (N)` header/rows, showing `Connected ✓` / `Disabled ×` badges and toggling servers live via `Space`/`Enter`/click (`agy mcp enable|disable <name>`) without closing the modal.
  - Sidebar `MCP (N)` rows redesigned with status dots (`• name`) and right-aligned `Connected`/`Disabled` labels.
- **Universal Yoga-Measured Mouse Interactivity (`src/App.tsx`, `src/core/mouse.ts`, `src/components/Overlays.tsx`, `src/components/InfoModals.tsx`)**:
  - Exact Yoga `measureElement` hit-testing across all interactive UI surfaces: `PromptBox` (click-to-position cursor in multi-line input, `tab mode`, `badge`), `ToastNotification` (hover-to-pause & click-to-dismiss without click-through), `ModalDialog`/`ModalPicker`/`ShortcutsModal`/`PreviewModal` (close button, footer action, `e expand inline`), `BottomBar` pills, `FindBar` controls, `Queued` chip, `JumpBottom` pill, `Scrollbar` click & drag, `Thinking` chip/header toggle, and preflight `[dismiss]` + Sidebar Y-offset alignment.
- **Sidebar Inline Progress Bars (`src/components/Sidebar.tsx`, `src/core/agy-control.ts`)**:
  - Inline Quota and Context (`ctx:`) progress bars in the Sidebar, plus `weekly` quota label fix.

### Fixed
- **Windows ConPTY PromptBox Thinking Twitch (`src/core/motion.ts`, `src/components/Spinner.tsx`, `src/components/PromptBox.tsx`, `src/components/TitleShimmer.tsx`, `src/cli.tsx`, `src/App.tsx`)**:
  - BMP-safe `quadrant-orbit` spinner fallback on `win32` (avoids wide astral glyphs shifting line widths), fixed 1-row `Spinner`/`PromptBox` footer containment, Session flex overflow containment, Ink `incrementalRendering: true`, slower `TitleShimmer` cadence on `win32`, and throttled/suppressed streaming redraws during hidden thinking.
- `ShortcutsModal` height clamping on short terminals so it never collides with the bottom bar.
- Stale `agyMode` closure fix when executing turns via `[Build & Execute]` or `/plan <prompt>`.

### Changed
- Session and Mini `PromptBox` now span full width (Home screen remains centered at max 75 columns).
- ACP `clientInfo.version` bumped to `0.3.5`.

## [0.3.0] - 2026-12-27 (Demo 0.3.0)

### Added
- **Composer Power Tools (`src/core/composer.ts`, `src/core/autocomplete.ts`)**:
  - **FIFO message queueing**: Keep typing and press `Enter` while AGY is mid-turn to queue follow-up prompts; displays a clickable `Queued (N) · Alt+Up edit` chip above `PromptBox`, auto-drains FIFO on turn end, and `Alt+Up` (or clicking the chip) pops the latest queued prompt back into the composer.
  - **Reverse history search (`Ctrl+R`)**: Fuzzy-search deduplicated prompt history inside a large modal picker and load any entry back into `PromptBox`.
  - **Composer undo / redo (`Ctrl+Z` / `Ctrl+Y`)**: 100-snapshot undo/redo stack covering typing, deletes, `Ctrl+W`/`Ctrl+U`, paste, external editor edits, history recall, and queue pop-back.
  - **Inline slash-command argument autocomplete**: Autocomplete arguments directly inside `AutocompletePopover` for `/theme`, `/model`, `/effort`, `/diff`, `/mode`, `/mouse`, `/copy`, `/expand`, `/thinking`, and `/paste`.
  - **Paste chip inspector (`/paste [expand]` & click)**: Click any `[Pasted N lines]` chip (or run `/paste`) to preview it in a scrollable modal (`e` expands inline); `/paste expand` expands directly in place.
  - **External editor compose (`Ctrl+G` / `/edit`)**: Opens the current prompt in `$VISUAL` / `$EDITOR` (falling back to `code --wait`, `notepad.exe` on Windows, or `vi` on POSIX) with clean alt-screen, SGR mouse, and raw-mode suspend/restore.
- **Transcript Search, Code Copy & Export (`src/core/transcript-tools.ts`, `src/core/clipboard.ts`, `src/components/MarkdownView.tsx`)**:
  - **Per-code-block `[#N copy]` badges & `/copy code <N>`**: Every fenced code block shows a clickable right-aligned `[#N copy]` header badge numbered globally across the session.
  - **In-transcript search (`Ctrl+F` / `/find [query]`)**: Inline search bar with match counter (`1/N`), highlighted matches across user/assistant/system/error messages (pure-ASCII inverse in `--mono`), and `Enter`/`n` next & `Shift+Enter`/`N` previous navigation.
  - **Turn-to-turn jumping (`Ctrl+Up` / `Ctrl+Down`)**: Skip straight between user messages across long transcripts and diffs.
  - **Session Markdown export (`/export [file.md]`)**: Exports session metadata, turns, collapsible thinking blocks, tool rows, and fenced diffs (defaults to `./agyui-session-YYYYMMDD-HHmm.md`).
- **Workflow, Git, Custom Snippets & Diagnostics (`src/core/snippets.ts`, `src/core/diagnostics.ts`, `src/components/Sidebar.tsx`)**:
  - **Git branch & dirty pill**: Compact `⎇ main *N` (`git:main *N` in `--mono`) indicator in the bottom bar, refreshed on startup, after each turn, and on `/git`.
  - **Custom slash snippets**: Loads reusable Markdown templates from `~/.config/agyui/commands/*.md` and `<cwd>/.agyui/commands/*.md` (project overrides global; supports safe `$ARGUMENTS` expansion).
  - **Sidebar context warnings & diff preview**: Colors the existing `ctx:` row orange at `>= 75%` and red at `>= 90%` (with `!` marker), and Shift+click / Right-click on `Modified (N)` items opens a scrollable `git diff` preview modal (preserving `hitTestSidebar` row geometry).
  - **`/doctor` diagnostic report**: One-screen transcript report with `agyui`/Node/`agy` versions, ACP handshake latency, MCP enabled counts, Git status, terminal capabilities (TrueColor, SGR mouse, OSC 8), snippet count, and config paths.
  - **24h-cached npm update check**: Non-blocking daily check against `registry.npmjs.org/agyui/latest` (skipped when `AGYUI_NO_UPDATE_CHECK=1` or in test mode), displaying a subtle footer hint when a newer version is available.
- **Visual Polish & Config Ergonomics (`src/components/InfoModals.tsx`, `src/core/config.ts`, `src/core/mouse.ts`)**:
  - **Live `/theme` preview**: Previews themes live as you arrow/hover/wheel through the picker; `Enter` saves and `Esc` / outside-click reverts.
  - **Categorized shortcuts modal (`F1` / `/keys`)**: Clean 4-group keyboard & mouse cheatsheet (intercepts terminal `F1` sequences directly in `attachStdinInterceptor`).
  - **Config settings**: Added `scrollStep` (default `3`, range `1..12`) and `diffMaxLines` (default `20`, range `5..200`) to `~/.config/agyui/config.json`.

### Changed
- ACP `clientInfo.version` bumped to `0.3.0`.
- `/diff` now accepts explicit `auto | split | unified` arguments in addition to cycling.
- `/help` updated to list all new `0.3.0` commands and shortcuts.

## [0.2.0] - 2026-12-27 (Demo 0.2.0)

### Added
- **Multi-line Composer & Smart Input (`src/core/composer.ts`, `src/core/history.ts`)**:
  - `Shift+Enter` / `Alt+Enter` / `Ctrl+J` inserts newlines and auto-grows up to 6 visible lines (`flexShrink={0}` keeps the composer from ever being compressed).
  - Smart bracketed paste (`usePaste`): pastes `<= 3` lines expand inline; pastes `>= 4` lines collapse into an editable `[Pasted N lines]` chip (expanded verbatim on submit, including `$1`/`$$` sequences).
  - Persistent prompt history (`Up`/`Down` arrows) saved to `~/.config/agyui/history.json` (capped at 100 entries with consecutive deduplication).
  - Word-level editing shortcuts: `Ctrl+Left` / `Ctrl+Right`, `Ctrl+W` / `Ctrl+Backspace`, and `Ctrl+U` (clear current line).
- **Editorial Balanced Transcript Readability**:
  - Smart `DiffViewer`: auto-switches pure-add and pure-delete diffs (new/deleted files) to full-width `(auto-unified)` view; compact 20-line preview with expandable `… +N more lines (click or /expand)` footer and `/expand [all|collapse]`.
  - Clickable **OSC 8** hyperlinks for Markdown `[label](url)` links (control-char safe, pure 7-bit ASCII fallback in `--mono`).
  - Relative tool file paths (normalizing `file:///` URIs and Windows separators to POSIX relative paths) and live elapsed timers for active tool calls.
  - Resumed session divider (`─── Resumed session: <title> ───`).
- **Full Mouse Coverage, Scrollbar & Copy (`src/core/clipboard.ts`, `src/core/mouse.ts`)**:
  - Mouse hover and click on PromptBox footer pills (`mode`, `model`, `effort`, `ctrl+p commands`), `PermissionDock` buttons, `AutocompletePopover` items, expandable diff footers, and collapsed thinking chips.
  - 1-column vertical transcript scrollbar with click-to-jump and non-yanking sticky scroll during streaming (shows clickable `↓ New messages (-NL)` pill directly below the transcript viewport instead of yanking back to bottom).
  - `/copy` and `/copy code` slash commands to copy the last assistant reply or last fenced code block to the OS clipboard.
  - `/mouse [on|off]` slash command and `--no-mouse` CLI flag to toggle mouse tracking for native drag-selection.
- **Session Reliability & Onboarding**:
  - `/new` starts a fresh ACP session cleanly and clears transcript, modified files, context usage, and diff expansions.
  - `/reconnect` manually reconnects persistent ACP stdio; unexpected drops automatically attempt a 1-time reconnect (resuming the previous session) before falling back to `stream-json`.
  - Preflight check for `agy` on `PATH` with an actionable, dismissible onboarding banner if missing.
- **Release Hygiene & CI**:
  - Added MIT `LICENSE`, `CHANGELOG.md`, and cross-platform GitHub Actions CI (`.github/workflows/ci.yml` on `ubuntu-latest` and `windows-latest` with Node 24).

### Changed
- **Thinking sequence hidden by default**: `DEFAULT_CONFIG.showThinking` is now `false` (shows a compact clickable `▸ Thinking · Ctrl+O` chip; reveal full reasoning anytime via `Ctrl+O`, `/thinking`, or Sidebar click). Use `--show-thinking` to start expanded.
- Toast notifications now offset below the preflight banner when visible so neither obscures the other.
- ACP `clientInfo.version` bumped to `0.2.0`.

## [0.1.0] - 2026-12-26

### Added
- Initial public release of `agyui`: OpenCode-style TUI for Antigravity CLI (`agy`) built with Node.js v24, Ink v8, React 19, and TypeScript.
- Fullscreen Alt-Screen, Mini Split-Footer (`--mini`), and pure 7-bit ASCII Monochrome (`--mono`) modes.
- Persistent `agy acp --stdio` transport with `stream-json` NDJSON fallback.
- 35 built-in themes + custom JSON theme loader (`~/.config/agyui/themes/*.json`).
- Rainbow half-block Antigravity logo, mouse-reactive Sidebar & ModalPicker, line-based scrolling, and npm packaging (`agyui`).
