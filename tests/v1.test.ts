import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { pathToFileURL } from "node:url";
import {
  buildAgyPrintStreamArgs,
  formatAgyModeLabel,
  parseAgyModeInput,
  parseAgyNdjsonLine,
  reconcileModelAndEffort,
  runAgyTurnStream,
  splitModelIdAndEffort,
  stripModelEffortLabel,
  togglePlanBuildMode,
  type AgyUiEvent,
} from "../src/core/agy-bridge.ts";
import { formatMiniHeader, monoSanitize } from "../src/core/frontend-modes.ts";
import { hexToRgb } from "../src/core/color-engine.ts";
import {
  ICONS,
  ICONS_MONO,
  SPINNER_PRESETS,
  hasAstralGlyphs,
  resolveSafeSpinnerAnimation,
} from "../src/core/motion.ts";
import {
  AgyAcpClient,
  buildUnifiedDiffText,
  parseAcpPermissionRequest,
  parseAcpSessionUpdate,
  type AcpEvent,
} from "../src/core/acp-client.ts";
import {
  formatElapsedDuration,
  formatRelativeToolPath,
  normalizeBaseModels,
  parseAgyAgentsOutput,
  parseAgyConversationsOutput,
  parseAgyMcpOutput,
  parseAgyModelsOutput,
  parseAgyPluginsOutput,
  parseAgyServerStatusOutput,
  parseAgyUsageJson,
  renderBrailleSparkline,
  renderQuotaBarParts,
  scanWorkspaceFiles,
} from "../src/core/agy-control.ts";
import { APP_VERSION } from "../src/core/version.ts";
import { displayWidth } from "../src/core/text-width.ts";
import {
  applyAutocompleteItem,
  computeAutocomplete,
} from "../src/core/autocomplete.ts";
import {
  extractAllCodeBlocks,
  extractCodeBlockByIndex,
  extractLastAssistantText,
  extractLastCodeBlock,
} from "../src/core/clipboard.ts";
import {
  clearCurrentLine,
  computePromptFooterLayout,
  computePromptLines,
  createUndoStack,
  deleteBackwardChar,
  deleteWordBackward,
  expandPasteBlocks,
  expandSinglePasteBlock,
  findPasteBlockAtCursor,
  findPasteBlockAtVisualPos,
  moveCursorVertical,
  moveWordLeft,
  moveWordRight,
  openInExternalEditor,
  parseCommandString,
  processPastedText,
  pushUndoSnapshot,
  redoComposer,
  resolveCursorPosAtVisualPos,
  resolveExternalEditorCommand,
  undoComposer,
} from "../src/core/composer.ts";
import {
  DEFAULT_CONFIG,
  loadConfig,
  saveConfig,
} from "../src/core/config.ts";
import {
  checkForUpdateCached,
  compareSemver,
  fetchGitFileDiff,
  formatDoctorReport,
} from "../src/core/diagnostics.ts";
import {
  buildSplitDiffRows,
  clipCell,
  parseUnifiedDiff,
  resolveEffectiveDiffMode,
} from "../src/core/diff-parser.ts";
import {
  appendPromptHistory,
  loadPromptHistory,
  MAX_PROMPT_HISTORY,
} from "../src/core/history.ts";
import { computeScrollbarMetrics } from "../src/core/layout.ts";
import {
  formatOsc8Link,
  parseInlineMarkdown,
} from "../src/core/markdown-parser.ts";
import {
  attachStdinInterceptor,
  computeAgentViewWindow,
  computeBottomBarLayout,
  computeFindBarLayout,
  computePlanBarLayout,
  computeSessionTabBarLayout,
  extractF1KeyEvents,
  hitTestAutocomplete,
  hitTestBottomBar,
  hitTestFindBar,
  hitTestModalRect,
  hitTestPermissionDock,
  hitTestPlanBar,
  hitTestPromptFooter,
  hitTestSessionTabBar,
  hitTestTranscriptScrollbar,
} from "../src/core/mouse.ts";
import {
  formatGridTable,
  parseMarkdown,
  renderMermaidDiagram,
  renderUnicodeMath,
  tokenizeCodeLine,
} from "../src/core/markdown-parser.ts";
import {
  extractSgrMouseEvents,
  hitTestModalPicker,
  hitTestSidebar,
  isMouseEscapeChunk,
  parseSgrMouseInput,
  sameSidebarHoverTarget,
} from "../src/core/mouse.ts";
import {
  buildOscNotificationSequence,
  dispatchAttentionNotification,
} from "../src/core/notifications.ts";
import { LOGO_AGY_PIXEL_MARK, buildPixelLogoRows } from "../src/core/primitives.ts";
import { createSlotRegistry, UI_PLUGIN_SLOTS } from "../src/core/slots.ts";
import {
  listAvailableThemes,
  loadCustomThemes,
  resolveNamedTheme,
} from "../src/core/themes.ts";
import { BUILT_IN_THEMES } from "../src/core/tokens.ts";
import {
  expandSnippetTemplate,
  loadCustomSnippets,
} from "../src/core/snippets.ts";
import {
  findAdjacentUserTurn,
  formatDefaultExportFilename,
  formatSessionMarkdown,
  searchTranscript,
} from "../src/core/transcript-tools.ts";

function assertValidHexOrTransparent(val: unknown, label: string): void {
  assert.equal(typeof val, "string", `${label} should be string`);
  const s = val as string;
  assert.equal(s.startsWith("$"), false, `Unresolved token at ${label}: ${s}`);
  assert.equal(
    s === "transparent" || /^#[0-9a-fA-F]{6}$/.test(s),
    true,
    `Invalid color at ${label}: ${s}`,
  );
}

test("themes: all 35 built-in themes + agy-opencode resolve cleanly across dark/light x root/dialog/dialog.footer", () => {
  const allNames = ["agy-opencode", ...BUILT_IN_THEMES];
  assert.equal(new Set(BUILT_IN_THEMES).size, 35);

  for (const name of allNames) {
    for (const mode of ["dark", "light"] as const) {
      for (const surface of ["root", "dialog", "dialog.footer"] as const) {
        const resolved = resolveNamedTheme(name, mode, surface);
        assertValidHexOrTransparent(resolved.background.base, `${name}.${mode}.${surface}.bg.base`);
        assertValidHexOrTransparent(resolved.background.raised.base, `${name}.${mode}.${surface}.bg.raised.base`);
        assertValidHexOrTransparent(resolved.text.base, `${name}.${mode}.${surface}.text.base`);
        assertValidHexOrTransparent(resolved.text.muted, `${name}.${mode}.${surface}.text.muted`);
        assertValidHexOrTransparent(resolved.hue.blue["400"], `${name}.${mode}.${surface}.hue.blue.400`);
        assertValidHexOrTransparent(resolved.diff.text.added, `${name}.${mode}.${surface}.diff.text.added`);
        assertValidHexOrTransparent(resolved.syntax.keyword, `${name}.${mode}.${surface}.syntax.keyword`);
      }
    }
  }

  // Verify distinct palettes (tokyonight & dracula differ from agy-opencode)
  const opencodeBg = resolveNamedTheme("agy-opencode", "dark").background.base;
  const draculaBg = resolveNamedTheme("dracula", "dark").background.base;
  const tokyoBg = resolveNamedTheme("tokyonight", "dark").background.base;
  assert.notEqual(draculaBg, opencodeBg);
  assert.notEqual(tokyoBg, opencodeBg);

  // Unknown theme falls back safely
  assert.equal(resolveNamedTheme("nonexistent-theme-xyz", "dark").background.base, opencodeBg);
});

test("themes: custom JSON theme loader supports v1, v2, and ignores corrupt files", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-tui-themes-"));
  try {
    fs.writeFileSync(
      path.join(tmpDir, "my-v1.json"),
      JSON.stringify({
        defs: { bg: "#101820", fg: "#f2aa4c" },
        theme: { background: "bg", text: "fg", primary: "#00ffcc" },
      }),
    );
    fs.writeFileSync(
      path.join(tmpDir, "my-v2.json"),
      JSON.stringify({
        dark: { hue: { gray: { "900": "#112233" } } },
      }),
    );
    fs.writeFileSync(path.join(tmpDir, "broken.json"), "{ invalid json");

    const loaded = loadCustomThemes(tmpDir);
    assert.deepEqual(Object.keys(loaded).sort(), ["my-v1", "my-v2"]);
    assert.equal(resolveNamedTheme("my-v1", "dark", "root", loaded).background.base, "#101820");
    assert.equal(resolveNamedTheme("my-v1", "dark", "root", loaded).text.base, "#f2aa4c");
    assert.equal(resolveNamedTheme("my-v2", "dark", "root", loaded).background.base, "#112233");
    assert.equal(listAvailableThemes(loaded).includes("my-v1"), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("config: persistent load/save defaults, clamping, and corrupt JSON recovery", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-tui-cfg-"));
  try {
    const initial = loadConfig(tmpDir);
    assert.deepEqual(initial, DEFAULT_CONFIG);
    assert.equal(initial.sound, false); // opt-in by default

    const updated = saveConfig(
      { theme: "tokyonight", themeMode: "light", mode: "plan", sound: true, soundVolume: 1.5 },
      tmpDir,
    );
    assert.equal(updated.theme, "tokyonight");
    assert.equal(updated.themeMode, "light");
    assert.equal(updated.mode, "plan");
    assert.equal(updated.sound, true);
    assert.equal(updated.soundVolume, 1);

    const reloaded = loadConfig(tmpDir);
    assert.equal(reloaded.theme, "tokyonight");
    assert.equal(reloaded.mode, "plan");

    // Corrupt config file recovers cleanly to defaults
    fs.writeFileSync(path.join(tmpDir, "config.json"), "not json!!!");
    assert.deepEqual(loadConfig(tmpDir), DEFAULT_CONFIG);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("agy-control: real format parsers for models, usage --json, conversations, mcp & sparkline", () => {
  const models = parseAgyModelsOutput(
    "Fetching available models...\ngemini-4-neon-high\tGemini Neon (High)\nclaude-opus-5-5-high\tClaude Opus 5.5 (High)\n",
  );
  assert.equal(models.length, 2);
  assert.deepEqual(models[0], { id: "gemini-4-neon-high", label: "Gemini Neon (High)" });

  const usageJson = JSON.stringify({
    command: {
      name: "usage",
      data: {
        groups: [
          {
            name: "Gemini Models",
            buckets: [
              { id: "gemini-weekly", name: "Weekly", window: "weekly", remaining_fraction: 0.23 },
              { id: "gemini-5h", name: "5h", window: "5h", remaining_fraction: 0.47 },
            ],
          },
        ],
      },
    },
  });
  const usage = parseAgyUsageJson(usageJson);
  assert.equal(usage.length, 1);
  assert.equal(usage[0].buckets[0].remainingFraction, 0.23);
  assert.deepEqual(parseAgyUsageJson("{bad"), []);

  const convs = parseAgyConversationsOutput(
    "Saved conversations: 2 (total 3.5 MB)\n\nID                                    SIZE      MODIFIED          STATUS  TITLE\nd99d85fb-b895-48c7-a5d8-ba7791495cd7  1.8 MB    2026-10-15 18:20  idle    Moving Files To Downloads\n",
  );
  assert.equal(convs.length, 1);
  assert.equal(convs[0].id, "d99d85fb-b895-48c7-a5d8-ba7791495cd7");
  assert.equal(convs[0].title, "Moving Files To Downloads");

  const mcps = parseAgyMcpOutput(
    "NAME           TYPE   STATUS   COMMAND/URL\nopenpencil     stdio  enabled  cmd.exe /d /c openpencil-mcp\n",
  );
  assert.equal(mcps.length, 1);
  assert.equal(mcps[0].name, "openpencil");
  assert.equal(mcps[0].status, "enabled");

  const spark = renderBrailleSparkline([0, 0.25, 0.5, 0.75, 1], 23, false);
  assert.equal([...spark].length, 23);
  const sparkMono = renderBrailleSparkline([0, 0.5, 1], 10, true);
  assert.equal(sparkMono.length, 10);
  assert.equal(/[^\x20-\x7e]/.test(sparkMono), false);

  const files = scanWorkspaceFiles(process.cwd(), 50);
  assert.equal(files.includes("package.json"), true);
});

test("acp-client: session/update parser, permission parser & live bidirectional mock JSON-RPC round-trip", async () => {
  assert.deepEqual(
    parseAcpSessionUpdate({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Hello" } }),
    [{ type: "text_delta", text: "Hello" }],
  );
  assert.deepEqual(
    parseAcpSessionUpdate({ sessionUpdate: "usage_update", used: 1200, size: 1048576 }),
    [{ type: "usage_update", used: 1200, size: 1048576 }],
  );
  const diffEvents = parseAcpSessionUpdate({
    sessionUpdate: "tool_call_update",
    toolCallId: "tc-1",
    status: "completed",
    content: [{ type: "diff", path: "src/a.ts", oldText: "const a = 1;", newText: "const a = 2;" }],
  });
  assert.equal(diffEvents.some((e) => e.type === "tool_diff"), true);
  assert.equal(buildUnifiedDiffText("a.ts", "old", "new").includes("+new"), true);

  const perm = parseAcpPermissionRequest(99, {
    toolCall: { title: "Edit file", locations: [{ path: "src/App.tsx" }] },
    options: [
      { optionId: "allow_once", name: "Allow once", kind: "allow_once" },
      { optionId: "reject_once", name: "Reject", kind: "reject_once" },
    ],
  });
  assert.equal(perm.requestId, 99);
  assert.equal(perm.options.length, 2);

  // Real stdio JSON-RPC 2.0 round-trip with a lightweight Node mock ACP server
  const mockServerScript = `
    process.stdin.setEncoding("utf8");
    let buf = "";
    const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
    process.stdin.on("data", (c) => {
      buf += c;
      const lines = buf.split(/\\r?\\n/);
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.method === "initialize") {
          send({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: 1, agentInfo: { name: "MockACP", version: "1.6.4" } } });
        } else if (msg.method === "session/new") {
          send({ jsonrpc: "2.0", id: msg.id, result: { sessionId: "sess-1", models: { availableModels: [{ modelId: "m1", name: "Model 1" }] } } });
        } else if (msg.method === "session/prompt") {
          send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "sess-1", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Hi from ACP" } } } });
          send({ jsonrpc: "2.0", id: 777, method: "session/request_permission", params: { toolCall: { title: "Run test" }, options: [{ optionId: "allow_once", name: "Allow once", kind: "allow_once" }] } });
          global.__promptId = msg.id;
        } else if (msg.id === 777) {
          send({ jsonrpc: "2.0", id: global.__promptId, result: { stopReason: "end_turn", approved: msg.result.outcome.optionId } });
        }
      }
    });
  `;

  const client = new AgyAcpClient({
    command: process.execPath,
    args: ["-e", mockServerScript],
    rpcTimeoutMs: 5000,
  });
  const seen: AcpEvent[] = [];
  client.onEvent((ev) => {
    seen.push(ev);
    if (ev.type === "permission_request") {
      client.respondPermission(ev.request.requestId, ev.request.options[0].optionId);
    }
  });

  try {
    const init = await client.initialize();
    assert.equal(init.agentName, "MockACP");
    const sess = await client.newSession();
    assert.equal(sess.sessionId, "sess-1");
    const stop = await client.prompt("hello");
    assert.equal(stop, "end_turn");
    assert.equal(seen.some((e) => e.type === "text_delta" && e.text === "Hi from ACP"), true);
    assert.equal(seen.some((e) => e.type === "permission_request"), true);
  } finally {
    client.close();
  }
});

test("diff-parser: unified & split rows + exact cell clipping", () => {
  const sample = [
    "--- a/src/demo.ts",
    "+++ b/src/demo.ts",
    "@@ -1,3 +1,3 @@",
    " const x = 1;",
    "-const y = 2;",
    "+const y = 42;",
    " export { x, y };",
  ].join("\n");
  const parsed = parseUnifiedDiff(sample);
  assert.equal(parsed.path, "src/demo.ts");
  assert.equal(parsed.additions, 1);
  assert.equal(parsed.deletions, 1);

  const split = buildSplitDiffRows(parsed);
  assert.equal(split[0].hunkHeader?.startsWith("@@"), true);
  assert.equal(split[2].left?.kind, "remove");
  assert.equal(split[2].right?.kind, "add");

  assert.equal([...clipCell("abcdefghij", 5)].length, 5);
  assert.equal(clipCell("abc", 0), "");
});

test("markdown-parser: headings, syntax code blocks, grid tables & blockquotes", () => {
  const md = [
    "# Title",
    "",
    "> Quote line",
    "",
    "| Col A | Col B |",
    "| --- | --- |",
    "| val1 | val2 |",
    "",
    "```ts",
    'const count = 42; // comment',
    "```",
  ].join("\n");

  const blocks = parseMarkdown(md);
  assert.equal(blocks.some((b) => b.type === "heading" && b.text === "Title"), true);
  assert.equal(blocks.some((b) => b.type === "blockquote"), true);
  assert.equal(blocks.some((b) => b.type === "table" && b.rows.length === 1), true);
  assert.equal(blocks.some((b) => b.type === "code" && b.lang === "ts"), true);

  const tokens = tokenizeCodeLine('const count = 42; // comment', "ts");
  assert.equal(tokens.some((t) => t.kind === "keyword" && t.text === "const"), true);
  assert.equal(tokens.some((t) => t.kind === "number" && t.text === "42"), true);
  assert.equal(tokens.some((t) => t.kind === "comment"), true);

  const tableLines = formatGridTable(["Name", "Status"], [["agy-tui", "ready"]], 30, true);
  for (const line of tableLines) {
    assert.equal(line.length <= 30, true, `Table overflow: ${line}`);
    assert.equal(/[^\x20-\x7e]/.test(line), false);
  }
});

test("autocomplete: slash commands and @ file mentions", () => {
  const cmds = [
    { name: "/model", description: "Switch model" },
    { name: "/mode", description: "Cycle mode" },
    { name: "/theme", description: "Switch theme" },
  ];
  const files = ["src/App.tsx", "src/core/themes.ts", "package.json"];

  const slashState = computeAutocomplete("/mo", cmds, files);
  assert.ok(slashState);
  assert.equal(slashState.trigger, "/");
  assert.equal(slashState.items.length, 2);
  assert.equal(applyAutocompleteItem("/mo", slashState, slashState.items[0]), slashState.items[0].insertText);

  const atState = computeAutocomplete("inspect @the", cmds, files);
  assert.ok(atState);
  assert.equal(atState.trigger, "@");
  assert.equal(atState.items[0].label, "@src/core/themes.ts");
  assert.equal(applyAutocompleteItem("inspect @the", atState, atState.items[0]), "inspect @src/core/themes.ts ");

  assert.equal(computeAutocomplete("plain text", cmds, files), null);
});

test("notifications & slots: opt-in gating, OSC formatting & 9 plugin slots", () => {
  const written: string[] = [];
  assert.equal(
    dispatchAttentionNotification("done", { enabled: false, volume: 0.7 }, (s) => written.push(s)),
    false,
  );
  assert.equal(written.length, 0);

  assert.equal(
    dispatchAttentionNotification("permission", { enabled: true, volume: 0.8 }, (s) => written.push(s)),
    true,
  );
  assert.equal(written.length, 1);
  assert.equal(written[0].includes("\x1b]9;"), true);
  assert.equal(buildOscNotificationSequence("T", "B", true), "\x07");

  const registry = createSlotRegistry();
  assert.equal(registry.listSlots().length, 9);
  assert.deepEqual(registry.listSlots(), UI_PLUGIN_SLOTS);
  const unsub = registry.register("sidebar.footer", "p1", () => null);
  assert.equal(registry.get("sidebar.footer").length, 1);
  unsub();
  assert.equal(registry.get("sidebar.footer").length, 0);
});

test("agy-bridge: real agy.exe v1.6.4 stream-json args, model/effort reconciliation & native event schema", () => {
  // Model/effort conflict reconciliation
  assert.deepEqual(reconcileModelAndEffort("gemini-4-neon-high", "low"), {
    model: "gemini-4-neon",
    effort: "low",
  });
  assert.deepEqual(reconcileModelAndEffort("gemini-4-neon-high", "high"), {
    model: "gemini-4-neon-high",
    effort: "high",
  });
  assert.deepEqual(reconcileModelAndEffort("gemini-4-neon", "low"), {
    model: "gemini-4-neon",
    effort: "low",
  });

  // Real agy.exe print-stream args: -p=<prompt> at end, never swallows --output-format
  const args = buildAgyPrintStreamArgs("-test prompt", {
    mode: "plan",
    model: "gemini-4-neon-high",
    effort: "low",
  });
  assert.equal(args[0], "--output-format");
  assert.equal(args[1], "stream-json");
  assert.equal(args.includes("gemini-4-neon"), true);
  assert.equal(args[args.length - 1], "-p=-test prompt");

  // Native agy.exe v1.6.4 event-keyed NDJSON parsing
  assert.deepEqual(
    parseAgyNdjsonLine('{"event":"init","conversation_id":"conv-abc","init":{"cwd":"."}}'),
    { type: "session_init", conversationId: "conv-abc" },
  );
  assert.equal(
    parseAgyNdjsonLine('{"event":"step_update","step_update":{"state":"DONE","step_type":"user_input"}}'),
    null,
  );
  assert.deepEqual(
    parseAgyNdjsonLine('{"event":"step_update","step_update":{"state":"ACTIVE","step_type":"agent_response","text_delta":"PONG"}}'),
    { type: "text_delta", text: "PONG" },
  );
  assert.deepEqual(
    parseAgyNdjsonLine('{"event":"step_update","step_update":{"state":"ACTIVE","step_type":"thought","text_delta":"hmm"}}'),
    { type: "reasoning_delta", text: "hmm" },
  );
  assert.deepEqual(
    parseAgyNdjsonLine('{"event":"result","result":{"status":"SUCCESS","response":"PONG\\n"}}'),
    { type: "turn_done", responseText: "PONG\n" },
  );
  assert.deepEqual(
    parseAgyNdjsonLine('{"event":"result","result":{"status":"ERROR","error":"bad effort"}}'),
    { type: "error", message: "bad effort" },
  );
});

test("regression: narrow table zero-overflow, TS #private syntax, ACP blank-line diff & single-BEL OSC", () => {
  // 4-column table at narrow width 20 must never exceed 20 cols
  const narrowTable = formatGridTable(
    ["LongColumnA", "LongColumnB", "C", "D"],
    [["1234567890", "abcdefghij", "x", "y"]],
    20,
    true,
  );
  for (const line of narrowTable) {
    assert.equal([...line].length <= 20, true, `Narrow table overflow (${[...line].length} > 20): ${line}`);
  }

  // TS #privateField should not eat `= 42;` as a comment
  const tsTokens = tokenizeCodeLine("class A { #x = 42; }", "ts");
  assert.equal(tsTokens.some((t) => t.kind === "number" && t.text === "42"), true);
  const pyTokens = tokenizeCodeLine("x = 42 # py comment", "python");
  assert.equal(pyTokens.some((t) => t.kind === "comment"), true);

  // ACP blank-line preservation and new-file diff
  const newFileDiff = buildUnifiedDiffText("new.ts", undefined, "a\n\nb");
  assert.equal(newFileDiff.includes("--- /dev/null"), true);
  assert.equal(newFileDiff.includes("+\n+b"), true);

  // ACP config_option_update & safe respondPermission when closed
  const cfgEv = parseAcpSessionUpdate({
    sessionUpdate: "config_option_update",
    configOptions: [{ id: "mode", currentValue: "plan" }],
  });
  assert.deepEqual(cfgEv, [{ type: "mode_update", modeId: "plan" }]);
  const closedClient = new AgyAcpClient();
  assert.equal(closedClient.respondPermission(1, "allow_once"), false);

  // Single BEL in OSC notification sequence
  const osc = buildOscNotificationSequence("Title", "Body", false);
  assert.equal((osc.match(/\x07/g) ?? []).length, 1);

  // tool_call_update without title/kind/status/locations preserves existing fields (undefined instead of overwriting)
  const statusOnlyUpdate = parseAcpSessionUpdate({
    sessionUpdate: "tool_call_update",
    toolCallId: "tc-preserve",
    status: "completed",
  });
  assert.deepEqual(statusOnlyUpdate, [
    { type: "tool_update", id: "tc-preserve", status: "completed", title: undefined, target: undefined },
  ]);

  const statusOmittedUpdate = parseAcpSessionUpdate({
    sessionUpdate: "tool_call_update",
    toolCallId: "tc-partial",
    locations: [{ path: "src/App.tsx" }],
  });
  assert.deepEqual(statusOmittedUpdate, [
    { type: "tool_update", id: "tc-partial", status: undefined, title: undefined, target: "src/App.tsx" },
  ]);

  const titledUpdate = parseAcpSessionUpdate({
    sessionUpdate: "tool_call_update",
    toolCallId: "tc-renamed",
    status: "failed",
    title: "  Run tests (exit 1) ",
  });
  assert.deepEqual(titledUpdate, [
    { type: "tool_update", id: "tc-renamed", status: "failed", title: "Run tests (exit 1)", target: undefined },
  ]);

  // monoSanitize maps connected/disconnected icons to readable 7-bit ASCII
  assert.equal(monoSanitize("\u2713 Theme \u00b7 \u00d7"), "OK Theme - x");
  assert.equal(/[^\t\n\x20-\x7e]/.test(monoSanitize("\u2713\u00d7\u2717\u2192")), false);
});

test("model & effort deduplication: splitModelIdAndEffort, stripModelEffortLabel, normalizeBaseModels & config upgrade", () => {
  assert.deepEqual(splitModelIdAndEffort("gemini-helium-low"), {
    baseModelId: "gemini-helium",
    embeddedEffort: "low",
  });
  assert.deepEqual(splitModelIdAndEffort("gemini-pro-orchestrator-neon"), {
    baseModelId: "gemini-pro-orchestrator-neon",
  });
  assert.equal(stripModelEffortLabel("Gemini Helium (Low)"), "Gemini Helium");
  assert.equal(stripModelEffortLabel("Gemini Neon (XHigh)"), "Gemini Neon");
  assert.equal(stripModelEffortLabel("Gemini Neon (Extra)"), "Gemini Neon");
  assert.equal(stripModelEffortLabel("Orchestrator (Neon)"), "Orchestrator (Neon)");
  assert.equal(stripModelEffortLabel("Orchestrator (Carbon)"), "Orchestrator (Carbon)");

  const deduped = normalizeBaseModels([
    { id: "gemini-helium-high", label: "Gemini Helium (High)" },
    { id: "gemini-helium-xhigh", label: "Gemini Helium (XHigh)" },
    { id: "gemini-helium-medium", label: "Gemini Helium (Medium)" },
    { id: "gemini-helium-low", label: "Gemini Helium (Low)" },
    { id: "gemini-pro-orchestrator-neon", label: "Orchestrator (Neon)" },
    { id: "gemini-pro-orchestrator", label: "Orchestrator (Carbon)" },
  ]);
  assert.deepEqual(deduped, [
    { id: "gemini-helium", label: "Gemini Helium" },
    { id: "gemini-pro-orchestrator-neon", label: "Orchestrator (Neon)" },
    { id: "gemini-pro-orchestrator", label: "Orchestrator (Carbon)" },
  ]);

  // config loadConfig normalizes legacy saved effort-suffixed model IDs
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-tui-model-norm-"));
  try {
    fs.writeFileSync(
      path.join(tmpDir, "config.json"),
      JSON.stringify({ model: "gemini-helium-low", effort: "high" }),
    );
    const loaded = loadConfig(tmpDir);
    assert.equal(loaded.model, "gemini-helium");
    assert.equal(loaded.effort, "high");
    assert.equal(DEFAULT_CONFIG.model, "gemini-4-neon");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // config_option_update emits model_update and effort_update alongside mode_update
  const updates = parseAcpSessionUpdate({
    sessionUpdate: "config_option_update",
    configOptions: [
      { id: "model", currentValue: "gemini-helium-low" },
      { id: "thought_level", currentValue: "medium" },
      { id: "mode", currentValue: "plan" },
    ],
  });
  assert.deepEqual(updates, [
    { type: "model_update", modelId: "gemini-helium" },
    { type: "effort_update", effort: "medium" },
    { type: "mode_update", modeId: "plan" },
  ]);
});

test("acp-client: session/new prefers configOptions model + thought_level over flattened availableModels", async () => {
  const mockServerScript = `
    process.stdin.setEncoding("utf8");
    let buf = "";
    const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
    process.stdin.on("data", (c) => {
      buf += c;
      const lines = buf.split(/\\r?\\n/);
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.method === "initialize") {
          send({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: 1, agentInfo: { name: "MockACP", version: "1.6.4" } } });
        } else if (msg.method === "session/new") {
          send({
            jsonrpc: "2.0",
            id: msg.id,
            result: {
              sessionId: "sess-cfg",
              models: {
                currentModelId: "gemini-helium-low",
                availableModels: [
                  { modelId: "gemini-helium-low", name: "Gemini Helium (Low)" },
                  { modelId: "gemini-helium-high", name: "Gemini Helium (High)" },
                ],
              },
              configOptions: [
                {
                  id: "model",
                  currentValue: "gemini-helium",
                  options: [
                    { value: "gemini-helium", name: "Gemini Helium" },
                    { value: "gemini-pro-orchestrator-neon", name: "Orchestrator (Neon)" },
                  ],
                },
                {
                  id: "thought_level",
                  currentValue: "low",
                  options: [
                    { value: "low", name: "Low" },
                    { value: "medium", name: "Medium" },
                    { value: "high", name: "High" },
                    { value: "xhigh", name: "Extra" },
                  ],
                },
              ],
            },
          });
        } else if (msg.method === "session/set_config_option") {
          send({ jsonrpc: "2.0", id: msg.id, result: { ok: true } });
        }
      }
    });
  `;

  const client = new AgyAcpClient({
    command: process.execPath,
    args: ["-e", mockServerScript],
    rpcTimeoutMs: 5000,
  });
  try {
    await client.initialize();
    const sess = await client.newSession();
    assert.deepEqual(sess.models, [
      { modelId: "gemini-helium", name: "Gemini Helium" },
      { modelId: "gemini-pro-orchestrator-neon", name: "Orchestrator (Neon)" },
    ]);
    assert.equal(sess.currentModelId, "gemini-helium");
    assert.equal(sess.currentEffort, "low");
    assert.equal(sess.thoughtLevels?.length, 4);
    await client.setModel("gemini-helium-low");
  } finally {
    client.close();
  }
});

test("mouse: parseSgrMouseInput, isMouseEscapeChunk, hitTestSidebar & hitTestModalPicker", () => {
  // With and without leading ESC (Ink strips ESC before passing to useInput)
  assert.deepEqual(parseSgrMouseInput("[<35;82;4M"), {
    action: "move",
    button: "none",
    x: 82,
    y: 4,
    shift: false,
    meta: false,
    ctrl: false,
  });
  assert.deepEqual(parseSgrMouseInput("\x1b[<0;10;20M"), {
    action: "down",
    button: "left",
    x: 10,
    y: 20,
    shift: false,
    meta: false,
    ctrl: false,
  });
  assert.deepEqual(parseSgrMouseInput("[<0;10;20m"), {
    action: "up",
    button: "left",
    x: 10,
    y: 20,
    shift: false,
    meta: false,
    ctrl: false,
  });
  assert.deepEqual(parseSgrMouseInput("[<64;5;6M"), {
    action: "wheelUp",
    button: "none",
    x: 5,
    y: 6,
    shift: false,
    meta: false,
    ctrl: false,
  });
  assert.deepEqual(parseSgrMouseInput("[<65;5;6M"), {
    action: "wheelDown",
    button: "none",
    x: 5,
    y: 6,
    shift: false,
    meta: false,
    ctrl: false,
  });
  // Shift + Ctrl + left click
  assert.deepEqual(parseSgrMouseInput("[<20;3;4M"), {
    action: "down",
    button: "left",
    x: 3,
    y: 4,
    shift: true,
    meta: false,
    ctrl: true,
  });
  assert.equal(parseSgrMouseInput("hello"), null);
  assert.equal(isMouseEscapeChunk("[<35;10;12M"), true);
  assert.equal(isMouseEscapeChunk("[<35;10"), true);
  assert.equal(isMouseEscapeChunk("[Mabc"), true);
  assert.equal(isMouseEscapeChunk("hello"), false);

  const baseSpec = {
    width: 42,
    height: 29,
    paneMode: "sidebar" as const,
    agyMode: "auto",
    effortLabel: "low",
    diffMode: "split",
    hasContext: true,
    usageGroups: [
      {
        name: "Gemini Models",
        buckets: [
          { id: "w", name: "Weekly", window: "weekly", remainingFraction: 0.15 },
          { id: "5h", name: "5h", window: "5h", remainingFraction: 0.05 },
        ],
      },
    ],
    usageHistory: [0.2, 0.5, 0.8],
    mcpServers: [
      { name: "openpencil", type: "stdio", status: "enabled", command: "openpencil-mcp" },
      { name: "rea", type: "stdio", status: "enabled", command: "rea" },
    ],
    modifiedFiles: [{ path: "src/App.tsx", additions: 5, deletions: 2 }],
    conversations: [
      { id: "conv-1", size: "1 MB", modified: "2026-12-27 10:00", status: "idle", title: "First" },
      { id: "conv-2", size: "2 MB", modified: "2026-12-27 11:00", status: "waiting", title: "Second" },
    ],
  };

  // Tabs (row 1, contentX starts at localX=2)
  assert.deepEqual(hitTestSidebar(3, 1, baseSpec), { kind: "tab", pane: "sidebar" });
  assert.deepEqual(hitTestSidebar(11, 1, baseSpec), { kind: "tab", pane: "agentview" });
  assert.deepEqual(hitTestSidebar(20, 1, baseSpec), { kind: "tab", pane: "shell" });
  assert.deepEqual(hitTestSidebar(39, 1, baseSpec), { kind: "tab_cycle" });

  // Title & mode / effort / diff horizontal segments
  assert.deepEqual(hitTestSidebar(3, 3, baseSpec), { kind: "title" });
  assert.deepEqual(hitTestSidebar(2, 4, baseSpec), { kind: "mode" });
  assert.deepEqual(hitTestSidebar(10, 4, baseSpec), { kind: "effort" });
  assert.deepEqual(hitTestSidebar(16, 4, baseSpec), { kind: "diff" });
  assert.deepEqual(hitTestSidebar(3, 5, baseSpec), { kind: "model" });
  assert.deepEqual(hitTestSidebar(3, 6, baseSpec), { kind: "transport" });
  assert.deepEqual(hitTestSidebar(3, 7, baseSpec), { kind: "thinking" });
  assert.deepEqual(hitTestSidebar(3, 8, baseSpec), { kind: "context" });

  // Quota header (row 10), group name (11), buckets (12, 13), sparkline (14)
  assert.deepEqual(hitTestSidebar(3, 10, baseSpec), { kind: "quota_header" });
  assert.deepEqual(hitTestSidebar(3, 12, baseSpec), {
    kind: "quota_bucket",
    groupIndex: 0,
    bucketIndex: 0,
    label: "weekly",
    pct: 15,
  });
  const sparkHit = hitTestSidebar(2 + 22, 14, baseSpec);
  assert.equal(sparkHit?.kind, "sparkline");
  if (sparkHit?.kind === "sparkline") {
    assert.equal(sparkHit.col, 22);
    assert.equal(sparkHit.value, 0.8);
  }

  // MCP header (row 16), items (17, 18), modified header (20), item (21)
  assert.deepEqual(hitTestSidebar(3, 16, baseSpec), { kind: "mcp_header" });
  assert.deepEqual(hitTestSidebar(3, 17, baseSpec), { kind: "mcp_item", index: 0, name: "openpencil" });
  assert.deepEqual(hitTestSidebar(3, 21, baseSpec), { kind: "modified_item", index: 0, path: "src/App.tsx" });

  // AgentView conversation rows (start at localY=6, 2 rows each)
  assert.deepEqual(hitTestSidebar(4, 6, { ...baseSpec, paneMode: "agentview" }), {
    kind: "conversation",
    index: 0,
    id: "conv-1",
  });
  assert.deepEqual(hitTestSidebar(4, 8, { ...baseSpec, paneMode: "agentview" }), {
    kind: "conversation",
    index: 1,
    id: "conv-2",
  });

  // Shell area
  assert.deepEqual(hitTestSidebar(5, 10, { ...baseSpec, paneMode: "shell" }), {
    kind: "shell_area",
  });

  // Equality helper
  assert.equal(
    sameSidebarHoverTarget({ kind: "tab", pane: "shell" }, { kind: "tab", pane: "shell" }),
    true,
  );
  assert.equal(
    sameSidebarHoverTarget({ kind: "sparkline", col: 2, value: 0.2 }, { kind: "sparkline", col: 3, value: 0.2 }),
    false,
  );

  // ModalPicker hit testing
  assert.deepEqual(
    hitTestModalPicker(1, 1, {
      terminalWidth: 100,
      terminalHeight: 30,
      size: "medium",
      hasSubtitle: false,
      visibleCount: 4,
    }),
    { kind: "outside" },
  );
  assert.deepEqual(
    hitTestModalPicker(50, 7 + 5 + 1, {
      terminalWidth: 100,
      terminalHeight: 30,
      size: "medium",
      hasSubtitle: false,
      visibleCount: 4,
    }),
    { kind: "option", visibleIndex: 0 },
  );

  // extractSgrMouseEvents handles mixed, split, and standalone Esc chunks safely
  const mixed = extractSgrMouseEvents("a\x1b[<35;62;11Mb");
  assert.equal(mixed.passthrough, "ab");
  assert.equal(mixed.pending, "");
  assert.equal(mixed.events.length, 1);
  assert.equal(mixed.events[0].action, "move");
  assert.equal(mixed.events[0].x, 62);
  assert.equal(mixed.events[0].y, 11);

  const part1 = extractSgrMouseEvents("\x1b[<0;70;");
  assert.equal(part1.passthrough, "");
  assert.equal(part1.events.length, 0);
  assert.equal(part1.pending, "\x1b[<0;70;");

  const part2 = extractSgrMouseEvents("2M", part1.pending);
  assert.equal(part2.passthrough, "");
  assert.equal(part2.pending, "");
  assert.deepEqual(part2.events, [
    { action: "down", button: "left", x: 70, y: 2, shift: false, meta: false, ctrl: false },
  ]);

  const escOnly = extractSgrMouseEvents("\x1b");
  assert.equal(escOnly.passthrough, "\x1b");
  assert.equal(escOnly.pending, "");
  assert.equal(escOnly.events.length, 0);

  // hitTestSidebar with empty effortLabel (non-thinking model like Orchestrator) & separator gap
  const noEffortSpec = { ...baseSpec, effortLabel: "" };
  assert.deepEqual(hitTestSidebar(2, 4, noEffortSpec), { kind: "mode" });
  assert.equal(hitTestSidebar(6, 4, noEffortSpec), null); // separator " · "
  assert.deepEqual(hitTestSidebar(9, 4, noEffortSpec), { kind: "diff" });
  assert.equal(hitTestSidebar(6, 4, baseSpec), null); // separator between mode and effort

  // config_option_update emits thought_levels_update with options, and empty array when omitted for model
  const claudeUpdate = parseAcpSessionUpdate({
    sessionUpdate: "config_option_update",
    configOptions: [
      { id: "model", currentValue: "claude-opus-5-5" },
      {
        id: "thought_level",
        currentValue: "medium",
        options: [
          { value: "low", name: "Low" },
          { value: "medium", name: "Medium" },
          { value: "high", name: "High" },
        ],
      },
    ],
  });
  assert.deepEqual(claudeUpdate.find((e) => e.type === "thought_levels_update"), {
    type: "thought_levels_update",
    levels: [
      { value: "low", name: "Low" },
      { value: "medium", name: "Medium" },
      { value: "high", name: "High" },
    ],
    currentEffort: "medium",
  });

  const orchUpdate = parseAcpSessionUpdate({
    sessionUpdate: "config_option_update",
    configOptions: [{ id: "model", currentValue: "gemini-pro-orchestrator-neon" }],
  });
  assert.deepEqual(orchUpdate.find((e) => e.type === "thought_levels_update"), {
    type: "thought_levels_update",
    levels: [],
  });
});

test("primitives: LOGO_AGY_PIXEL_MARK builds 5x12 half-block rainbow rows", () => {
  assert.equal(LOGO_AGY_PIXEL_MARK.length, 10);
  for (const row of LOGO_AGY_PIXEL_MARK) {
    assert.equal(row.length, 12);
  }
  const rows = buildPixelLogoRows();
  assert.equal(rows.length, 5);
  for (const row of rows) {
    assert.equal(row.length, 12);
    for (const cell of row) {
      assert.equal(cell.char === " " || cell.char === "\u2580" || cell.char === "\u2584", true);
      if (cell.fg) assert.equal(/^#[0-9a-f]{6}$/i.test(cell.fg), true);
      if (cell.bg) assert.equal(/^#[0-9a-f]{6}$/i.test(cell.bg), true);
    }
  }
  assert.deepEqual(rows[0][5], { char: "\u2580", fg: "#f2922e", bg: "#f6912e" });
  assert.deepEqual(rows[4][0], { char: "\u2584", fg: "#67b9f4" });

  // Persistent showThinking defaults to false (Editorial Balanced) and round-trips true cleanly
  // Persistent mouseEnabled defaults to true and round-trips false cleanly
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-tui-thinking-"));
  try {
    assert.equal(DEFAULT_CONFIG.showThinking, false);
    assert.equal(DEFAULT_CONFIG.mouseEnabled, true);
    saveConfig({ showThinking: true, mouseEnabled: false }, tmpDir);
    const loaded = loadConfig(tmpDir);
    assert.equal(loaded.showThinking, true);
    assert.equal(loaded.mouseEnabled, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("composer: multi-line wrapping, smart paste blocks, word editing & vertical movement", () => {
  // 1. Smart paste: <=3 inline, >=4 collapsed chip with duplicate suffix
  const small = processPastedText("line1\r\nline2\r\nline3", []);
  assert.equal(small.block, null);
  assert.equal(small.insertText, "line1\nline2\nline3");

  const big1 = processPastedText("a\nb\nc\nd\n$1 $$", []);
  assert.ok(big1.block);
  assert.equal(big1.insertText, "[Pasted 5 lines]");
  const big2 = processPastedText("w\nx\ny\nz\n!", [big1.block!]);
  assert.ok(big2.block);
  assert.equal(big2.insertText, "[Pasted 5 lines #2]");

  // Expand safely preserves `$1` and `$$`
  const expanded = expandPasteBlocks(`Before ${big1.insertText} & ${big2.insertText}`, [
    big1.block!,
    big2.block!,
  ]);
  assert.equal(expanded, "Before a\nb\nc\nd\n$1 $$ & w\nx\ny\nz\n!");

  // Atomic chip deletion on backspace at closing bracket
  const afterDel = deleteBackwardChar(`hi ${big1.insertText}`, 3 + big1.insertText.length, [big1.block!]);
  assert.equal(afterDel.value, "hi ");
  assert.equal(afterDel.cursor, 3);

  // Word navigation & editing
  assert.equal(moveWordLeft("hello   world", 13), 8);
  assert.equal(moveWordRight("hello   world", 0), 5);
  assert.deepEqual(deleteWordBackward("alpha beta gamma", 16), { value: "alpha beta ", cursor: 11 });
  assert.deepEqual(clearCurrentLine("line1\nline2 text", 16), { value: "line1\n", cursor: 6 });

  // Vertical cursor movement returns null at top/bottom bounds
  assert.equal(moveCursorVertical("abc\ndefgh", 2, -1), null);
  assert.equal(moveCursorVertical("abc\ndefgh", 2, 1), 6);
  assert.equal(moveCursorVertical("abc\ndefgh", 8, 1), null);
  assert.equal(moveCursorVertical("abc\ndefgh", 8, -1), 3);

  // Wrapping & 6-line cap keep cursor visible with exact innerWidth
  const wrapped = computePromptLines({
    value: "l1\nl2\nl3\nl4\nl5\nl6\nl7\nl8",
    cursorPos: 23,
    innerWidth: 10,
    maxVisibleLines: 6,
    cursorGlyph: "_",
    mono: true,
  });
  assert.equal(wrapped.rows.length, 6);
  assert.equal(wrapped.hiddenAbove, 2);
  assert.equal(wrapped.rows[5].trim(), "l8_");
  for (const r of wrapped.rows) assert.equal(r.length, 10);
});

test("history: persistent load/append, consecutive dedup, 100-entry cap & corrupt recovery", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agyui-hist-"));
  try {
    assert.deepEqual(loadPromptHistory(tmpDir), []);
    let hist = appendPromptHistory("first", [], tmpDir);
    hist = appendPromptHistory("first", hist, tmpDir); // dedup consecutive
    assert.deepEqual(hist, ["first"]);
    for (let i = 0; i < MAX_PROMPT_HISTORY + 15; i++) {
      hist = appendPromptHistory(`item-${i}`, hist, tmpDir);
    }
    assert.equal(hist.length, MAX_PROMPT_HISTORY);
    const reloaded = loadPromptHistory(tmpDir);
    assert.equal(reloaded.length, MAX_PROMPT_HISTORY);
    assert.equal(reloaded[reloaded.length - 1], `item-${MAX_PROMPT_HISTORY + 14}`);

    // Corrupt file recovers safely to []
    fs.writeFileSync(path.join(tmpDir, "history.json"), "{not-valid-json", "utf8");
    assert.deepEqual(loadPromptHistory(tmpDir), []);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("readability: auto-unified diff, inline markdown links/OSC 8, relative tool paths & clipboard extractors", () => {
  const pureAdd = parseUnifiedDiff("--- /dev/null\n+++ b/new.ts\n@@ -0,0 +1,2 @@\n+const a = 1;\n+const b = 2;\n");
  assert.equal(resolveEffectiveDiffMode(pureAdd, "split"), "unified");
  const pureDel = parseUnifiedDiff("--- a/old.ts\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-const a = 1;\n");
  assert.equal(resolveEffectiveDiffMode(pureDel, "split"), "unified");
  const mixed = parseUnifiedDiff("--- a/m.ts\n+++ b/m.ts\n@@ -1,1 +1,1 @@\n-const a = 1;\n+const a = 2;\n");
  assert.equal(resolveEffectiveDiffMode(mixed, "split"), "split");

  const segs = parseInlineMarkdown("See [Docs (v1)](https://example.com/a_(b)) and `code` **bold** *em*");
  assert.deepEqual(segs.map((s) => s.kind), ["text", "link", "text", "code", "text", "bold", "text", "italic"]);
  const linkSeg = segs[1] as Extract<typeof segs[number], { kind: "link" }>;
  assert.equal(linkSeg.label, "Docs (v1)");
  assert.equal(linkSeg.url, "https://example.com/a_(b)");
  assert.equal(formatOsc8Link("Docs", "https://example.com\x07evil", false), "\x1b]8;;https://example.comevil\x07Docs\x1b]8;;\x07");
  assert.equal(formatOsc8Link("Docs", "https://example.com", true), "Docs (https://example.com)");

  assert.equal(
    formatRelativeToolPath("Read /C:/proj/src/App.tsx", "C:\\proj"),
    "Read src/App.tsx",
  );
  assert.equal(formatElapsedDuration(450), "0.5s");
  assert.equal(formatElapsedDuration(14_200), "14s");
  assert.equal(formatElapsedDuration(72_000), "1m 12s");

  const msgs = [
    { role: "assistant", text: "First reply\n```ts\nconst x = 1;\n```" },
    { role: "user", text: "follow up" },
    { role: "assistant", text: "Second reply\n```py\nprint(42)\n```" },
  ];
  assert.equal(extractLastAssistantText(msgs), msgs[2].text);
  assert.deepEqual(extractLastCodeBlock(msgs), { lang: "py", code: "print(42)", lineCount: 1 });
});

test("layout & mouse: scrollbar metrics, PromptFooter, PermissionDock, Autocomplete & scrollbar hit-tests", () => {
  const hiddenBar = computeScrollbarMetrics(10, 20, 0);
  assert.equal(hiddenBar.visible, false);
  const topBar = computeScrollbarMetrics(100, 10, 0);
  assert.equal(topBar.visible, true);
  assert.equal(topBar.thumbStart, 0);
  const bottomBar = computeScrollbarMetrics(100, 10, 90);
  assert.equal(bottomBar.thumbStart, bottomBar.trackHeight - bottomBar.thumbSize);

  assert.equal(hitTestTranscriptScrollbar(0, 10, 50), 50);
  assert.equal(hitTestTranscriptScrollbar(9, 10, 50), 0);

  const footer = computePromptFooterLayout({
    effectiveWidth: 75,
    modeLabel: "auto",
    modelLabel: "Gemini Neon",
    effortLabel: "high",
    animations: false,
  });
  assert.deepEqual(hitTestPromptFooter(footer.mode.start, footer), { kind: "mode" });
  assert.deepEqual(hitTestPromptFooter(footer.mode.end - 1, footer), { kind: "mode" });
  assert.deepEqual(hitTestPromptFooter(footer.model!.start, footer), { kind: "model" });
  assert.deepEqual(hitTestPromptFooter(footer.effort!.start, footer), { kind: "effort" });
  assert.ok(footer.tabMode, "Expected tabMode span when rightHint is shown");
  assert.deepEqual(hitTestPromptFooter(footer.tabMode!.start, footer), { kind: "tab_mode" });
  assert.deepEqual(hitTestPromptFooter(footer.tabMode!.end - 1, footer), { kind: "tab_mode" });
  assert.deepEqual(hitTestPromptFooter(footer.commands!.start, footer), { kind: "commands" });
  // Separators and gaps return null
  assert.equal(hitTestPromptFooter(footer.mode.end + 1, footer), null);
  assert.equal(hitTestPromptFooter(footer.tabMode!.end + 1, footer), null);
  assert.equal(hitTestPromptFooter(footer.effort!.end + 1, footer), null);

  assert.equal(
    hitTestPermissionDock(5, 4, {
      width: 60,
      options: [{ name: "Allow once" }, { name: "Reject" }],
      hasSummary: false,
    }),
    0,
  );
  assert.equal(hitTestAutocomplete(4, 2, { width: 42, itemCount: 5 }), 0);
  assert.equal(hitTestAutocomplete(4, 4, { width: 42, itemCount: 5 }), 2);
});

test("v0.3 composer: undo/redo stack, paste chip lookup/expand & external editor resolution", () => {
  // Undo / redo multi-step + future clear
  let stack = createUndoStack();
  stack = pushUndoSnapshot(stack, { value: "", cursor: 0 });
  stack = pushUndoSnapshot(stack, { value: "hi", cursor: 2 });
  stack = pushUndoSnapshot(stack, { value: "hi", cursor: 2 }); // dedup
  assert.equal(stack.past.length, 2);

  const u1 = undoComposer(stack, { value: "hi there", cursor: 8 });
  assert.ok(u1);
  assert.deepEqual(u1.state, { value: "hi", cursor: 2 });

  const u2 = undoComposer(u1.stack, u1.state);
  assert.ok(u2);
  assert.deepEqual(u2.state, { value: "", cursor: 0 });
  assert.equal(undoComposer(u2.stack, u2.state), null);

  const r1 = redoComposer(u2.stack, u2.state);
  assert.ok(r1);
  assert.deepEqual(r1.state, { value: "hi", cursor: 2 });

  const branched = pushUndoSnapshot(r1.stack, { value: "new", cursor: 3 });
  assert.equal(branched.future.length, 0);

  // Paste chip lookup & single expansion ($1 / $$ preserved verbatim)
  const raw = "line1 $1\nline2 $$\nline3\nline4";
  const { insertText, block } = processPastedText(raw, []);
  assert.ok(block);
  const full = `pre ${insertText} post`;
  assert.equal(findPasteBlockAtCursor(full, 0, [block]), null);
  assert.equal(findPasteBlockAtCursor(full, 6, [block])?.token, block.token);
  assert.equal(
    findPasteBlockAtVisualPos({
      value: full,
      cursorPos: full.length,
      innerWidth: 40,
      rowIndex: 0,
      colIndex: 5,
      blocks: [block],
    })?.token,
    block.token,
  );
  const expanded = expandSinglePasteBlock(full, block);
  assert.equal(expanded.value, `pre ${raw} post`);

  // External editor command parsing & precedence
  assert.deepEqual(parseCommandString('"C:\\Program Files\\VS Code\\code.cmd" --wait -n'), {
    command: "C:\\Program Files\\VS Code\\code.cmd",
    args: ["--wait", "-n"],
  });
  assert.equal(
    resolveExternalEditorCommand({
      env: { VISUAL: "nvim -u NONE", EDITOR: "nano" },
      platform: "linux",
      hasCommand: () => true,
    }).display,
    "nvim -u NONE",
  );
  assert.equal(
    resolveExternalEditorCommand({
      env: { EDITOR: "nano" },
      platform: "linux",
      hasCommand: () => true,
    }).display,
    "nano",
  );
  assert.equal(
    resolveExternalEditorCommand({
      env: {},
      platform: "win32",
      hasCommand: (cmd) => cmd === "code",
    }).display,
    "code --wait",
  );
  assert.equal(
    resolveExternalEditorCommand({
      env: {},
      platform: "win32",
      hasCommand: () => false,
    }).display,
    "notepad.exe",
  );
  assert.equal(
    resolveExternalEditorCommand({
      env: {},
      platform: "linux",
      hasCommand: () => false,
    }).display,
    "vi",
  );
});

test("v0.3 autocomplete: inline slash-command argument suggestions", () => {
  const cmds = [
    { name: "/theme", description: "Switch theme" },
    { name: "/effort", description: "Reasoning effort" },
    { name: "/diff", description: "Diff view" },
  ];
  const providers = {
    "/theme": () => [
      { value: "tokyonight", description: "built-in" },
      { value: "dracula", description: "built-in" },
    ],
    "/effort": () => [
      { value: "low" },
      { value: "high" },
      { value: "xhigh" },
    ],
    "/diff": () => [
      { value: "auto" },
      { value: "split" },
      { value: "unified" },
    ],
  };

  const th = computeAutocomplete("/theme tok", cmds, [], 8, providers);
  assert.ok(th);
  assert.equal(th.items[0].kind, "arg");
  assert.equal(th.items[0].label, "tokyonight");
  assert.equal(applyAutocompleteItem("/theme tok", th, th.items[0]), "/theme tokyonight");

  const ef = computeAutocomplete("/effort h", cmds, [], 8, providers);
  assert.ok(ef);
  assert.equal(ef.items[0].label, "high");

  const df = computeAutocomplete("/diff s", cmds, [], 8, providers);
  assert.ok(df);
  assert.equal(df.items[0].label, "split");

  // Second argument stops arg completion
  assert.equal(computeAutocomplete("/theme tok extra", cmds, [], 8, providers), null);
});

test("v0.3 clipboard, transcript-tools, snippets, config, diagnostics & F1 parser", async () => {
  // Numbered code blocks
  const msgs = [
    { id: "1", role: "user", text: "First prompt needle" },
    { id: "2", role: "assistant", text: "A\n```ts\nconst a = 1;\n```\nB\n```py\nprint(2)\n```" },
    { id: "3", role: "user", text: "Second prompt" },
    { id: "4", role: "assistant", text: "C with NEEDLE\n```sh\necho hi\n```" },
  ];
  const allBlocks = extractAllCodeBlocks(msgs);
  assert.equal(allBlocks.length, 3);
  assert.deepEqual(allBlocks.map((b) => b.index), [1, 2, 3]);
  assert.equal(extractCodeBlockByIndex(msgs, 2)?.lang, "py");
  assert.equal(extractCodeBlockByIndex(msgs, 2)?.code, "print(2)");
  assert.equal(extractCodeBlockByIndex(msgs, 0), null);
  assert.equal(extractCodeBlockByIndex(msgs, 99), null);

  // Transcript search & turn jumping
  const matches = searchTranscript(msgs, "needle");
  assert.equal(matches.length, 2);
  assert.equal(matches[0].messageId, "1");
  assert.equal(matches[1].messageId, "4");
  assert.equal(findAdjacentUserTurn(msgs, 3, -1), 2);
  assert.equal(findAdjacentUserTurn(msgs, 2, -1), 0);
  assert.equal(findAdjacentUserTurn(msgs, 0, -1), null);
  assert.equal(findAdjacentUserTurn(msgs, 0, 1), 2);
  assert.equal(findAdjacentUserTurn(msgs, 2, 1), null);

  // Export Markdown formatting
  assert.equal(
    formatDefaultExportFilename(new Date(2026, 11, 27, 9, 5)),
    "agyui-session-20261227-0905.md",
  );
  const md = formatSessionMarkdown({
    title: "Demo Session",
    cwd: "/repo",
    model: "gemini-4-neon",
    mode: "auto",
    effort: "high",
    messages: [
      ...msgs,
      { id: "5", role: "diff", path: "src/a.ts", text: "+const x = 1;" },
    ],
  });
  assert.equal(md.includes("# Demo Session"), true);
  assert.equal(md.includes("## User"), true);
  assert.equal(md.includes("## Assistant"), true);
  assert.equal(md.includes("### Diff: `src/a.ts`"), true);

  // Custom snippets loader (global + project override + $ARGUMENTS safety)
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "agyui-v03-"));
  try {
    const cfgDir = path.join(tmpRoot, "cfg");
    const projDir = path.join(tmpRoot, "proj");
    fs.mkdirSync(path.join(cfgDir, "commands"), { recursive: true });
    fs.mkdirSync(path.join(projDir, ".agyui", "commands"), { recursive: true });
    fs.writeFileSync(
      path.join(cfgDir, "commands", "review.md"),
      "# Global review\nGlobal review for $ARGUMENTS",
      "utf8",
    );
    fs.writeFileSync(
      path.join(projDir, ".agyui", "commands", "review.md"),
      "# Project review\nReview carefully: $ARGUMENTS",
      "utf8",
    );
    fs.writeFileSync(
      path.join(cfgDir, "commands", "commit.md"),
      "# Draft commit\nWrite a concise commit message.",
      "utf8",
    );
    const loaded = loadCustomSnippets({ cwd: projDir, configDir: cfgDir });
    assert.equal(loaded.length, 2);
    const review = loaded.find((s) => s.name === "/review")!;
    assert.equal(review.source, "project");
    assert.equal(review.description, "Project review");
    assert.equal(expandSnippetTemplate(review.template, "src/$1.ts"), "# Project review\nReview carefully: src/$1.ts");
    const commit = loaded.find((s) => s.name === "/commit")!;
    assert.equal(
      expandSnippetTemplate(commit.template, "fix bug"),
      "# Draft commit\nWrite a concise commit message.\n\nfix bug",
    );

    // Config scrollStep & diffMaxLines defaults, clamping & persistence
    assert.equal(DEFAULT_CONFIG.scrollStep, 3);
    assert.equal(DEFAULT_CONFIG.diffMaxLines, 20);
    saveConfig({ scrollStep: 99, diffMaxLines: 1 }, cfgDir);
    const clampedLowHigh = loadConfig(cfgDir);
    assert.equal(clampedLowHigh.scrollStep, 12);
    assert.equal(clampedLowHigh.diffMaxLines, 5);
    saveConfig({ scrollStep: 0, diffMaxLines: 999 }, cfgDir);
    const clamped2 = loadConfig(cfgDir);
    assert.equal(clamped2.scrollStep, 1);
    assert.equal(clamped2.diffMaxLines, 200);

    // Diagnostics: semver comparison & 24h cached update check (mock fetchFn, zero network)
    assert.equal(compareSemver("0.2.0", "0.3.0"), -1);
    assert.equal(compareSemver("v0.3.0", "0.3.0-beta.1"), 0);
    assert.equal(compareSemver("1.0.0", "0.9.9"), 1);

    let fetchCount = 0;
    const mockFetch = (async () => {
      fetchCount += 1;
      return { ok: true, json: async () => ({ version: "0.4.0" }) } as Response;
    }) as typeof fetch;

    const first = await checkForUpdateCached("0.3.0", {
      configDir: cfgDir,
      now: 1_000_000,
      fetchFn: mockFetch,
    });
    assert.equal(first.updateAvailable, true);
    assert.equal(first.latestVersion, "0.4.0");
    assert.equal(first.fromCache, false);
    assert.equal(fetchCount, 1);

    const second = await checkForUpdateCached("0.3.0", {
      configDir: cfgDir,
      now: 1_000_000 + 60_000,
      fetchFn: mockFetch,
    });
    assert.equal(second.fromCache, true);
    assert.equal(second.updateAvailable, true);
    assert.equal(fetchCount, 1);

    const disabled = await checkForUpdateCached("0.3.0", {
      configDir: cfgDir,
      disabled: true,
      fetchFn: mockFetch,
    });
    assert.equal(disabled.updateAvailable, false);
    assert.equal(fetchCount, 1);

    // Doctor report formatting
    const report = formatDoctorReport({
      appVersion: "0.3.0",
      agyAvailable: true,
      agyVersion: "1.6.4",
      transportLabel: "acp v1.6.4",
      acpLatencyMs: 120,
      mcpEnabledCount: 3,
      mcpTotalCount: 4,
      terminalCols: 120,
      terminalRows: 40,
      mouseEnabled: true,
      mono: false,
      snippetCount: 2,
      gitStatus: { branch: "main", dirtyCount: 2 },
      configDir: cfgDir,
      env: { COLORTERM: "truecolor" },
    });
    assert.equal(report.includes("agyui Doctor (v0.3.0)"), true);
    assert.equal(report.includes("handshake: 120 ms"), true);
    assert.equal(report.includes("3/4 enabled"), true);
    assert.equal(report.includes("main (*2)"), true);
    assert.equal(report.includes("truecolor: yes"), true);

    // Untracked file diff fallback
    const newFile = path.join(projDir, "hello.txt");
    fs.writeFileSync(newFile, "alpha\nbeta\n", "utf8");
    const untracked = await fetchGitFileDiff(projDir, "hello.txt");
    assert.equal(untracked.isDiff, true);
    assert.equal(untracked.diffText.includes("+alpha"), true);

    // F1 escape sequence extraction
    assert.deepEqual(extractF1KeyEvents("a\x1bOPb\x1b[11~c\x1b[[Ad"), {
      passthrough: "abcd",
      count: 3,
    });
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("agy-control: renderQuotaBarParts invariants, clamping & mono ASCII safety", () => {
  assert.deepEqual(renderQuotaBarParts(0, 10, false), { filled: "", empty: "\u2591".repeat(10) });
  assert.deepEqual(renderQuotaBarParts(1, 10, false), { filled: "\u2588".repeat(10), empty: "" });
  assert.deepEqual(renderQuotaBarParts(0, 0, false), { filled: "", empty: "" });

  for (const frac of [-0.5, 0, 0.25, 0.56, 0.88, 1, 1.5, Number.NaN]) {
    const colorBar = renderQuotaBarParts(frac, 12, false);
    assert.equal([...colorBar.filled].length + [...colorBar.empty].length, 12);
    const monoBar = renderQuotaBarParts(frac, 12, true);
    assert.equal([...monoBar.filled].length + [...monoBar.empty].length, 12);
    assert.equal(/[^\x20-\x7e]/.test(monoBar.filled + monoBar.empty), false);
  }

  const halfBar = renderQuotaBarParts(0.56, 10, false);
  assert.equal(halfBar.filled.includes("\u258c"), true);
  assert.equal(renderQuotaBarParts(0.88, 10, true).filled, "#########");
  assert.equal(renderQuotaBarParts(0.88, 10, true).empty, "-");
});

test("composer: resolveCursorPosAtVisualPos handles empty, mid-text, cursor glyph, multiline, wrap & clamping", () => {
  // Empty input always resolves to 0
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "",
      cursorPos: 0,
      innerWidth: 20,
      cursorGlyph: "\u258f",
      rowIndex: 0,
      colIndex: 5,
    }),
    0,
  );

  // Single line with cursor inside ("he|llo")
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "hello",
      cursorPos: 2,
      innerWidth: 20,
      cursorGlyph: "\u258f",
      rowIndex: 0,
      colIndex: 0,
    }),
    0,
  );
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "hello",
      cursorPos: 2,
      innerWidth: 20,
      cursorGlyph: "\u258f",
      rowIndex: 0,
      colIndex: 2, // click on cursor glyph
    }),
    2,
  );
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "hello",
      cursorPos: 2,
      innerWidth: 20,
      cursorGlyph: "\u258f",
      rowIndex: 0,
      colIndex: 4, // 'l' after cursor -> orig 3
    }),
    3,
  );
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "hello",
      cursorPos: 2,
      innerWidth: 20,
      cursorGlyph: "\u258f",
      rowIndex: 0,
      colIndex: 99, // past end of line
    }),
    5,
  );

  // Multiline with empty middle line ("ab\n\ncd")
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "ab\n\ncd",
      cursorPos: 6,
      innerWidth: 20,
      cursorGlyph: "\u258f",
      rowIndex: 1,
      colIndex: 3,
    }),
    3,
  );
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "ab\n\ncd",
      cursorPos: 6,
      innerWidth: 20,
      cursorGlyph: "\u258f",
      rowIndex: 2,
      colIndex: 1,
    }),
    5,
  );

  // Hard-wrapped line & row clamping (paddingTop = -1, bottom cap = 99)
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "abcdefghij",
      cursorPos: 10,
      innerWidth: 4,
      cursorGlyph: "\u258f",
      rowIndex: -1, // paddingTop clamps to row 0
      colIndex: 2,
    }),
    2,
  );
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "abcdefghij",
      cursorPos: 10,
      innerWidth: 4,
      cursorGlyph: "\u258f",
      rowIndex: 1,
      colIndex: 1,
    }),
    5,
  );
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "abcdefghij",
      cursorPos: 10,
      innerWidth: 4,
      cursorGlyph: "\u258f",
      rowIndex: 99, // bottom cap clamps to last row
      colIndex: 99,
    }),
    10,
  );
});

test("mouse: hitTestModalRect, bottom bar, find bar & narrow PromptFooter model/badge spans", () => {
  // 1. hitTestModalRect for picker, keys, and preview (color & mono)
  const pickerRect = { x: 10, y: 4, width: 60, height: 15 };
  assert.deepEqual(hitTestModalRect(5, 5, pickerRect, { kind: "picker", visibleCount: 4 }), {
    kind: "outside",
  });
  // close label "esc" sits at cols [rect.x+width-2-3 .. rect.x+width-2) = [65..68) -> 1-based [66..68]
  assert.deepEqual(hitTestModalRect(66, 6, pickerRect, { kind: "picker", closeLabel: "esc", visibleCount: 4 }), {
    kind: "close",
  });
  // option 0 sits at rect.y + 5 = 9 -> 1-based row 10
  assert.deepEqual(hitTestModalRect(20, 10, pickerRect, { kind: "picker", visibleCount: 4 }), {
    kind: "option",
    visibleIndex: 0,
  });
  assert.deepEqual(hitTestModalRect(20, 13, pickerRect, { kind: "picker", visibleCount: 4 }), {
    kind: "option",
    visibleIndex: 3,
  });
  assert.deepEqual(hitTestModalRect(20, 14, pickerRect, { kind: "picker", visibleCount: 4 }), {
    kind: "inside",
  });
  // mono border shifts title row & close label by 1 cell inward
  assert.deepEqual(
    hitTestModalRect(65, 7, pickerRect, { kind: "picker", closeLabel: "esc", mono: true, visibleCount: 4 }),
    { kind: "close" },
  );
  // keys modal closeLabel "esc / F1"
  assert.deepEqual(hitTestModalRect(62, 6, pickerRect, { kind: "keys", closeLabel: "esc / F1" }), {
    kind: "close",
  });
  // preview modal expand_paste footer action
  const previewRect = { x: 10, y: 4, width: 80, height: 16 };
  // footerRow = 4 + 16 - 2 = 18 (1-based row 19); localContentX = col0 - 12
  assert.deepEqual(
    hitTestModalRect(12 + 18 + 1, 19, previewRect, {
      kind: "preview",
      footerActionSpan: { start: 18, end: 33 },
    }),
    { kind: "action", action: "expand_paste" },
  );

  // 2. computeBottomBarLayout & hitTestBottomBar (color, mono, narrow clipping)
  const wideBar = computeBottomBarLayout({
    cols: 120,
    padX: 2,
    gitBranch: "main",
    gitDirtyCount: 3,
    cwd: "C:/repo/demo",
    themeName: "tokyonight",
    transportLabel: "acp",
    diffMode: "unified",
    updateHint: "update v0.4.0",
    mono: false,
  });
  assert.ok(wideBar.gitSpan && wideBar.cwdSpan && wideBar.themeSpan && wideBar.transportSpan && wideBar.diffSpan && wideBar.updateSpan);
  assert.equal(hitTestBottomBar(wideBar.gitSpan!.start, wideBar), "git");
  assert.equal(hitTestBottomBar(wideBar.cwdSpan!.start, wideBar), "cwd");
  assert.equal(hitTestBottomBar(wideBar.themeSpan!.start, wideBar), "theme");
  assert.equal(hitTestBottomBar(wideBar.transportSpan!.start, wideBar), "transport");
  assert.equal(hitTestBottomBar(wideBar.diffSpan!.start, wideBar), "diff");
  assert.equal(hitTestBottomBar(wideBar.updateSpan!.start, wideBar), "update");
  assert.equal(hitTestBottomBar(wideBar.themeSpan!.end, wideBar), null); // separator gap

  const monoBar = computeBottomBarLayout({
    cols: 100,
    padX: 2,
    gitBranch: "feat/x",
    gitDirtyCount: 1,
    cwd: "C:/repo",
    themeName: "agy-opencode",
    transportLabel: "acp",
    diffMode: "split",
    mono: true,
  });
  assert.equal(/[^\x20-\x7e]/.test(monoBar.leftText + monoBar.rightText), false);
  assert.equal(monoBar.gitSpan?.text.startsWith("git:"), true);

  const narrowBar = computeBottomBarLayout({
    cols: 40,
    padX: 1,
    gitBranch: "main",
    gitDirtyCount: 0,
    cwd: "C:/very/long/path",
    themeName: "tokyonight",
    transportLabel: "acp",
    diffMode: "unified",
    mono: false,
  });
  assert.equal([...narrowBar.leftText].length + [...narrowBar.rightText].length <= 40, true);

  // 3. computeFindBarLayout & hitTestFindBar
  const wideFind = computeFindBarLayout({ width: 80, mono: false });
  assert.equal(wideFind.showHint, true);
  assert.equal(hitTestFindBar(wideFind.inputSpan.start, wideFind), "input");
  assert.equal(hitTestFindBar(wideFind.nextSpan!.start, wideFind), "next");
  assert.equal(hitTestFindBar(wideFind.prevSpan!.start, wideFind), "prev");
  assert.equal(hitTestFindBar(wideFind.closeSpan!.start, wideFind), "close");
  assert.equal(hitTestFindBar(wideFind.nextSpan!.end, wideFind), null);

  const narrowFind = computeFindBarLayout({ width: 44, mono: true });
  assert.equal(narrowFind.showHint, false);
  assert.equal(narrowFind.nextSpan, null);
  assert.equal(hitTestFindBar(5, narrowFind), "input");

  // 4. Narrow PromptFooter keeps model span (when effort empty) & badge span
  const narrowFooter = computePromptFooterLayout({
    effectiveWidth: 28,
    modeLabel: "plan",
    modelLabel: "gemini-very-long-model",
    effortLabel: "",
    statusBadge: "sandbox",
    mono: false,
  });
  assert.ok(narrowFooter.model, "Expected narrow model span when effort is empty");
  assert.ok(narrowFooter.badge, "Expected badge span when statusBadge is set");
  assert.deepEqual(hitTestPromptFooter(narrowFooter.model!.start, narrowFooter), { kind: "model" });
  assert.deepEqual(hitTestPromptFooter(narrowFooter.badge!.start, narrowFooter), { kind: "badge" });
});

test("motion: hasAstralGlyphs & resolveSafeSpinnerAnimation prevent astral octants on win32", () => {
  assert.equal(hasAstralGlyphs(SPINNER_PRESETS["block-soft-slide"]), true);
  assert.equal(hasAstralGlyphs(SPINNER_PRESETS["quadrant-orbit"]), false);
  assert.equal(hasAstralGlyphs(SPINNER_PRESETS.ascii), false);

  const prevEnv = process.env.AGYUI_OCTANT_SPINNER;
  delete process.env.AGYUI_OCTANT_SPINNER;
  try {
    assert.equal(
      resolveSafeSpinnerAnimation("block-soft-slide", { platform: "win32" }),
      SPINNER_PRESETS["quadrant-orbit"],
    );
    assert.equal(
      resolveSafeSpinnerAnimation("block-soft-slide", { platform: "darwin" }),
      SPINNER_PRESETS["block-soft-slide"],
    );
    assert.equal(
      resolveSafeSpinnerAnimation("block-soft-slide", { platform: "linux" }),
      SPINNER_PRESETS["block-soft-slide"],
    );
    assert.equal(
      resolveSafeSpinnerAnimation("block-soft-slide", { platform: "win32", allowOctants: true }),
      SPINNER_PRESETS["block-soft-slide"],
    );
    assert.equal(
      resolveSafeSpinnerAnimation("block-soft-slide", { platform: "win32", mono: true }),
      SPINNER_PRESETS.ascii,
    );
  } finally {
    if (prevEnv === undefined) delete process.env.AGYUI_OCTANT_SPINNER;
    else process.env.AGYUI_OCTANT_SPINNER = prevEnv;
  }
});

test("mouse: hitTestModalRect supports picker footerActionSpan (MCP disconnect/connect)", () => {
  const rect = { x: 20, y: 5, width: 60, height: 14 };
  // innerW = 60 - 4 = 56; "disconnect space" is 16 chars -> [40..56)
  // footerRow = 5 + 14 - 2 = 17 (1-based row 18); localContentX = col0 - 22
  assert.deepEqual(
    hitTestModalRect(22 + 44 + 1, 18, rect, {
      kind: "picker",
      visibleCount: 2,
      footerActionSpan: { start: 40, end: 56 },
    }),
    { kind: "action", action: "picker_footer" },
  );
  assert.deepEqual(
    hitTestModalRect(22 + 10 + 1, 18, rect, {
      kind: "picker",
      visibleCount: 2,
      footerActionSpan: { start: 40, end: 56 },
    }),
    { kind: "inside" },
  );
  // mono shifts border by +1 -> innerW = 54, localContentX = col0 - 23, footerRow = 16 (1-based row 17)
  assert.deepEqual(
    hitTestModalRect(23 + 42 + 1, 17, rect, {
      kind: "picker",
      mono: true,
      visibleCount: 2,
      footerActionSpan: { start: 38, end: 54 },
    }),
    { kind: "action", action: "picker_footer" },
  );
});

test("plan/build: mode label, Tab toggle, parseAgyModeInput & plan handoff bar hit-test", () => {
  assert.equal(formatAgyModeLabel("auto"), "Build");
  assert.equal(formatAgyModeLabel("plan"), "Plan");
  assert.equal(formatAgyModeLabel("accept-edits"), "accept-edits");

  assert.equal(togglePlanBuildMode("auto"), "plan");
  assert.equal(togglePlanBuildMode("plan"), "auto");
  assert.equal(togglePlanBuildMode("accept-edits"), "plan");

  assert.equal(parseAgyModeInput("build"), "auto");
  assert.equal(parseAgyModeInput("Build"), "auto");
  assert.equal(parseAgyModeInput("auto"), "auto");
  assert.equal(parseAgyModeInput("plan"), "plan");
  assert.equal(parseAgyModeInput("accept-edits"), "accept-edits");
  assert.equal(parseAgyModeInput("invalid"), null);

  const wide = computePlanBarLayout({ width: 72, mono: false });
  assert.equal(wide.compact, false);
  assert.equal(wide.buildLabel, "[Build & Execute]");
  assert.equal(wide.dismissLabel, "[Dismiss]");
  assert.equal(hitTestPlanBar(wide.buildSpan.start, wide), "build");
  assert.equal(hitTestPlanBar(wide.dismissSpan.start, wide), "dismiss");
  assert.equal(hitTestPlanBar(wide.buildSpan.end, wide), null);

  const narrowMono = computePlanBarLayout({ width: 38, mono: true });
  assert.equal(narrowMono.compact, true);
  assert.equal(narrowMono.buildLabel, "[Build]");
  assert.equal(/[^\x20-\x7e]/.test(narrowMono.prefixText + narrowMono.buildLabel + narrowMono.dismissLabel), false);
  assert.equal(hitTestPlanBar(narrowMono.buildSpan.start, narrowMono), "build");
});

test("bugfix: formatRelativeToolPath decodes %20 file:/// URIs & preserves sibling directories", () => {
  assert.equal(
    formatRelativeToolPath(
      "Edit file:///C:/Users/dev/agy%20cli%20new%20skin/src/App.tsx",
      "C:\\Users\\dev\\agy cli new skin",
    ),
    "Edit src/App.tsx",
  );
  // Sibling directory sharing the same prefix must NEVER be corrupted to `.-other/...`
  assert.equal(
    formatRelativeToolPath("Read /tmp/app-other/file.ts", "/tmp/app"),
    "Read /tmp/app-other/file.ts",
  );
  assert.equal(
    formatRelativeToolPath("Read C:\\proj-2\\index.ts", "C:\\proj"),
    "Read C:\\proj-2\\index.ts",
  );
  assert.equal(
    formatRelativeToolPath("Read C:\\proj\\index.ts", "C:\\proj"),
    "Read index.ts",
  );
});

test("bugfix: parseUnifiedDiff preserves --- / +++ lines inside hunks without corrupting path", () => {
  const diff = [
    "--- a/src/doc.md",
    "+++ b/src/doc.md",
    "@@ -1,4 +1,4 @@",
    " title: test",
    "--- removed sql comment",
    "----",
    "+++ added plus line",
    " end",
  ].join("\n");
  const parsed = parseUnifiedDiff(diff);
  assert.equal(parsed.path, "src/doc.md");
  assert.equal(parsed.deletions, 2);
  assert.equal(parsed.additions, 1);
  assert.equal(parsed.lines.some((l) => l.kind === "remove" && l.text === "-- removed sql comment"), true);
  assert.equal(parsed.lines.some((l) => l.kind === "remove" && l.text === "---"), true);
  assert.equal(parsed.lines.some((l) => l.kind === "add" && l.text === "++ added plus line"), true);

  // Sloppy LLM hunk header with undercounted lines still preserves `--- foo` inside the hunk
  const sloppy = [
    "--- a/query.sql",
    "+++ b/query.sql",
    "@@ -1,1 +1,1 @@",
    " SELECT 1;",
    "--- old comment",
    "+-- new comment",
  ].join("\n");
  const parsedSloppy = parseUnifiedDiff(sloppy);
  assert.equal(parsedSloppy.path, "query.sql");
  assert.equal(parsedSloppy.deletions, 1);
  assert.equal(parsedSloppy.additions, 1);
});

test("bugfix & FR-08: mono table expansion width, nested fences, space-paren function, Unicode math & Mermaid", () => {
  // 1. Mono grid table with expanding non-ASCII chars (`—` -> `--`, `…` -> `...`, `→` -> `->`, `✓` -> `OK`)
  const monoTable = formatGridTable(
    ["Feature", "Status"],
    [["A \u2192 B \u2014 done\u2026", "\u2713"]],
    28,
    true,
  );
  const firstWidth = [...monoTable[0]].length;
  for (const line of monoTable) {
    assert.equal([...line].length <= 28, true, `Mono table overflow: ${line}`);
    assert.equal([...line].length, firstWidth, `Misaligned mono table row: ${line}`);
    assert.equal(/[^\x20-\x7e]/.test(line), false);
  }

  // 2. Variable-length 4-backtick outer fence preserves inner triple-backticks & c# lang
  const nestedMd = [
    "````markdown",
    "```c#",
    "Console.WriteLine();",
    "```",
    "````",
  ].join("\n");
  const nestedBlocks = parseMarkdown(nestedMd);
  assert.equal(nestedBlocks.length, 1);
  assert.equal(nestedBlocks[0].type, "code");
  assert.equal(nestedBlocks[0].type === "code" && nestedBlocks[0].lines.includes("```c#"), true);

  // 3. Space before `(` still tokenizes as function
  const fnTokens = tokenizeCodeLine("foo (bar)", "ts");
  assert.equal(fnTokens.some((t) => t.kind === "function" && t.text === "foo"), true);

  // 4. Unicode LaTeX math (block + inline) & strict currency/env-var non-matching
  assert.equal(renderUnicodeMath("\\frac{\\alpha + \\beta}{2} \\le \\sqrt{x^2 + 1}", false), "(\u03b1 + \u03b2)/(2) \u2264 \u221a(x\u00b2 + 1)");
  const monoMath = renderUnicodeMath("\\frac{\\alpha + \\beta}{2} \\le \\sqrt{x^2}", true);
  assert.equal(/[^\x20-\x7e]/.test(monoMath), false);
  assert.equal(monoMath.includes("(alpha + beta)/(2)"), true);

  const mathBlocks = parseMarkdown("$$\n\\sum_{i=1}^{n} i^2\n$$\n\nInline $\\alpha + \\beta = 1$ end.");
  assert.equal(mathBlocks.some((b) => b.type === "math"), true);
  const inlineSegs = parseInlineMarkdown("Value $\\alpha + \\beta = 1$, cost $5 and $10, $5+$10, $FOO=$BAR, $HOME");
  const mathSegs = inlineSegs.filter((s) => s.kind === "math");
  assert.equal(mathSegs.length, 1);
  assert.equal(mathSegs[0].kind === "math" && mathSegs[0].text, "\\alpha + \\beta = 1");

  // 5. Mermaid flowchart (including chained edges) & sequenceDiagram + unrecognized fallback
  const flowLines = renderMermaidDiagram(
    ["flowchart LR", "A[Start] --> B[Build] -->|ok| C[Ship]"],
    60,
    false,
  );
  assert.ok(flowLines && flowLines.length === 2);
  assert.equal(flowLines![0].includes("[Start]") && flowLines![0].includes("[Build]"), true);
  assert.equal(flowLines![1].includes("(ok)") && flowLines![1].includes("[Ship]"), true);

  const flowMono = renderMermaidDiagram(["graph TD", "A --> B"], 40, true);
  assert.ok(flowMono && flowMono.length === 1);
  assert.equal(/[^\x20-\x7e]/.test(flowMono![0]), false);

  const seqLines = renderMermaidDiagram(["sequenceDiagram", "Client->>Server: request"], 50, false);
  assert.ok(seqLines && seqLines[0].includes("Client") && seqLines[0].includes("Server: request"));
  assert.equal(renderMermaidDiagram(["pie", '"A" : 50'], 40, false), null);
});

test("bugfix: mono cursor mapping with expanded Unicode, pre-aborted runAgyTurnStream, corrupt custom v2 theme & FR-07 ICONS_MONO", async () => {
  // 1. Visual-to-original cursor mapping when monoSanitize expands `→` (1 cp) to `->` (2 visual chars)
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "\u2192ab",
      cursorPos: 3,
      innerWidth: 20,
      cursorGlyph: "_",
      mono: true,
      rowIndex: 0,
      colIndex: 2, // visual "->ab_" -> col 2 is 'a' -> orig index 1
    }),
    1,
  );
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "\u2192ab",
      cursorPos: 3,
      innerWidth: 20,
      cursorGlyph: "_",
      mono: true,
      rowIndex: 0,
      colIndex: 3, // col 3 is 'b' -> orig index 2
    }),
    2,
  );

  // 2. Pre-aborted AbortSignal exits cleanly without spawning `agy`
  const ac = new AbortController();
  ac.abort();
  const evs: AgyUiEvent[] = [];
  await runAgyTurnStream("hello", {}, (e) => evs.push(e), ac.signal);
  assert.equal(evs.some((e) => e.type === "error"), true);
  assert.equal(evs.some((e) => e.type === "turn_done"), true);

  // 3. Corrupt v2 custom theme with circular $ref never throws in resolveNamedTheme
  const safeTheme = resolveNamedTheme("broken-custom", "dark", "root", {
    "broken-custom": {
      text: { base: "$text.muted", muted: "$text.base" },
    },
  });
  assert.equal(typeof safeTheme.background.base, "string");

  // 4. FR-07 ICONS + ICONS_MONO complete parity & pure 7-bit ASCII
  assert.equal(ICONS.warning, "!");
  assert.equal(ICONS.question, "?");
  for (const key of Object.keys(ICONS) as Array<keyof typeof ICONS>) {
    assert.ok(ICONS_MONO[key].length > 0, `Missing ICONS_MONO entry for ${key}`);
    assert.equal(/[^\x20-\x7e]/.test(ICONS_MONO[key]), false, `Non-ASCII in ICONS_MONO.${key}`);
  }

  // 5. Doctor v-prefix dedup & Markdown export dynamic fence for diffs containing triple backticks
  const doc = formatDoctorReport({
    appVersion: "0.3.5",
    agyAvailable: true,
    agyVersion: "v1.6.4",
    transportLabel: "acp",
    acpLatencyMs: 12,
    mcpEnabledCount: 1,
    mcpTotalCount: 2,
    terminalCols: 100,
    terminalRows: 30,
    mouseEnabled: true,
    mono: false,
    snippetCount: 0,
  });
  assert.equal(doc.includes("(v1.6.4)"), true);
  assert.equal(doc.includes("(vv1.6.4)"), false);

  const md = formatSessionMarkdown({
    title: "Fence test",
    cwd: "/repo",
    model: "gemini-4-neon",
    mode: "auto",
    messages: [{ id: "1", role: "diff", path: "README.md", text: "+```ts\n+const x = 1;\n+```" }],
  });
  assert.equal(md.includes("````diff"), true);
});

test("bugfix: Sidebar agentview windowing & scrolled hitTestSidebar + narrow sidebar bounds", () => {
  const conversations = Array.from({ length: 18 }, (_, i) => ({
    id: `conv-${i}`,
    size: "12 KB",
    modified: "2026-12-28 10:00",
    status: "idle",
    title: `Session #${i}`,
  }));
  const win = computeAgentViewWindow(14, conversations.length, 20);
  assert.equal(win.visibleCount, 6); // floor((20 - 7) / 2) = 6
  assert.equal(win.start + win.visibleCount <= conversations.length, true);
  assert.equal(14 >= win.start && 14 < win.start + win.visibleCount, true);

  const hit = hitTestSidebar(4, 6, {
    width: 42,
    height: 20,
    paneMode: "agentview",
    agyMode: "Build",
    effortLabel: "high",
    diffMode: "unified",
    hasContext: false,
    usageGroups: [],
    usageHistory: [0.5],
    mcpServers: [],
    modifiedFiles: [],
    conversations,
    selectedConversationIdx: 14,
  });
  assert.deepEqual(hit, {
    kind: "conversation",
    index: win.start,
    id: `conv-${win.start}`,
  });

  // Narrow sidebar (width=10) does not crash or exceed bounds
  const narrowHit = hitTestSidebar(2, 1, {
    width: 10,
    height: 16,
    paneMode: "sidebar",
    agyMode: "Build",
    effortLabel: "",
    diffMode: "unified",
    hasContext: false,
    usageGroups: [],
    usageHistory: [0.5],
    mcpServers: [],
    modifiedFiles: [],
    conversations: [],
  });
  assert.deepEqual(narrowHit, { kind: "tab", pane: "sidebar" });
});

test("bugfix: openInExternalEditor executes .cmd batch shims cleanly on Windows (with spaces in path)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agyui editor test "));
  try {
    if (process.platform === "win32") {
      const shimPath = path.join(tmpDir, "fake-editor.cmd");
      fs.writeFileSync(
        shimPath,
        "@echo off\r\n> \"%~1\" echo EDITED_VIA_CMD\r\n",
        "utf8",
      );
      const res = openInExternalEditor("initial text", {
        stdout: { isTTY: false },
        stdin: {} as NodeJS.ReadStream,
        editorSpec: { command: shimPath, args: [], display: shimPath },
      });
      assert.equal(res.ok, true, `Expected .cmd editor to succeed, got error: ${res.error}`);
      assert.equal(res.changed, true);
      assert.equal(res.text.trim(), "EDITED_VIA_CMD");
    } else {
      const shimPath = path.join(tmpDir, "fake-editor.sh");
      fs.writeFileSync(shimPath, '#!/bin/sh\necho "EDITED_VIA_SH" > "$1"\n', { mode: 0o755 });
      const res = openInExternalEditor("initial text", {
        stdout: { isTTY: false },
        stdin: {} as NodeJS.ReadStream,
        editorSpec: { command: shimPath, args: [], display: shimPath },
      });
      assert.equal(res.ok, true, `Expected .sh editor to succeed, got error: ${res.error}`);
      assert.equal(res.changed, true);
      assert.equal(res.text.trim(), "EDITED_VIA_SH");
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("bugfix (round 2): markdown math/fence/Mermaid edge cases & grid table tab normalization", () => {
  // 1. Closing `$$` at end of formula line terminates math block instead of swallowing following text
  const closedMath = parseMarkdown("$$\na + b = c$$\n\nAfter paragraph");
  assert.equal(closedMath.length, 2);
  assert.deepEqual(closedMath[0], { type: "math", lines: ["a + b = c"] });
  assert.deepEqual(closedMath[1], { type: "paragraph", text: "After paragraph" });

  // 2. Inline triple backticks at start of line must NOT open an unclosed fenced code block (CommonMark §4.5)
  const inlineCodePara = parseMarkdown("```foo``` is inline\n\nNext para");
  assert.equal(inlineCodePara.length, 2);
  assert.equal(inlineCodePara[0].type, "paragraph");
  assert.equal(inlineCodePara[1].type, "paragraph");

  // 3. Currency followed by math in parentheses must not match across currency `$`
  const curMath = parseInlineMarkdown("Cost $10+foo ($\\alpha = 1$)");
  assert.equal(curMath.filter((s) => s.kind === "math").length, 1);
  assert.equal(curMath.find((s) => s.kind === "math")?.text, "\\alpha = 1");

  // 4. Escaped `\$` inside inline math & inline `$$...$$`
  const escDollar = parseInlineMarkdown("Price $a + \\$5 = b$ and inline $$\\pi + 1$$");
  const mathParts = escDollar.filter((s) => s.kind === "math");
  assert.equal(mathParts.length, 2);
  assert.equal(mathParts[0].text, "a + \\$5 = b");
  assert.equal(renderUnicodeMath(mathParts[0].text, false), "a + $5 = b");
  assert.equal(renderUnicodeMath(mathParts[1].text, false), "\u03c0 + 1");

  // 5. Nested fractions in --mono, protected \text{my_var}, snake_case boundary & cube root
  assert.equal(renderUnicodeMath("\\frac{\\frac{a}{b}}{c}", true), "((a)/(b))/(c)");
  assert.equal(renderUnicodeMath("\\text{my_var} + total_sum = x_1", false), "my_var + total_sum = x\u2081");
  assert.equal(renderUnicodeMath("\\sqrt[3]{x} + \\log(n) \\in \\mathbb{R}", false), "\u221b(x) + log(n) \u2208 \u211d");

  // 6. Mermaid stadium/double-circle/trailing `;`, inline `-- label -->`, quoted `--`, & sequenceDiagram `+`/`-` + aliases
  const mShapes = renderMermaidDiagram(["flowchart LR", "A([Start]) --> B((Done));"], 60, false);
  assert.deepEqual(mShapes, ["[Start] \u2500\u25b8 [Done]"]);
  const mInline = renderMermaidDiagram(["flowchart LR", "A -- yes --> B"], 60, false);
  assert.deepEqual(mInline, ["[A] \u2500\u25b8 (yes) \u2500\u25b8 [B]"]);
  const mQuoted = renderMermaidDiagram(["flowchart LR", 'A["foo -- bar"] --> B'], 60, false);
  assert.deepEqual(mQuoted, ["[foo -- bar] \u2500\u25b8 [B]"]);
  const mSeq = renderMermaidDiagram(
    ["sequenceDiagram", "participant A as Alice", "A->>+Bob: Ping", "Bob-->>-A: Pong", "api-gw-->>-auth-svc: OK", "Note right of A: done"],
    60,
    false,
  );
  assert.deepEqual(mSeq, [
    "Alice \u2500\u25b8 Bob: Ping",
    "Bob \u2504\u25b8 Alice: Pong",
    "api-gw \u2504\u25b8 auth-svc: OK",
    "  (Note Alice: done)",
  ]);

  // 7. Grid table normalizes tabs so visual width never overflows
  const tabTable = formatGridTable(["Col"], [["a\tb\tc"]], 20, false);
  for (const row of tabTable) {
    assert.equal(row.includes("\t"), false);
    assert.equal([...row].length <= 20, true);
  }
});

test("bugfix (round 2): git diff headers & deleted files, LCS buildUnifiedDiffText, split UTF-8 stdin, mono mini header, uppercase .MD snippets, ACP stdin EPIPE safety & prompt tabs", async () => {
  // 1. Real git diff metadata skipped & deleted file path preserved
  const newDiff = parseUnifiedDiff(
    "diff --git a/a.ts b/a.ts\nnew file mode 100644\nindex 000..111\n--- /dev/null\n+++ b/a.ts\n@@ -0,0 +1,1 @@\n+hi",
  );
  assert.equal(newDiff.path, "a.ts");
  assert.equal(newDiff.lines.some((l) => l.text.includes("new file mode")), false);

  const delDiff = parseUnifiedDiff(
    "diff --git a/old.ts b/old.ts\ndeleted file mode 100644\n--- a/old.ts\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-bye",
  );
  assert.equal(delDiff.path, "old.ts");
  assert.equal(delDiff.deletions, 1);
  assert.equal(delDiff.lines.some((l) => l.text.includes("deleted file mode")), false);

  // 2. LCS buildUnifiedDiffText: inserting 1 line at top yields +1 -0 (not +5 -4)
  const lcsDiff = parseUnifiedDiff(buildUnifiedDiffText("f.ts", "a\nb\nc\nd", "NEW\na\nb\nc\nd"));
  assert.equal(lcsDiff.additions, 1);
  assert.equal(lcsDiff.deletions, 0);

  // 3. attachStdinInterceptor preserves multi-byte UTF-8 split across Buffer reads (no U+FFFD)
  const chunks = [Buffer.from([0xe2, 0x80]), Buffer.from([0x94])]; // U+2014 `—`
  let idx = 0;
  const fakeStdin = new Readable({ read() {} });
  (fakeStdin as unknown as { read: () => Buffer | null }).read = () => (idx < chunks.length ? chunks[idx++] : null);
  const detach = attachStdinInterceptor(fakeStdin, { onMouse: () => {} });
  const out = fakeStdin.read();
  detach();
  assert.equal(out?.toString("utf8"), "\u2014");

  // 4. formatMiniHeader in --mono sanitizes non-ASCII workspace paths to pure 7-bit ASCII
  const monoHdr = formatMiniHeader({ width: 60, detail: "/Users/Jos\u00e9/proj", mono: true });
  assert.equal(/[^\x20-\x7e]/.test(monoHdr.label + monoHdr.metadata), false);

  // 5. Case-insensitive `File:///` + parenthesized URI + home path boundary
  assert.equal(
    formatRelativeToolPath("See (File:///C:/repo/src/a.ts)", "C:\\repo"),
    "See (src/a.ts)",
  );

  // 6. Uppercase `.MD` custom snippet strips extension cleanly & hexToRgb safe on invalid input
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agyui-snip-"));
  try {
    const cmdDir = path.join(tmpDir, ".agyui", "commands");
    fs.mkdirSync(cmdDir, { recursive: true });
    fs.writeFileSync(path.join(cmdDir, "REVIEW.MD"), "# Code review\nReview $ARGUMENTS", "utf8");
    const snips = loadCustomSnippets({ cwd: tmpDir, configDir: path.join(tmpDir, "cfg") });
    assert.equal(snips.length, 1);
    assert.equal(snips[0].name, "/review");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  assert.deepEqual(hexToRgb(undefined as unknown as string), { r: 0, g: 0, b: 0 });

  // 7. computePromptLines expands tabs & maps visual clicks accurately across tabs
  const tabPrompt = computePromptLines({ value: "\tab", cursorPos: 3, innerWidth: 10, cursorGlyph: "_" });
  assert.equal(tabPrompt.rows[0].includes("\t"), false);
  assert.equal(tabPrompt.rows[0].startsWith("  ab_"), true);
  assert.equal(
    resolveCursorPosAtVisualPos({
      value: "\tab",
      cursorPos: 3,
      innerWidth: 10,
      cursorGlyph: "_",
      rowIndex: 0,
      colIndex: 2, // col 2 is 'a' -> orig index 1
    }),
    1,
  );

  // 8. ACP child exiting immediately while writing does NOT throw uncaught EPIPE on child.stdin
  const dyingClient = new AgyAcpClient({
    command: process.execPath,
    args: ["-e", "process.exit(0)"],
    rpcTimeoutMs: 1500,
  });
  await assert.rejects(() => dyingClient.initialize(), /ACP/);
  dyingClient.close();
});

test("bugfix (round 3): inline $$...$$ paragraph swallow, $$a$$ + $$b$$, paragraph lookahead, escaped \\\\$$ & renderUnicodeMath tab normalization", () => {
  // 1. Inline $$...$$ at start of line must NOT swallow following text or subsequent paragraphs
  const inlineStart = parseMarkdown("$$E = mc^2$$ is Einstein's formula.\n\nNext paragraph.");
  assert.equal(inlineStart.length, 2);
  assert.deepEqual(inlineStart[0], { type: "paragraph", text: "$$E = mc^2$$ is Einstein's formula." });
  assert.deepEqual(inlineStart[1], { type: "paragraph", text: "Next paragraph." });
  const inlineStartSegs = parseInlineMarkdown(inlineStart[0].text);
  assert.deepEqual(inlineStartSegs, [
    { kind: "math", text: "E = mc^2" },
    { kind: "text", text: " is Einstein's formula." },
  ]);

  // 2. Multiple inline $$...$$ on one line must NOT collapse into one broken math block
  const multiInline = parseMarkdown("$$a$$ + $$b$$");
  assert.equal(multiInline.length, 1);
  assert.deepEqual(multiInline[0], { type: "paragraph", text: "$$a$$ + $$b$$" });
  assert.deepEqual(parseInlineMarkdown(multiInline[0].text), [
    { kind: "math", text: "a" },
    { kind: "text", text: " + " },
    { kind: "math", text: "b" },
  ]);

  // 3. Paragraph lookahead must NOT falsely break when next line starts with inline $$...$$
  const continuedPara = parseMarkdown("Intro line\n$$E = mc^2$$ is Einstein's formula.\n\nNext.");
  assert.equal(continuedPara.length, 2);
  assert.deepEqual(continuedPara[0], {
    type: "paragraph",
    text: "Intro line\n$$E = mc^2$$ is Einstein's formula.",
  });
  assert.deepEqual(continuedPara[1], { type: "paragraph", text: "Next." });

  // 4. Standalone single-line display $$...$$ DOES break paragraph cleanly
  const standaloneDisplay = parseMarkdown("Intro line\n$$E = mc^2$$\nAfter.");
  assert.equal(standaloneDisplay.length, 3);
  assert.deepEqual(standaloneDisplay[0], { type: "paragraph", text: "Intro line" });
  assert.deepEqual(standaloneDisplay[1], { type: "math", lines: ["E = mc^2"] });
  assert.deepEqual(standaloneDisplay[2], { type: "paragraph", text: "After." });

  // 5. Unclosed `$$ ...` prose without a closing fence later must NOT swallow the rest of the doc
  const unclosedProse = parseMarkdown("$$ is the shell PID.\n\nNext paragraph.");
  assert.equal(unclosedProse.length, 2);
  assert.deepEqual(unclosedProse[0], { type: "paragraph", text: "$$ is the shell PID." });
  assert.deepEqual(unclosedProse[1], { type: "paragraph", text: "Next paragraph." });

  // 6. Multi-line display math with content on opening line & LaTeX `\\` right before closing `$$`
  const openWithBody = parseMarkdown("$$ \\int_0^1\nx dx $$\n\nAfter");
  assert.equal(openWithBody.length, 2);
  assert.deepEqual(openWithBody[0], { type: "math", lines: ["\\int_0^1", "x dx"] });
  assert.deepEqual(openWithBody[1], { type: "paragraph", text: "After" });

  const latexNewlineClose = parseMarkdown("$$\na + b \\\\$$\n\nAfter");
  assert.equal(latexNewlineClose.length, 2);
  assert.deepEqual(latexNewlineClose[0], { type: "math", lines: ["a + b \\\\"] });
  assert.deepEqual(latexNewlineClose[1], { type: "paragraph", text: "After" });

  // 7. renderUnicodeMath normalizes tabs in both Unicode & mono modes (including inside \text{})
  assert.equal(renderUnicodeMath("a\t+\tb", false), "a + b");
  assert.equal(renderUnicodeMath("a\t+\tb", true), "a + b");
  assert.equal(renderUnicodeMath("\\text{x\ty} + z", false), "x y + z");
  assert.equal(renderUnicodeMath("\\text{x\ty} + z", true), "x y + z");
});

test("FR-09 control-plane parsers (agents, plugins, server status), doctor extensions, version dedup & ultra-narrow sidebar hitTest", () => {
  // 1. Version single source of truth matches package.json
  const pkg = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8")) as { version: string };
  assert.equal(APP_VERSION, pkg.version);

  // 2. parseAgyAgentsOutput: JSON, bullet, TSV, tabular, empty, corrupt
  assert.deepEqual(parseAgyAgentsOutput(""), []);
  assert.deepEqual(parseAgyAgentsOutput("No agents available\n"), []);
  assert.deepEqual(parseAgyAgentsOutput("{bad json"), []);
  assert.deepEqual(
    parseAgyAgentsOutput(
      JSON.stringify([
        { name: "coder", description: "Writes code", source: "workspace" },
        { name: "reviewer", description: "Reviews PRs" },
      ]),
    ),
    [
      { name: "coder", description: "Writes code", source: "workspace" },
      { name: "reviewer", description: "Reviews PRs", source: undefined },
    ],
  );
  assert.deepEqual(
    parseAgyAgentsOutput(
      "Available agents:\n- coder (local): Full-stack engineer\n- code-reviewer - Reviews PRs\n",
    ),
    [
      { name: "coder", description: "Full-stack engineer", source: "local" },
      { name: "code-reviewer", description: "Reviews PRs", source: undefined },
    ],
  );
  assert.deepEqual(
    parseAgyAgentsOutput("NAME   SOURCE   DESCRIPTION\nplanner   user   Plans changes\n"),
    [{ name: "planner", description: "Plans changes", source: "user" }],
  );

  // 3. parseAgyPluginsOutput: real agy.exe v1.6.4 JSON & bullet text output
  assert.deepEqual(parseAgyPluginsOutput(""), []);
  assert.deepEqual(parseAgyPluginsOutput("[broken"), []);
  const jsonPlugins = parseAgyPluginsOutput(
    JSON.stringify([
      {
        name: "agy-fast",
        enabled: true,
        version: "0.4.1",
        rules: ["AGENTS.md"],
        mcpServers: ["fast"],
        hooks: ["snap"],
      },
      { name: "no-mistakes", enabled: false, version: "1.64.0", skills: ["no-mistakes"] },
    ]),
  );
  assert.deepEqual(jsonPlugins, [
    {
      name: "agy-fast",
      enabled: true,
      version: "0.4.1",
      source: undefined,
      components: "1 rule, 1 MCP server, 1 hook",
    },
    {
      name: "no-mistakes",
      enabled: false,
      version: "1.64.0",
      source: undefined,
      components: "1 skill",
    },
  ]);

  const textPlugins = parseAgyPluginsOutput(
    [
      "Installed plugins:",
      "- agy-fast (enabled, 0.4.1)",
      "    Components: 1 rule, 1 MCP server, 1 hook",
      "- firebase (enabled)",
      "- superpowers (disabled, 7.0.2)",
      "    Source:     antigravity-plugins-partners",
    ].join("\n"),
  );
  assert.equal(textPlugins.length, 3);
  assert.deepEqual(textPlugins[0], {
    name: "agy-fast",
    enabled: true,
    version: "0.4.1",
    components: "1 rule, 1 MCP server, 1 hook",
  });
  assert.deepEqual(textPlugins[1], { name: "firebase", enabled: true, version: undefined });
  assert.deepEqual(textPlugins[2], {
    name: "superpowers",
    enabled: false,
    version: "7.0.2",
    source: "antigravity-plugins-partners",
  });

  // 4. parseAgyServerStatusOutput: inactive, running multi-line, JSON, empty
  assert.deepEqual(parseAgyServerStatusOutput(""), { status: "unknown", rawStatus: "unknown" });
  const inactiveSrv = parseAgyServerStatusOutput("Status: inactive\n");
  assert.equal(inactiveSrv.status, "inactive");
  assert.equal(inactiveSrv.rawStatus, "inactive");

  const activeSrv = parseAgyServerStatusOutput("Status: running\nPID: 4321\nActive turns: 2\nSkew: none\n");
  assert.equal(activeSrv.status, "running");
  assert.equal(activeSrv.pid, 4321);
  assert.equal(activeSrv.activeTurns, 2);
  assert.equal(activeSrv.skew, "none");

  const jsonSrv = parseAgyServerStatusOutput(JSON.stringify({ status: "running", pid: 999, active_turns: 1 }));
  assert.equal(jsonSrv.status, "running");
  assert.equal(jsonSrv.pid, 999);
  assert.equal(jsonSrv.activeTurns, 1);

  // 5. formatDoctorReport includes server/plugins/agents lines when provided
  const doc = formatDoctorReport({
    appVersion: APP_VERSION,
    agyAvailable: true,
    agyVersion: "1.6.4",
    transportLabel: "acp v1.6.4",
    acpLatencyMs: 55,
    mcpEnabledCount: 2,
    mcpTotalCount: 3,
    pluginsEnabledCount: 1,
    pluginsTotalCount: 2,
    agentsCount: 2,
    activeAgent: "coder",
    serverStatus: activeSrv,
    terminalCols: 120,
    terminalRows: 30,
    mouseEnabled: true,
    mono: false,
    snippetCount: 0,
  });
  assert.equal(doc.includes(`agyui Doctor (v${APP_VERSION})`), true);
  assert.equal(doc.includes("server:    running | pid 4321 | 2 active turns | skew: none"), true);
  assert.equal(doc.includes("plugins:   1/2 enabled"), true);
  assert.equal(doc.includes("agents:    2 available | active: coder"), true);

  // 6. AgyAcpClient preserves FR-09 sessionOptions into spawn args
  const acpClient = new AgyAcpClient({
    sessionOptions: {
      agent: "coder",
      addDirs: ["/dir/one", "/dir/two"],
      sandbox: true,
      dangerouslySkipPermissions: true,
    },
  });
  assert.deepEqual(acpClient.getSpawnArgs(), [
    "acp",
    "--stdio",
    "--add-dir",
    "/dir/one",
    "--add-dir",
    "/dir/two",
    "--agent",
    "coder",
    "--sandbox",
    "--dangerously-skip-permissions",
  ]);

  // 7. hitTestSidebar at minimum width=5 clamps innerW=3 & sparkWidth=3 safely
  const ultraNarrowSpec = {
    width: 5,
    height: 20,
    paneMode: "sidebar" as const,
    agyMode: "Build",
    effortLabel: "",
    diffMode: "unified",
    hasContext: false,
    usageGroups: [],
    usageHistory: [0.2, 0.8],
    mcpServers: [],
    modifiedFiles: [],
    conversations: [],
  };
  // Sparkline is at y=11 (with hasContext=false and empty usageGroups)
  const sparkInside = hitTestSidebar(1 + 2, 11, ultraNarrowSpec);
  assert.equal(sparkInside?.kind, "sparkline");
  // Column past innerW=3 (x = padX(1) + 3 = 4) must NOT hit sparkline
  assert.equal(hitTestSidebar(4, 11, ultraNarrowSpec), null);
});

test("NFR-04 CLI entrypoint & launcher: bin/agyui.mjs & src/cli.tsx --version, --help, and SIGTERM runtime /mini alt-screen teardown", async () => {
  const runProc = (
    cmd: string,
    args: string[],
    env?: NodeJS.ProcessEnv,
  ): Promise<{ code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string }> =>
    new Promise((resolve, reject) => {
      const child = spawn(cmd, args, {
        stdio: ["ignore", "pipe", "pipe"],
        env: env ? { ...process.env, ...env } : process.env,
        windowsHide: true,
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d: Buffer) => {
        stdout += d.toString("utf8");
      });
      child.stderr.on("data", (d: Buffer) => {
        stderr += d.toString("utf8");
      });
      child.on("error", reject);
      child.on("exit", (code, signal) => resolve({ code, signal, stdout, stderr }));
    });

  // 1. bin/agyui.mjs --version matches package.json / APP_VERSION
  const verRes = await runProc(process.execPath, [path.resolve("bin", "agyui.mjs"), "--version"]);
  assert.equal(verRes.code, 0, `Expected exit 0, stderr: ${verRes.stderr}`);
  assert.equal(verRes.stdout.trim(), `agyui v${APP_VERSION}`);

  // 2. bin/agyui.mjs --help lists all FR-09 session flags
  const helpRes = await runProc(process.execPath, [path.resolve("bin", "agyui.mjs"), "--help"]);
  assert.equal(helpRes.code, 0, `Expected exit 0, stderr: ${helpRes.stderr}`);
  for (const flag of ["--agent=", "--add-dir=", "--conversation=", "--project=", "--server", "--no-server"]) {
    assert.equal(helpRes.stdout.includes(flag), true, `Missing ${flag} in --help output`);
  }

  // 3. Real src/cli.tsx process started with `--mini`: toggle `/mini` -> enters alt-screen at runtime ->
  //    SIGTERM flushes App cleanup & writes `\x1b[?1049l`, DISABLE_SGR_MOUSE, and `\x1b[?25h` before exiting 0
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agyui-cli-sig-"));
  const logFile = path.join(tmpDir, "stdout.log");
  const hookFile = path.join(tmpDir, "tty-hook.mjs");
  const cfgDir = path.join(tmpDir, "cfg");

  fs.writeFileSync(
    hookFile,
    `
import fs from "node:fs";
const logPath = process.env.AGYUI_TEST_STDOUT_LOG;
Object.defineProperty(process.stdout, "isTTY", { value: true, configurable: true });
Object.defineProperty(process.stdout, "columns", { value: 80, configurable: true });
Object.defineProperty(process.stdout, "rows", { value: 24, configurable: true });
Object.defineProperty(process.stdin, "isTTY", { value: true, configurable: true });
process.stdin.setRawMode = (mode) => {
  if (mode) process.send?.("raw-ready");
  return process.stdin;
};
const origWrite = process.stdout.write.bind(process.stdout);
process.stdout.write = (chunk, encoding, cb) => {
  const str = typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
  fs.appendFileSync(logPath, str, "utf8");
  return origWrite(chunk, encoding, cb);
};
process.on("message", (msg) => {
  if (msg === "emit-sigterm") {
    process.emit("SIGTERM", "SIGTERM");
  }
});
`,
    "utf8",
  );

  try {
    const tsxUrl = import.meta.resolve("tsx");
    const hookUrl = pathToFileURL(hookFile).href;
    const cliPath = path.resolve("src", "cli.tsx");
    const cleanEnv: NodeJS.ProcessEnv = { ...process.env };
    delete cleanEnv.CI;
    delete cleanEnv.CONTINUOUS_INTEGRATION;
    delete cleanEnv.GITHUB_ACTIONS;

    const sigRes = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ["--import", tsxUrl, "--import", hookUrl, cliPath, "--mini", "--no-acp", "--no-animations"],
        {
          stdio: ["pipe", "pipe", "pipe", "ipc"],
          env: {
            ...cleanEnv,
            AGYUI_CONFIG_DIR: cfgDir,
            AGYUI_NO_UPDATE_CHECK: "1",
            AGYUI_TEST_STDOUT_LOG: logFile,
          },
          windowsHide: true,
        },
      );
      child.stdout?.resume();
      let childStderr = "";
      child.stderr?.on("data", (d: Buffer) => {
        childStderr += d.toString("utf8");
      });
      let rawReady = false;
      child.on("message", (msg) => {
        if (msg === "raw-ready") rawReady = true;
      });
      let stage = 0;
      const poll = setInterval(() => {
        let content = "";
        try {
          content = fs.readFileSync(logFile, "utf8");
        } catch {
          return;
        }
        if (stage === 0 && rawReady && content.includes("agy mini")) {
          stage = 1;
          // Send `/mini` + Enter over real stdin pipe to toggle into alt-screen at runtime
          setTimeout(() => {
            if (child.exitCode === null && child.stdin?.writable) {
              child.stdin.write("/mini");
              setTimeout(() => {
                if (child.exitCode === null && child.stdin?.writable) {
                  child.stdin.write("\r");
                }
              }, 80);
            }
          }, 50);
        } else if (stage === 1 && content.includes("\x1b[?1049h")) {
          stage = 2;
          clearInterval(poll);
          setTimeout(() => {
            if (child.exitCode !== null) return;
            if (process.platform === "win32") {
              child.send("emit-sigterm");
            } else {
              child.kill("SIGTERM");
            }
          }, 60);
        }
      }, 25);
      const killer = setTimeout(() => {
        clearInterval(poll);
        child.kill("SIGKILL");
        const tail = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8").slice(-400) : "(no log)";
        reject(
          new Error(
            `Timed out waiting for cli.tsx SIGTERM clean exit (stage=${stage}, rawReady=${rawReady}, stderr=${JSON.stringify(childStderr)}, tail=${JSON.stringify(tail)})`,
          ),
        );
      }, 10_000);
      child.on("error", (err) => {
        clearInterval(poll);
        clearTimeout(killer);
        reject(err);
      });
      child.on("exit", (code, signal) => {
        clearInterval(poll);
        clearTimeout(killer);
        resolve({ code, signal });
      });
    });

    assert.equal(sigRes.code, 0, `Expected clean exit code 0 on SIGTERM, got code=${sigRes.code} signal=${sigRes.signal}`);
    const captured = fs.readFileSync(logFile, "utf8");
    const enterIdx = captured.indexOf("\x1b[?1049h");
    const exitIdx = captured.lastIndexOf("\x1b[?1049l");
    assert.ok(enterIdx >= 0, "Expected runtime /mini toggle to enter alt-screen (\\x1b[?1049h)");
    assert.ok(exitIdx > enterIdx, "Expected SIGTERM teardown to exit alt-screen (\\x1b[?1049l) after entering it");
    assert.equal(
      captured.includes("\x1b[?1006l\x1b[?1003l\x1b[?1000l"),
      true,
      "Expected SIGTERM teardown to emit DISABLE_SGR_MOUSE",
    );
    assert.equal(
      captured.includes("\x1b[?25h"),
      true,
      "Expected SIGTERM teardown to restore terminal cursor (\\x1b[?25h)",
    );

    // 4. On POSIX, also verify real OS SIGTERM forwarded through `bin/agyui.mjs` exits cleanly with code 0
    if (process.platform !== "win32") {
      const posixRes = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
        const child = spawn(
          process.execPath,
          [path.resolve("bin", "agyui.mjs"), "--mini", "--no-acp", "--no-animations"],
          {
            stdio: ["pipe", "pipe", "pipe"],
            env: { ...process.env, AGYUI_CONFIG_DIR: cfgDir, AGYUI_NO_UPDATE_CHECK: "1" },
          },
        );
        let sent = false;
        const killer = setTimeout(() => {
          child.kill("SIGKILL");
          reject(new Error("Timed out waiting for bin/agyui.mjs SIGTERM exit"));
        }, 10_000);
        child.stdout.on("data", (d: Buffer) => {
          if (!sent && d.toString("utf8").includes("agy mini")) {
            sent = true;
            child.kill("SIGTERM");
          }
        });
        child.on("error", (err) => {
          clearTimeout(killer);
          reject(err);
        });
        child.on("exit", (code, signal) => {
          clearTimeout(killer);
          resolve({ code, signal });
        });
      });
      assert.equal(posixRes.code, 0);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("bugfix (review round): markdown unclosed $$ isolation, closing trailing prose, \\left\\{\\}, inline escapes, display-width tables/diffs & ANSI control-plane parsers", () => {
  // 1. Unclosed `$$ x = 1` followed by blank line + prose + later `$$ y = 2 $$` must NOT swallow the doc
  const unclosedThenDisplay = parseMarkdown("$$ x = 1\n\nSome regular prose paragraph.\n\n$$ y = 2 $$");
  assert.deepEqual(unclosedThenDisplay, [
    { type: "paragraph", text: "$$ x = 1" },
    { type: "paragraph", text: "Some regular prose paragraph." },
    { type: "math", lines: ["y = 2"] },
  ]);

  // 2. Unclosed `$$ x = 1` followed by fenced code block containing `foo$$` must NOT swallow the code fence
  const unclosedThenFence = parseMarkdown("$$ x = 1\n\n```sh\necho foo$$\n```");
  assert.deepEqual(unclosedThenFence, [
    { type: "paragraph", text: "$$ x = 1" },
    { type: "code", lang: "sh", lines: ["echo foo$$"] },
  ]);

  // 3. Multi-line display math closing line with trailing prose must NOT silently drop the trailing prose
  const closingWithProse = parseMarkdown("$$\nE = mc^2\n$$ is Einstein's formula.");
  assert.deepEqual(closingWithProse, [
    { type: "math", lines: ["E = mc^2"] },
    { type: "paragraph", text: "is Einstein's formula." },
  ]);

  // 4. renderUnicodeMath preserves escaped braces in `\left\{ x \right\}` and `\{a, b\}` across Unicode & mono
  assert.equal(renderUnicodeMath("\\left\\{ x \\right\\}", false), "{ x }");
  assert.equal(renderUnicodeMath("\\left\\{ x \\right\\}", true), "{ x }");
  assert.equal(renderUnicodeMath("\\{a, b\\}", true), "{a, b}");

  // 5. parseInlineMarkdown: escaped `\$$`, even backslashes `\\$`, and no cross-line `$$` bridging
  assert.deepEqual(parseInlineMarkdown("\\$$a=1$"), [{ kind: "text", text: "\\$$a=1$" }]);
  assert.deepEqual(parseInlineMarkdown("\\\\$x = 1$"), [
    { kind: "text", text: "\\\\" },
    { kind: "math", text: "x = 1" },
  ]);
  assert.deepEqual(parseInlineMarkdown("Cost is $$5\nAnd another $$10"), [
    { kind: "text", text: "Cost is $$5\nAnd another $$10" },
  ]);
  assert.deepEqual(parseInlineMarkdown("$$a$$ + $b = 1$"), [
    { kind: "math", text: "a" },
    { kind: "text", text: " + " },
    { kind: "math", text: "b = 1" },
  ]);

  // 6. Grapheme displayWidth parity for ZWJ, skin tone, flag, VS16, keycap, CJK, astral 1-cell, combining
  assert.equal(displayWidth("\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}"), 2);
  assert.equal(displayWidth("\u{1F44B}\u{1F3FD}"), 2);
  assert.equal(displayWidth("\u{1F1FA}\u{1F1F8}"), 2);
  assert.equal(displayWidth("\u2699\uFE0F"), 2);
  assert.equal(displayWidth("\u2600\uFE0F"), 2);
  assert.equal(displayWidth("1\uFE0F\u20E3"), 2);
  assert.equal(displayWidth("\u{1D465}"), 1);
  assert.equal(displayWidth("\u4E2D\u6587"), 4);
  assert.equal(displayWidth("e\u0301"), 1);

  // 7. formatGridTable keeps exact aligned display width <= maxWidth on wide emoji & CJK cells
  for (const maxW of [20, 16]) {
    const tbl = formatGridTable(["Icon", "Name"], [["\u{1F525}", "\u4E2D\u6587\u6D4B\u8BD5"]], maxW, false);
    const widths = tbl.map((l) => displayWidth(l));
    assert.equal(
      widths.every((w) => w === widths[0] && w <= maxW),
      true,
      `Expected uniform aligned table widths <= ${maxW}, got ${JSON.stringify(widths)}:\n${tbl.join("\n")}`,
    );
  }

  // 8. clipCell preserves ZWJ grapheme cluster boundary & exact display width
  const clippedZwj = clipCell("\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}abcdef", 4);
  assert.equal(displayWidth(clippedZwj), 4);
  assert.equal(clippedZwj.startsWith("\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}"), true);

  // 9. Control-plane parsers reject Usage/Error noise, strip ANSI escapes, and parse trailing descriptions & inline turns
  assert.deepEqual(parseAgyAgentsOutput("Usage:\n  agy agents\nError:\n  unauthorized"), []);
  assert.deepEqual(parseAgyAgentsOutput("\x1b[32m- coder (workspace): Full-stack\x1b[0m"), [
    { name: "coder", description: "Full-stack", source: "workspace" },
  ]);
  assert.deepEqual(parseAgyPluginsOutput("\x1b[36m- agy-fast (enabled, 0.4.1) — Fast tools\x1b[0m"), [
    { name: "agy-fast", enabled: true, version: "0.4.1" },
  ]);
  const inlineSrv = parseAgyServerStatusOutput("\x1b[32mStatus: running\x1b[0m (PID 4321, 2 active turns)");
  assert.equal(inlineSrv.status, "running");
  assert.equal(inlineSrv.pid, 4321);
  assert.equal(inlineSrv.activeTurns, 2);
  assert.equal(inlineSrv.rawStatus.includes("\x1b"), false);
});

test("FR-04: hitTestSidebar fullscreen right pane controls (^] and esc)", () => {
  const base = {
    height: 24,
    paneMode: "sidebar" as const,
    agyMode: "Build",
    effortLabel: "high",
    diffMode: "unified",
    hasContext: false,
    usageGroups: [],
    usageHistory: [],
    mcpServers: [],
    modifiedFiles: [],
    conversations: [],
    isFullscreen: true,
  };

  // Wide fullscreen (width=80 -> padX=2, innerW=76): `^]` at contentX 70..71, gap at 72, `esc` at 73..75
  assert.deepEqual(hitTestSidebar(2 + 70, 1, { ...base, width: 80 }), { kind: "tab_cycle" });
  assert.deepEqual(hitTestSidebar(2 + 71, 1, { ...base, width: 80 }), { kind: "tab_cycle" });
  assert.equal(hitTestSidebar(2 + 72, 1, { ...base, width: 80 }), null);
  assert.deepEqual(hitTestSidebar(2 + 73, 1, { ...base, width: 80 }), { kind: "close" });
  assert.deepEqual(hitTestSidebar(2 + 75, 1, { ...base, width: 80 }), { kind: "close" });

  // Narrow fullscreen (width=22 -> padX=2, innerW=18): `esc` only at contentX 15..17
  assert.deepEqual(hitTestSidebar(2 + 15, 1, { ...base, width: 22 }), { kind: "close" });
  assert.deepEqual(hitTestSidebar(2 + 17, 1, { ...base, width: 22 }), { kind: "close" });
  assert.equal(hitTestSidebar(2 + 14, 1, { ...base, width: 22 }), null);

  // Inline sidebar (isFullscreen=false, width=42 -> padX=2, innerW=38): `^]` stays at contentX 36..37
  assert.deepEqual(hitTestSidebar(2 + 36, 1, { ...base, width: 42, isFullscreen: false }), {
    kind: "tab_cycle",
  });
  assert.deepEqual(hitTestSidebar(2 + 37, 1, { ...base, width: 42, isFullscreen: false }), {
    kind: "tab_cycle",
  });
});

test("FR-10: computeSessionTabBarLayout & hitTestSessionTabBar (tabs, + New session, scroll arrows, narrow & mono)", () => {
  const sampleTabs = [
    { id: "__current__", title: "New session", active: true },
    { id: "c1", title: "UTS Binus OOP 5 tahun", active: false },
    { id: "c2", title: "Reading YouTube website", active: false },
    { id: "c3", title: "Test message", active: false },
    { id: "c4", title: "Extra session five", active: false },
  ];

  // 1. Wide layout fits sample tabs + inline "+ New session" with exact span hit-testing
  const wide = computeSessionTabBarLayout({ cols: 120, padX: 2, tabs: sampleTabs, scrollOffset: 0 });
  const newSpan = wide.spans.find((s) => s.kind === "new_session");
  const c1Span = wide.spans.find((s) => s.kind === "session" && s.id === "c1");
  assert.ok(newSpan && c1Span, "Expected session tab and + New session span in wide layout");
  assert.equal(newSpan.label.trim(), "+ New session");
  assert.deepEqual(hitTestSessionTabBar(c1Span.startCol, wide), {
    kind: "session",
    id: "c1",
    title: "UTS Binus OOP 5 tahun",
    index: 1,
  });
  assert.deepEqual(hitTestSessionTabBar(c1Span.endCol - 1, wide), {
    kind: "session",
    id: "c1",
    title: "UTS Binus OOP 5 tahun",
    index: 1,
  });
  assert.deepEqual(hitTestSessionTabBar(newSpan.startCol + 1, wide), { kind: "new_session" });
  assert.equal(hitTestSessionTabBar(0, wide), null); // left padding

  // 2. Scrolled layout exposes both `<` (scroll_left) and `>` (scroll_right) targets within bounds
  const scrolled = computeSessionTabBarLayout({
    cols: 60,
    padX: 2,
    tabs: sampleTabs,
    scrollOffset: 1,
  });
  assert.equal(scrolled.canScrollLeft, true);
  assert.equal(scrolled.canScrollRight, true);
  const leftArr = scrolled.spans.find((s) => s.kind === "scroll_left");
  const rightArr = scrolled.spans.find((s) => s.kind === "scroll_right");
  assert.ok(leftArr && rightArr);
  assert.deepEqual(hitTestSessionTabBar(leftArr.startCol + 1, scrolled), { kind: "scroll_left" });
  assert.deepEqual(hitTestSessionTabBar(rightArr.startCol + 1, scrolled), { kind: "scroll_right" });
  assert.equal(scrolled.spans.every((s) => s.endCol <= 60), true);

  // 3. Narrow widths & emoji/CJK titles never overflow `cols`, and --mono emits pure 7-bit ASCII
  const emojiTabs = [
    { id: "__current__", title: "New \u2014 \u{1F680}", active: true },
    { id: "c1", title: "\u4E2D\u6587\u6D4B\u8BD5 session", active: false },
    { id: "c2", title: "Third tab \u2026", active: false },
  ];
  for (const cols of [20, 28, 44, 80, 120]) {
    const layColor = computeSessionTabBarLayout({ cols, padX: cols < 44 ? 1 : 2, tabs: emojiTabs, scrollOffset: 0 });
    const layMono = computeSessionTabBarLayout({ cols, padX: cols < 44 ? 1 : 2, tabs: emojiTabs, scrollOffset: 0, mono: true });
    for (const s of layColor.spans) {
      assert.equal(s.endCol <= cols, true, `Color SessionTabBar overflow at cols=${cols}: endCol=${s.endCol}`);
    }
    for (const s of layMono.spans) {
      assert.equal(s.endCol <= cols, true, `Mono SessionTabBar overflow at cols=${cols}: endCol=${s.endCol}`);
      assert.equal(/[^\x20-\x7e]/.test(s.label), false, `Mono SessionTabBar non-ASCII: "${s.label}"`);
    }
  }
});
