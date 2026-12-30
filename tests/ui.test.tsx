import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough, Writable } from "node:stream";
import test from "node:test";
import chalk from "chalk";
import React from "react";
import { Box, render } from "ink";
import { App } from "../src/App.tsx";
import { AgyLogo } from "../src/components/AgyLogo.tsx";
import { DiffViewer } from "../src/components/DiffViewer.tsx";
import { MarkdownView } from "../src/components/MarkdownView.tsx";
import { ToastNotification } from "../src/components/Overlays.tsx";
import { PermissionDock } from "../src/components/PermissionDock.tsx";
import { PromptBox } from "../src/components/PromptBox.tsx";
import { ModalPicker } from "../src/components/Selectors.tsx";
import { Sidebar } from "../src/components/Sidebar.tsx";
import type { AgySessionOptions } from "../src/core/agy-bridge.ts";
import { resolveNamedTheme } from "../src/core/themes.ts";
import { APP_VERSION } from "../src/core/version.ts";
import { displayWidth } from "../src/core/text-width.ts";

function renderToString(element: React.ReactElement, columns = 100, rows = 30): string {
  let output = "";
  const stream = new Writable({
    write(chunk, _enc, cb) {
      output += chunk.toString();
      cb();
    },
  }) as Writable & { columns: number; rows: number; isTTY: boolean };
  stream.columns = columns;
  stream.rows = rows;
  stream.isTTY = false;

  const inst = render(element, {
    stdout: stream as unknown as NodeJS.WriteStream,
    patchConsole: false,
  });
  inst.unmount();
  return output;
}

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "");

test("UI Ink render: PromptBox, MarkdownView, DiffViewer (split & unified), PermissionDock, Sidebar & ModalPicker", () => {
  const darkTheme = resolveNamedTheme("tokyonight", "dark", "root");
  const dialogTheme = resolveNamedTheme("tokyonight", "dark", "dialog");

  const promptOut = stripAnsi(
    renderToString(
      <PromptBox
        value="inspect @src/App.tsx"
        terminalWidth={80}
        accentColor={darkTheme.hue.blue["400"]}
        bgBase={darkTheme.background.base}
        surfaceColor={darkTheme.background.raised.base}
        textColor={darkTheme.text.base}
        mutedColor={darkTheme.text.muted}
        modeLabel="auto"
        modelLabel="Gemini Neon (High)"
        effortLabel="high"
        animations={false}
      />,
      80,
    ),
  );
  assert.equal(promptOut.includes("inspect @src/App.tsx"), true);
  assert.equal(promptOut.includes("auto"), true);

  const mdOut = stripAnsi(
    renderToString(
      <MarkdownView
        content={"# Heading\n\n> Quote\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n```ts\nconst x = 42;\n```"}
        maxWidth={60}
        theme={darkTheme}
      />,
      60,
    ),
  );
  assert.equal(mdOut.includes("Heading"), true);
  assert.equal(mdOut.includes("const x = 42;"), true);

  const sampleDiff = "--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,2 +1,2 @@\n-const a = 1;\n+const a = 2;\n";
  const splitOut = stripAnsi(
    renderToString(
      <DiffViewer path="src/a.ts" diffText={sampleDiff} width={100} mode="split" theme={darkTheme} />,
      100,
    ),
  );
  assert.equal(splitOut.includes("(split)"), true);
  assert.equal(splitOut.includes("+1 -1"), true);

  const monoDiffOut = renderToString(
    <DiffViewer path="src/a.ts" diffText={sampleDiff} width={60} mode="unified" theme={darkTheme} mono />,
    60,
  );
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(stripAnsi(monoDiffOut)), false);

  const permOut = stripAnsi(
    renderToString(
      <PermissionDock
        request={{
          requestId: 1,
          title: "Run command",
          summary: "npm test",
          options: [
            { optionId: "allow_once", name: "Allow once", kind: "allow_once" },
            { optionId: "reject_once", name: "Reject", kind: "reject_once" },
          ],
        }}
        selectedIndex={0}
        width={60}
        theme={darkTheme}
      />,
      60,
    ),
  );
  assert.equal(permOut.includes("Permission Required"), true);
  assert.equal(permOut.includes("Allow once"), true);

  const sidebarOut = stripAnsi(
    renderToString(
      <Sidebar
        width={42}
        height={24}
        paneMode="sidebar"
        sessionTitle="AGY Session"
        titleShimmerActive={false}
        agyMode="auto"
        modelLabel="Gemini Neon (High)"
        effortLabel="high"
        diffMode="split"
        transportLabel="acp v1.6.4"
        contextUsed={12000}
        contextSize={1048576}
        usageGroups={[
          {
            name: "Gemini Models",
            buckets: [{ id: "w", name: "Weekly", window: "weekly", remainingFraction: 0.45 }],
          },
        ]}
        usageHistory={[0.6, 0.5, 0.45]}
        mcpServers={[{ name: "openpencil", type: "stdio", status: "enabled", command: "openpencil-mcp" }]}
        modifiedFiles={[{ path: "src/App.tsx", additions: 10, deletions: 2 }]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput=""
        shellFocused={false}
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        animations={false}
      />,
      42,
    ),
  );
  assert.equal(sidebarOut.includes("Quota"), true);
  assert.equal(sidebarOut.includes("openpencil"), true);
  assert.equal(sidebarOut.includes("+10"), true);

  const modalOut = stripAnsi(
    renderToString(
      <Box width={80} height={24}>
        <ModalPicker
          title="Themes (36)"
          query="tokyo"
          options={[{ id: "tokyonight", label: "tokyonight", detail: "built-in" }]}
          selectedIndex={0}
          terminalWidth={80}
          terminalHeight={24}
          dialogTheme={dialogTheme}
          accentColor={darkTheme.hue.blue["400"]}
        />
      </Box>,
      80,
      24,
    ),
  );
  assert.equal(modalOut.includes("Themes (36)"), true);
  assert.equal(modalOut.includes("tokyonight"), true);
});

test("UI Ink render: full App shell (Fullscreen, Mini, and Mono pure-ASCII)", () => {
  const fullOut = stripAnsi(
    renderToString(
      <App
        disableAcp
        disableControlPlane
        initialThemeName="agy-opencode"
        initialThemeMode="dark"
        initialAnimations={false}
      />,
      100,
      30,
    ),
  );
  assert.equal(fullOut.includes("agy-opencode"), true);
  assert.equal(fullOut.includes("Build"), true);

  const miniOut = stripAnsi(
    renderToString(
      <App disableAcp disableControlPlane initialMini initialAnimations={false} />,
      80,
      24,
    ),
  );
  assert.equal(miniOut.includes("agy mini"), true);

  const monoOut = renderToString(
    <App disableAcp disableControlPlane initialMono initialAnimations={false} />,
    80,
    24,
  );
  assert.equal(stripAnsi(monoOut).includes("[A] AGY CLI (mono)"), true);
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(stripAnsi(monoOut)), false);
});

test("UI Ink regression: inline ModalPicker in --mini, narrow Sidebar tabs, mid-line cursor & live Ctrl+P", async () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");
  const dialogTheme = resolveNamedTheme("agy-opencode", "dark", "dialog");

  // 1. Mid-line cursor rendering in PromptBox
  const cursorOut = stripAnsi(
    renderToString(
      <PromptBox
        value="abcd"
        cursorPos={2}
        terminalWidth={80}
        accentColor={darkTheme.hue.blue["400"]}
        bgBase={darkTheme.background.base}
        surfaceColor={darkTheme.background.raised.base}
        textColor={darkTheme.text.base}
        mutedColor={darkTheme.text.muted}
        modeLabel="auto"
        modelLabel="Gemini Neon"
        effortLabel="high"
        animations={false}
        mono
      />,
      80,
    ),
  );
  assert.equal(cursorOut.includes("ab_cd"), true);

  // 2. Inline ModalPicker sanitizes non-ASCII title in mono mode
  const inlineModalOut = stripAnsi(
    renderToString(
      <ModalPicker
        inline
        title="Themes — Custom"
        query=""
        options={[{ id: "dracula", label: "dracula" }]}
        selectedIndex={0}
        terminalWidth={70}
        terminalHeight={24}
        dialogTheme={dialogTheme}
        accentColor={darkTheme.hue.blue["400"]}
        mono
      />,
      70,
      24,
    ),
  );
  assert.equal(inlineModalOut.includes("Themes -- Custom"), true);
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(inlineModalOut), false);

  // 3. Narrow Sidebar (18 col) uses compact tabs without horizontal overflow
  const narrowSidebarOut = stripAnsi(
    renderToString(
      <Sidebar
        width={18}
        height={20}
        paneMode="sidebar"
        sessionTitle="Session"
        titleShimmerActive={false}
        agyMode="auto"
        modelLabel="Gemini"
        effortLabel="high"
        diffMode="unified"
        transportLabel="acp"
        contextUsed={0}
        contextSize={0}
        usageGroups={[]}
        usageHistory={[0.5]}
        mcpServers={[]}
        modifiedFiles={[]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput=""
        shellFocused={false}
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        animations={false}
        mono
      />,
      18,
      20,
    ),
  );
  assert.equal(narrowSidebarOut.includes("inf"), true);

  // 4. Interactive keyboard test in --mini mode: Ctrl+P opens inline Command Palette, Esc closes
  let frames = "";
  const stdout = new Writable({
    write(chunk, _enc, cb) {
      frames += chunk.toString();
      cb();
    },
  }) as Writable & { columns: number; rows: number; isTTY: boolean };
  stdout.columns = 80;
  stdout.rows = 24;
  stdout.isTTY = true;

  const stdin = new PassThrough() as PassThrough & {
    isTTY: boolean;
    setRawMode: (mode: boolean) => void;
    ref: () => void;
    unref: () => void;
  };
  stdin.isTTY = true;
  stdin.setRawMode = () => {};
  stdin.ref = () => {};
  stdin.unref = () => {};

  const inst = render(
    <App disableAcp disableControlPlane initialMini initialAnimations={false} />,
    {
      stdout: stdout as unknown as NodeJS.WriteStream,
      stdin: stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );

  await new Promise((r) => setTimeout(r, 40));
  stdin.write("\x10"); // Ctrl+P
  await new Promise((r) => setTimeout(r, 60));
  const afterCtrlP = stripAnsi(frames);
  assert.equal(afterCtrlP.includes("Command Palette"), true, "Ctrl+P should render inline Command Palette in --mini mode");

  stdin.write("\x1b"); // Esc
  await new Promise((r) => setTimeout(r, 40));
  stdin.write("/th");
  await new Promise((r) => setTimeout(r, 40));
  stdin.write("\r"); // Enter completes & runs /theme
  await new Promise((r) => setTimeout(r, 60));
  const afterSlashEnter = stripAnsi(frames);
  assert.equal(afterSlashEnter.includes("Themes ("), true, "Typing /th + Enter should execute /theme autocomplete");

  inst.unmount();
});

function createInteractiveStreams(columns = 100, rows = 30) {
  let frames = "";
  let lastFrame = "";
  let lastNonEmptyFrame = "";
  const stdout = new Writable({
    write(chunk, _enc, cb) {
      const s = chunk.toString();
      frames += s;
      lastFrame = s;
      const plain = stripAnsi(s);
      if (plain.trim().length > 0) lastNonEmptyFrame = plain;
      cb();
    },
  }) as Writable & { columns: number; rows: number; isTTY: boolean };
  stdout.columns = columns;
  stdout.rows = rows;
  stdout.isTTY = true;

  const stdin = new PassThrough() as PassThrough & {
    isTTY: boolean;
    setRawMode: (mode: boolean) => void;
    ref: () => void;
    unref: () => void;
  };
  stdin.isTTY = true;
  stdin.setRawMode = () => {};
  stdin.ref = () => {};
  stdin.unref = () => {};

  return {
    stdout,
    stdin,
    getAll: () => stripAnsi(frames),
    getRaw: () => frames,
    getLatest: () => stripAnsi(lastFrame),
    getLastNonEmpty: () => lastNonEmptyFrame,
    clear: () => {
      frames = "";
      lastFrame = "";
      lastNonEmptyFrame = "";
    },
  };
}

async function waitFor(predicate: () => boolean, timeoutMs = 4000, stepMs = 25): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
}

async function typeAndEnter(stdin: PassThrough, text: string, delayMs = 30): Promise<void> {
  stdin.write(text);
  await new Promise((r) => setTimeout(r, delayMs));
  stdin.write("\r");
}

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test("UI regression: ToastNotification mono sanitization & runtime /mono toggle", async () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");

  const toastOut = stripAnsi(
    renderToString(
      <ToastNotification
        title="Notice — ACP"
        message={"\u2713 Theme: tokyonight \u00b7 agy v1.6.4"}
        terminalWidth={80}
        accentColor={darkTheme.hue.green["400"]}
        surfaceBg={darkTheme.background.raised.high}
        textBase={darkTheme.text.base}
        textMuted={darkTheme.text.muted}
        mono
      />,
      80,
    ),
  );
  assert.equal(toastOut.includes("Notice -- ACP"), true);
  assert.equal(toastOut.includes("OK Theme: tokyonight - agy v1.6.4"), true);
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(toastOut), false);

  // Runtime toggle via /mono sanitizes already-active initial toast
  const io = createInteractiveStreams(80, 24);
  const inst = render(
    <App disableAcp disableControlPlane initialAnimations={false} />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => io.getAll().includes("agy-opencode"));
    io.stdin.write("/mono");
    await new Promise((r) => setTimeout(r, 40));
    io.clear();
    io.stdin.write("\r");
    await waitFor(() => io.getAll().includes("[A] AGY CLI (mono)"));
    const afterMono = io.getAll();
    assert.equal(afterMono.includes("OK Theme:"), true, "Active toast should be sanitized on /mono toggle");
    assert.equal(/[^\t\r\n\x20-\x7e]/.test(afterMono), false, "Runtime /mono output must be pure 7-bit ASCII");
  } finally {
    inst.unmount();
  }
});

test("UI regression: PromptBox mono sanitization & isolated statusBadge color (wide & narrow)", () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");
  const prevChalkLevel = chalk.level;
  chalk.level = 3;

  try {
    // 1. Mono sanitization of value (preserving cursor across expansion), placeholder, labels, and badge
    const monoPromptOut = stripAnsi(
      renderToString(
        <PromptBox
          value={"a\u2014b"}
          cursorPos={1}
          placeholder={"Ask\u2026anything"}
          terminalWidth={80}
          accentColor={darkTheme.hue.blue["400"]}
          bgBase={darkTheme.background.base}
          surfaceColor={darkTheme.background.raised.base}
          textColor={darkTheme.text.base}
          mutedColor="#808080"
          modeLabel="auto"
          modelLabel={"Gemini \u00b7 Neon"}
          effortLabel="high"
          statusBadge={"sandbox \u2014 on"}
          statusBadgeColor="#f5a742"
          animations={false}
          mono
        />,
        80,
      ),
    );
    assert.equal(monoPromptOut.includes("a_--b"), true);
    assert.equal(monoPromptOut.includes("Gemini - Neon"), true);
    assert.equal(monoPromptOut.includes("[sandbox -- on]"), true);
    assert.equal(/[^\t\r\n\x20-\x7e]/.test(monoPromptOut), false);

    // 2. Wide width (showRightHint === true): ONLY [unsafe] gets badge color, meta stays mutedColor
    const wideRaw = renderToString(
      <PromptBox
        value=""
        terminalWidth={100}
        accentColor={darkTheme.hue.blue["400"]}
        bgBase={darkTheme.background.base}
        surfaceColor={darkTheme.background.raised.base}
        textColor={darkTheme.text.base}
        mutedColor="#808080"
        modeLabel="auto"
        modelLabel="Gemini Neon"
        effortLabel="high"
        statusBadge="unsafe"
        statusBadgeColor="#e06c75"
        animations={false}
      />,
      100,
    );
    const badgeAnsi = "\x1b[38;2;224;108;117m"; // #e06c75
    const mutedAnsi = "\x1b[38;2;128;128;128m"; // #808080
    assert.equal(wideRaw.includes(`${badgeAnsi} [unsafe]`), true, "Wide PromptBox should color [unsafe] with statusBadgeColor");
    assert.equal(wideRaw.includes(`${mutedAnsi} \u00b7 Gemini Neon \u00b7 high`), true, "Wide PromptBox should keep leftMeta in mutedColor");
    assert.equal(wideRaw.includes(`${badgeAnsi} \u00b7 Gemini Neon`), false, "Wide PromptBox must NOT color leftMeta with statusBadgeColor");

    // 3. Narrow width (showRightHint === false): [unsafe] STILL keeps badge color & stays visible
    const narrowRaw = renderToString(
      <PromptBox
        value=""
        terminalWidth={40}
        containerWidth={36}
        accentColor={darkTheme.hue.blue["400"]}
        bgBase={darkTheme.background.base}
        surfaceColor={darkTheme.background.raised.base}
        textColor={darkTheme.text.base}
        mutedColor="#808080"
        modeLabel="auto"
        modelLabel="Gemini Neon (High)"
        effortLabel="high"
        statusBadge="unsafe"
        statusBadgeColor="#e06c75"
        animations={false}
      />,
      40,
    );
    assert.equal(narrowRaw.includes(`${badgeAnsi} [unsafe]`), true, "Narrow PromptBox should still render [unsafe] with statusBadgeColor");
    assert.equal(narrowRaw.includes(`${badgeAnsi} \u00b7 Gemini`), false, "Narrow PromptBox must NOT color leftMeta with statusBadgeColor");
    assert.equal(stripAnsi(narrowRaw).includes("tab mode"), false, "Narrow PromptBox should hide rightHint");

    // 4. Ultra-narrow width where remaining space after mode + badge is 1..3 cols: no dangling separator dot or double space
    const ultraNarrowRaw = renderToString(
      <PromptBox
        value=""
        terminalWidth={32}
        containerWidth={28}
        accentColor={darkTheme.hue.green["400"]}
        bgBase={darkTheme.background.base}
        surfaceColor={darkTheme.background.raised.base}
        textColor={darkTheme.text.base}
        mutedColor="#808080"
        modeLabel="accept-edits"
        modelLabel="Gemini Neon"
        effortLabel="high"
        statusBadge="sandbox"
        statusBadgeColor="#f5a742"
        animations={false}
      />,
      32,
    );
    const ultraPlain = stripAnsi(ultraNarrowRaw);
    const sandboxAnsi = "\x1b[38;2;245;167;66m"; // #f5a742
    assert.equal(ultraNarrowRaw.includes(`${sandboxAnsi} [sandbox]`), true, "Ultra-narrow PromptBox should keep sandbox badge color");
    assert.equal(ultraPlain.includes("accept-edits [sandbox]"), true, "Ultra-narrow PromptBox should omit dangling separator fragments");
    assert.equal(ultraPlain.includes("accept-edits \u00b7"), false, "Ultra-narrow PromptBox must not render a dangling middle dot");
  } finally {
    chalk.level = prevChalkLevel;
  }
});

test("UI regression: ACP cancel, mid-stream failure, pre-stream fallback & tool_update icons", async () => {
  const mockAcpScript = `
    process.stdin.setEncoding("utf8");
    let buf = "";
    let pendingCancelMode = null;
    let pendingPromptId = null;
    const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
    process.stdin.on("data", (chunk) => {
      buf += chunk;
      const lines = buf.split(/\\r?\\n/);
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.method === "initialize") {
          send({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: 1, agentInfo: { name: "MockACP", version: "1.6.4" } } });
        } else if (msg.method === "session/new") {
          send({ jsonrpc: "2.0", id: msg.id, result: { sessionId: "s-test", models: { availableModels: [{ modelId: "m1", name: "MockModel" }] } } });
        } else if (msg.method === "session/set_mode" || msg.method === "session/set_model" || msg.method === "session/set_config_option") {
          send({ jsonrpc: "2.0", id: msg.id, result: {} });
        } else if (msg.method === "session/cancel") {
          if (pendingPromptId !== null) {
            const id = pendingPromptId;
            const mode = pendingCancelMode;
            pendingPromptId = null;
            pendingCancelMode = null;
            if (mode === "reject") {
              send({ jsonrpc: "2.0", id, error: { code: -32000, message: "Cancelled by user" } });
            } else {
              send({ jsonrpc: "2.0", id, result: { stopReason: "cancelled" } });
            }
          }
        } else if (msg.method === "session/prompt") {
          const text = msg.params?.prompt?.[0]?.text || "";
          if (text === "case-cancel-reject") {
            pendingPromptId = msg.id;
            pendingCancelMode = "reject";
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-test", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "WAIT_REJECT" } } } });
          } else if (text === "case-cancel-resolve") {
            pendingPromptId = msg.id;
            pendingCancelMode = "resolve";
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-test", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "WAIT_RESOLVE" } } } });
          } else if (text === "case-server-cancelled") {
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-test", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "SRV_CANCEL_ACK" } } } });
            send({ jsonrpc: "2.0", id: msg.id, result: { stopReason: "cancelled" } });
          } else if (text === "case-midstream-fail") {
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-test", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "PARTIAL_OK" } } } });
            setTimeout(() => {
              send({ jsonrpc: "2.0", id: msg.id, error: { code: -32001, message: "stream dropped" } });
            }, 25);
          } else if (text === "case-prestream-fail") {
            send({ jsonrpc: "2.0", id: msg.id, error: { code: -32002, message: "transport dead" } });
          } else if (text === "case-tools") {
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-test", update: { sessionUpdate: "tool_call", toolCallId: "tc-1", title: "read_file", locations: [{ path: "src/App.tsx" }], status: "in_progress" } } });
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-test", update: { sessionUpdate: "tool_call", toolCallId: "tc-2", title: "run_cmd", status: "in_progress" } } });
            setTimeout(() => {
              send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-test", update: { sessionUpdate: "tool_call_update", toolCallId: "tc-1", status: "completed" } } });
              send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-test", update: { sessionUpdate: "tool_call_update", toolCallId: "tc-2", status: "failed", title: "run_cmd (exit 1)" } } });
              send({ jsonrpc: "2.0", id: msg.id, result: { stopReason: "end_turn" } });
            }, 30);
          }
        }
      }
    });
  `;

  const notifications: string[] = [];
  let fallbackCalls = 0;
  const spyFallback = async (_prompt: string, _opts: any, onEvent: any) => {
    fallbackCalls++;
    onEvent({ type: "text_delta", text: "FALLBACK_RAN" });
    onEvent({ type: "turn_done" });
  };

  const io = createInteractiveStreams(100, 32);
  const inst = render(
    <App
      disableControlPlane
      initialAnimations={false}
      initialSound
      acpClientOptions={{
        command: process.execPath,
        args: ["-e", mockAcpScript],
        rpcTimeoutMs: 5000,
      }}
      fallbackStreamRunner={spyFallback}
      notificationWriter={(chunk) => notifications.push(chunk)}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );

  try {
    // Wait for ACP connection & session_ready
    await waitFor(() => io.getAll().includes("acp v1.6.4"));
    await new Promise((r) => setTimeout(r, 60));

    // Case 1: Esc cancels active ACP turn whose prompt() rejects -> NO fallback, NO "done" notification
    io.clear();
    notifications.length = 0;
    await typeAndEnter(io.stdin, "case-cancel-reject");
    await waitFor(() => io.getAll().includes("WAIT_REJECT"));
    io.clear();
    io.stdin.write("\x1b"); // Esc
    await waitFor(() => io.getAll().includes("Turn cancelled"));
    assert.equal(fallbackCalls, 0, "Cancelled ACP turn (reject) must not fall back to stream-json");
    assert.equal(notifications.length, 0, "Cancelled ACP turn (reject) must not fire notifications");

    // Case 2: Ctrl+C cancels active ACP turn whose prompt() resolves "cancelled" -> NO fallback, NO "done" notification
    io.clear();
    notifications.length = 0;
    await typeAndEnter(io.stdin, "case-cancel-resolve");
    await waitFor(() => io.getAll().includes("WAIT_RESOLVE"));
    io.clear();
    io.stdin.write("\x03"); // Ctrl+C
    await waitFor(() => io.getAll().includes("Turn cancelled"));
    assert.equal(fallbackCalls, 0, "Cancelled ACP turn (resolve cancelled) must not fall back to stream-json");
    assert.equal(notifications.length, 0, "Cancelled ACP turn (resolve cancelled) must not fire done notification");

    // Case 3: Server returns stopReason: "cancelled" directly -> NO "done" notification
    io.clear();
    notifications.length = 0;
    await typeAndEnter(io.stdin, "case-server-cancelled");
    await waitFor(() => io.getAll().includes("SRV_CANCEL_ACK") && io.getAll().includes("Turn cancelled"));
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(fallbackCalls, 0);
    assert.equal(notifications.length, 0, "Server stopReason=cancelled must not fire done notification");

    // Case 4: Mid-stream ACP failure after streaming partial text -> NO fallback, renders error, fires error notification
    io.clear();
    notifications.length = 0;
    await typeAndEnter(io.stdin, "case-midstream-fail");
    await waitFor(() => io.getAll().includes("ACP stream interrupted: stream dropped"));
    assert.equal(fallbackCalls, 0, "Mid-stream ACP failure must not re-run prompt via stream-json");
    assert.equal(notifications.some((n) => n.includes("AGY Error")), true);
    assert.equal(notifications.some((n) => n.includes("AGY Ready")), false);

    // Case 5: tool_update updates status icons & preserves original target when update omits title; mono uses ASCII icons
    io.clear();
    notifications.length = 0;
    await typeAndEnter(io.stdin, "case-tools");
    await waitFor(() => io.getAll().includes("\u2713 read_file src/App.tsx") && io.getAll().includes("\u2717 run_cmd (exit 1)"));
    assert.equal(notifications.some((n) => n.includes("AGY Ready")), true);

    io.stdin.write("/mono");
    await new Promise((r) => setTimeout(r, 40));
    io.clear();
    io.stdin.write("\r");
    await waitFor(() => io.getAll().includes("[ok] read_file src/App.tsx") && io.getAll().includes("[err] run_cmd (exit 1)"));
    assert.equal(/[^\t\r\n\x20-\x7e]/.test(io.getAll()), false, "Mono tool entries must be pure 7-bit ASCII");

    // Case 6: Pre-stream ACP failure (no output, not cancelled) DOES fall back to stream-json
    io.clear();
    await typeAndEnter(io.stdin, "case-prestream-fail");
    await waitFor(() => io.getAll().includes("FALLBACK_RAN"));
    assert.equal(fallbackCalls, 1, "Pre-stream ACP failure should still fall back to stream-json");
  } finally {
    inst.unmount();
  }
});

test("UI regression: spawned right-pane shell processes are terminated on unmount, /exit, and Ctrl+C", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-tui-shell-"));
  const sleepScript = path.join(tmpDir, "sleep.mjs");
  fs.writeFileSync(
    sleepScript,
    'import fs from "node:fs";\nfs.writeFileSync(process.argv[2], String(process.pid));\nsetTimeout(() => {}, 30000);\n',
  );
  const runCase = async (name: string, teardown: (io: ReturnType<typeof createInteractiveStreams>, inst: ReturnType<typeof render>) => Promise<void>) => {
    const pidFile = path.join(tmpDir, `${name}.pid`);
    const io = createInteractiveStreams(100, 30);
    const inst = render(
      <App disableAcp disableControlPlane initialAnimations={false} />,
      {
        stdout: io.stdout as unknown as NodeJS.WriteStream,
        stdin: io.stdin as unknown as NodeJS.ReadStream,
        patchConsole: false,
        exitOnCtrlC: false,
        interactive: true,
      },
    );
    try {
      await new Promise((r) => setTimeout(r, 40));
      await typeAndEnter(io.stdin, `/shell node "${sleepScript}" "${pidFile}"`);
      await waitFor(() => fs.existsSync(pidFile) && fs.readFileSync(pidFile, "utf8").trim().length > 0, 5000);
      const pid = Number(fs.readFileSync(pidFile, "utf8").trim());
      assert.equal(isPidAlive(pid), true, `Spawned shell child (${name}) should be alive before teardown`);
      await teardown(io, inst);
      await waitFor(() => !isPidAlive(pid), 3000);
      assert.equal(isPidAlive(pid), false, `Spawned shell child (${name}) must be terminated`);
    } finally {
      inst.unmount();
    }
  };

  try {
    await runCase("unmount", async (_io, inst) => {
      inst.unmount();
    });
    await runCase("exit-cmd", async (io) => {
      io.stdin.write("\x1b"); // Esc unfocuses shell input
      await new Promise((r) => setTimeout(r, 30));
      await typeAndEnter(io.stdin, "/exit");
    });
    await runCase("ctrl-c", async (io) => {
      io.stdin.write("\x03"); // Ctrl+C
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("UI regression: tool_update partial patches, reused toolCallId isolation, PermissionDock Ctrl+C, --mini tool_update & stream-json cancel", async () => {
  const mockAcpScript = `
    process.stdin.setEncoding("utf8");
    let buf = "";
    let pendingPromptId = null;
    let sawPermCancelled = false;
    const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
    process.stdin.on("data", (chunk) => {
      buf += chunk;
      const lines = buf.split(/\\r?\\n/);
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.method === "initialize") {
          send({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: 1, agentInfo: { name: "MockACP", version: "1.6.4" } } });
        } else if (msg.method === "session/new") {
          send({ jsonrpc: "2.0", id: msg.id, result: { sessionId: "s-edge", models: { availableModels: [{ modelId: "m1", name: "MockModel" }] } } });
        } else if (msg.method === "session/set_mode" || msg.method === "session/set_model" || msg.method === "session/set_config_option") {
          send({ jsonrpc: "2.0", id: msg.id, result: {} });
        } else if (msg.id === 888 && msg.result) {
          sawPermCancelled = msg.result?.outcome?.outcome === "cancelled";
        } else if (msg.method === "session/cancel") {
          if (pendingPromptId !== null) {
            const id = pendingPromptId;
            pendingPromptId = null;
            send({ jsonrpc: "2.0", id, result: { stopReason: "cancelled", permCancelled: sawPermCancelled } });
          }
        } else if (msg.method === "session/prompt") {
          const text = msg.params?.prompt?.[0]?.text || "";
          if (text === "case-partial-and-reused") {
            // Tool 1 without toolCallId (defaults to "tool") completes, then receives status-less update with locations
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-edge", update: { sessionUpdate: "tool_call", title: "first_tool", status: "in_progress" } } });
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-edge", update: { sessionUpdate: "tool_call_update", status: "completed" } } });
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-edge", update: { sessionUpdate: "tool_call_update", locations: [{ path: "src/first.ts" }] } } });
            // Tool 2 also without toolCallId fails -> must NOT overwrite Tool 1!
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-edge", update: { sessionUpdate: "tool_call", title: "second_tool", status: "in_progress" } } });
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-edge", update: { sessionUpdate: "tool_call_update", status: "failed" } } });
            send({ jsonrpc: "2.0", id: msg.id, result: { stopReason: "end_turn" } });
          } else if (text === "case-perm-ctrlc") {
            pendingPromptId = msg.id;
            sawPermCancelled = false;
            send({
              jsonrpc: "2.0",
              id: 888,
              method: "session/request_permission",
              params: {
                toolCall: { title: "Delete temp files" },
                options: [{ optionId: "allow_once", name: "Allow once", kind: "allow_once" }],
              },
            });
          } else if (text === "case-mini-tools") {
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-edge", update: { sessionUpdate: "tool_call", toolCallId: "m-1", title: "inspect_file", locations: [{ path: "package.json" }], status: "in_progress" } } });
            setTimeout(() => {
              send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-edge", update: { sessionUpdate: "tool_call_update", toolCallId: "m-1", status: "completed" } } });
              send({ jsonrpc: "2.0", id: msg.id, result: { stopReason: "end_turn" } });
            }, 35);
          } else if (text === "case-mini-after-clear") {
            send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-edge", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "AFTER_CLEAR_OK" } } } });
            send({ jsonrpc: "2.0", id: msg.id, result: { stopReason: "end_turn" } });
          }
        }
      }
    });
  `;

  // 1. Fullscreen: status-less tool_update preserves status + merges locations, reused toolCallId updates only latest, PermissionDock Ctrl+C cancels cleanly
  {
    const notifications: string[] = [];
    let fallbackCalls = 0;
    const io = createInteractiveStreams(100, 32);
    const inst = render(
      <App
        disableControlPlane
        initialAnimations={false}
        initialSound
        acpClientOptions={{ command: process.execPath, args: ["-e", mockAcpScript], rpcTimeoutMs: 5000 }}
        fallbackStreamRunner={async () => {
          fallbackCalls++;
        }}
        notificationWriter={(chunk) => notifications.push(chunk)}
      />,
      {
        stdout: io.stdout as unknown as NodeJS.WriteStream,
        stdin: io.stdin as unknown as NodeJS.ReadStream,
        patchConsole: false,
        exitOnCtrlC: false,
        interactive: true,
      },
    );
    try {
      await waitFor(() => io.getAll().includes("acp v1.6.4"));
      await new Promise((r) => setTimeout(r, 50));

      io.clear();
      await typeAndEnter(io.stdin, "case-partial-and-reused");
      await waitFor(
        () =>
          io.getAll().includes("\u2713 first_tool src/first.ts") &&
          io.getAll().includes("\u2717 second_tool"),
      );

      io.clear();
      notifications.length = 0;
      await typeAndEnter(io.stdin, "case-perm-ctrlc");
      await waitFor(() => io.getAll().includes("Delete temp files"));
      notifications.length = 0;
      io.clear();
      io.stdin.write("\x03"); // Ctrl+C while PermissionDock is open
      await waitFor(() => io.getAll().includes("Turn cancelled"));
      assert.equal(fallbackCalls, 0, "Ctrl+C during PermissionDock must not fall back to stream-json");
      assert.equal(notifications.some((n) => n.includes("AGY Ready")), false, "Cancelled permission turn must not fire done");
    } finally {
      inst.unmount();
    }
  }

  // 2. --mini mode: live tool_update reflects completed icon & /clear resets Static so new messages still render
  {
    const io = createInteractiveStreams(90, 24);
    const inst = render(
      <App
        initialMini
        disableControlPlane
        initialAnimations={false}
        acpClientOptions={{ command: process.execPath, args: ["-e", mockAcpScript], rpcTimeoutMs: 5000 }}
      />,
      {
        stdout: io.stdout as unknown as NodeJS.WriteStream,
        stdin: io.stdin as unknown as NodeJS.ReadStream,
        patchConsole: false,
        exitOnCtrlC: false,
        interactive: true,
      },
    );
    try {
      await new Promise((r) => setTimeout(r, 120));
      io.clear();
      await typeAndEnter(io.stdin, "case-mini-tools");
      await waitFor(() => io.getAll().includes("\u2713 inspect_file package.json"));

      // /clear resets <Static> epoch so subsequent messages appear in --mini mode
      await typeAndEnter(io.stdin, "/clear");
      await new Promise((r) => setTimeout(r, 40));
      io.clear();
      await typeAndEnter(io.stdin, "case-mini-after-clear");
      await waitFor(() => io.getAll().includes("AFTER_CLEAR_OK"));
    } finally {
      inst.unmount();
    }
  }

  // 3. stream-json fallback (disableAcp) cancel via Esc and Ctrl+C: aborts cleanly, no done/error notification
  {
    const notifications: string[] = [];
    let abortCount = 0;
    const hangingFallback = (_prompt: string, _opts: any, onEvent: any, signal?: AbortSignal) =>
      new Promise<void>((resolve) => {
        onEvent({ type: "text_delta", text: "FALLBACK_STREAMING" });
        const onAbort = () => {
          abortCount++;
          resolve();
        };
        if (signal?.aborted) {
          onAbort();
        } else {
          signal?.addEventListener("abort", onAbort, { once: true });
        }
      });

    const io = createInteractiveStreams(90, 24);
    const inst = render(
      <App
        disableAcp
        disableControlPlane
        initialAnimations={false}
        initialSound
        fallbackStreamRunner={hangingFallback}
        notificationWriter={(chunk) => notifications.push(chunk)}
      />,
      {
        stdout: io.stdout as unknown as NodeJS.WriteStream,
        stdin: io.stdin as unknown as NodeJS.ReadStream,
        patchConsole: false,
        exitOnCtrlC: false,
        interactive: true,
      },
    );
    try {
      await new Promise((r) => setTimeout(r, 40));
      io.clear();
      await typeAndEnter(io.stdin, "abort-via-esc");
      await waitFor(() => io.getAll().includes("FALLBACK_STREAMING"));
      io.clear();
      io.stdin.write("\x1b"); // Esc
      await waitFor(() => io.getAll().includes("Turn cancelled"));
      assert.equal(abortCount, 1);
      assert.equal(notifications.length, 0, "Aborted stream-json turn (Esc) must not fire notifications");

      io.clear();
      await typeAndEnter(io.stdin, "abort-via-ctrlc");
      await waitFor(() => io.getAll().includes("FALLBACK_STREAMING"));
      io.clear();
      io.stdin.write("\x03"); // Ctrl+C
      await waitFor(() => io.getAll().includes("Turn cancelled"));
      assert.equal(abortCount, 2);
      assert.equal(notifications.length, 0, "Aborted stream-json turn (Ctrl+C) must not fire notifications");
    } finally {
      inst.unmount();
    }
  }
});

test("UI regression: no duplicate thinking effort in PromptBox, Sidebar, or App footer", () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");

  const promptOut = stripAnsi(
    renderToString(
      <PromptBox
        value=""
        terminalWidth={90}
        accentColor={darkTheme.hue.blue["400"]}
        bgBase={darkTheme.background.base}
        surfaceColor={darkTheme.background.raised.base}
        textColor={darkTheme.text.base}
        mutedColor={darkTheme.text.muted}
        modeLabel="auto"
        modelLabel="Gemini Helium (Low)"
        effortLabel="high"
        animations={false}
      />,
      90,
    ),
  );
  assert.equal(promptOut.includes("Gemini Helium \u00b7 high"), true);
  assert.equal(promptOut.includes("(Low)"), false);

  const sidebarOut = stripAnsi(
    renderToString(
      <Sidebar
        width={42}
        height={24}
        paneMode="sidebar"
        sessionTitle="AGY Session"
        titleShimmerActive={false}
        agyMode="auto"
        modelLabel="Gemini Helium (Low)"
        effortLabel="high"
        diffMode="split"
        transportLabel="acp v1.6.4"
        contextUsed={0}
        contextSize={0}
        usageGroups={[]}
        usageHistory={[]}
        mcpServers={[]}
        modifiedFiles={[]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput=""
        shellFocused={false}
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        animations={false}
      />,
      42,
    ),
  );
  assert.equal(sidebarOut.includes("Gemini Helium"), true);
  assert.equal(sidebarOut.includes("(Low)"), false);

  const appOut = stripAnsi(
    renderToString(
      <App
        disableAcp
        disableControlPlane
        initialModel="gemini-helium-low"
        initialEffort="high"
        initialAnimations={false}
      />,
      100,
      30,
    ),
  );
  assert.equal(appOut.includes("gemini-helium \u00b7 high"), true);
  assert.equal(appOut.includes("gemini-helium-low"), false);
  assert.equal(appOut.includes("(Low)"), false);
});

test("UI regression: SGR mouse hover, click tabs, mode/model/sparkline reactivity & mono ASCII safety", async () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");

  // 1. Mono Sidebar hover remains 100% pure 7-bit ASCII
  const monoHoverOut = renderToString(
    <Sidebar
      width={42}
      height={24}
      paneMode="sidebar"
      sessionTitle="AGY Session"
      titleShimmerActive={false}
      agyMode="auto"
      modelLabel="Gemini Helium"
      effortLabel="low"
      diffMode="split"
      transportLabel="acp v1.6.4"
      contextUsed={1200}
      contextSize={100000}
      usageGroups={[]}
      usageHistory={[0.2, 0.5, 0.9]}
      mcpServers={[{ name: "openpencil", type: "stdio", status: "enabled", command: "openpencil-mcp" }]}
      modifiedFiles={[]}
      conversations={[]}
      selectedConversationIdx={0}
      shellEntries={[]}
      shellInput=""
      shellFocused={false}
      shellScrollOffset={0}
      theme={darkTheme}
      accentColor={darkTheme.hue.blue["400"]}
      hoveredTarget={{ kind: "quota_header" }}
      animations={false}
      mono
    />,
    42,
  );
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(stripAnsi(monoHoverOut)), false);
  assert.equal(stripAnsi(monoHoverOut).includes("[r]"), true);

  // 2. Interactive SGR mouse events against live App (cols=110 >= 108 inline threshold, rows=30 -> sidebarWidth=42, mainWidth=68)
  const io = createInteractiveStreams(110, 30);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="show"
      initialMode="auto"
      initialModel="gemini-4-neon"
      initialEffort="high"
      initialAnimations={false}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await new Promise((r) => setTimeout(r, 40));

    // Sidebar starts at x = 69 (1-based). Top SessionTabBar shifts all Sidebar Y coordinates by +1.
    // Moving mouse over sparkline (row 13 in no-context, no-usageGroups layout)
    io.clear();
    io.stdin.write("\x1b[<35;72;13M");
    await waitFor(() => io.getAll().includes("Quota \u00b7"));
    // Ensure mouse escape sequences never leaked into prompt input
    assert.equal(io.getAll().includes("[<35"), false);

    // Clicking `thinking` row (y=9, x=72) toggles hidden (default) -> visible
    io.clear();
    io.stdin.write("\x1b[<0;72;9M");
    await waitFor(() => io.getAll().includes("thinking: visible"));

    // Hovering title (y=5) shows "sessions" hint
    io.clear();
    io.stdin.write("\x1b[<35;72;5M");
    await waitFor(() => io.getAll().includes("sessions"));

    // Clicking `mode` (`Build`, y=6, x=71) toggles mode to `Plan`
    io.clear();
    io.stdin.write("\x1b[<0;71;6M");
    await waitFor(() => io.getAll().includes("Plan"));

    // Clicking `model` (y=7, x=72) opens Model Picker modal; clicking outside (x=2, y=2) closes it
    io.clear();
    io.stdin.write("\x1b[<0;72;7M");
    await waitFor(() => io.getAll().includes("Select Model"));
    io.clear();
    io.stdin.write("\x1b[<0;2;2M");
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(io.getAll().includes("Select Model"), false);

    // Clicking `agents` tab (y=3, contentX=7..14 -> x=78..85) switches to Agent View
    io.clear();
    io.stdin.write("\x1b[<0;80;3M");
    await waitFor(() => io.getAll().includes("Agent View"));

    // Clicking `shell` tab (y=3, contentX=16..22 -> x=87..93) switches & focuses shell
    io.clear();
    io.stdin.write("\x1b[<0;88;3M");
    await waitFor(() => io.getAll().includes("Shell (focused)"));

    // Clicking `info` tab (y=3, contentX=0..5 -> x=71..76) returns to info pane
    io.clear();
    io.stdin.write("\x1b[<0;72;3M");
    await waitFor(() => io.getAll().includes("Quota"));
  } finally {
    inst.unmount();
  }
});

test("UI regression: Sidebar & PromptBox thinking effort stay synced across ACP bootstrap, narrow widths & empty effort", async () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");

  // 1. Narrow PromptBox shortens model name first so effort remains visible
  const narrowOut = stripAnsi(
    renderToString(
      <PromptBox
        value=""
        terminalWidth={90}
        containerWidth={38}
        accentColor={darkTheme.hue.blue["400"]}
        bgBase={darkTheme.background.base}
        surfaceColor={darkTheme.background.raised.base}
        textColor={darkTheme.text.base}
        mutedColor={darkTheme.text.muted}
        modeLabel="accept-edits"
        modelLabel="Gemini Hydrogen"
        effortLabel="medium"
        animations={false}
      />,
      90,
    ),
  );
  assert.equal(narrowOut.includes("\u00b7 medium"), true, `Expected effort to stay visible in narrow PromptBox: ${narrowOut}`);

  // 2. Empty effort (e.g. Orchestrator) renders without dangling separators in Sidebar & PromptBox
  const emptyEffortPrompt = stripAnsi(
    renderToString(
      <PromptBox
        value=""
        terminalWidth={90}
        accentColor={darkTheme.hue.blue["400"]}
        bgBase={darkTheme.background.base}
        surfaceColor={darkTheme.background.raised.base}
        textColor={darkTheme.text.base}
        mutedColor={darkTheme.text.muted}
        modeLabel="auto"
        modelLabel="Orchestrator (Neon)"
        effortLabel=""
        animations={false}
      />,
      90,
    ),
  );
  assert.equal(emptyEffortPrompt.includes("auto \u00b7 Orchestrator (Neon)"), true);
  assert.equal(emptyEffortPrompt.includes("\u00b7 \u00b7"), false);

  const emptyEffortSidebar = stripAnsi(
    renderToString(
      <Sidebar
        width={42}
        height={24}
        paneMode="sidebar"
        sessionTitle="AGY Session"
        titleShimmerActive={false}
        agyMode="auto"
        modelLabel="Orchestrator (Neon)"
        effortLabel=""
        diffMode="split"
        transportLabel="acp v1.6.4"
        contextUsed={0}
        contextSize={0}
        usageGroups={[]}
        usageHistory={[]}
        mcpServers={[]}
        modifiedFiles={[]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput=""
        shellFocused={false}
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        animations={false}
      />,
      42,
    ),
  );
  assert.equal(emptyEffortSidebar.includes("auto \u00b7 split"), true);
  assert.equal(emptyEffortSidebar.includes("\u00b7 \u00b7"), false);

  // 3. ACP startup race: server broadcasts default model="gemini-4-neon" / thought_level="high"
  // during setMode, then returns configOptions; App must preserve saved initialModel/initialEffort
  // in BOTH Sidebar and PromptBox and keep them synced after switching effort.
  const mockServerScript = `
    process.stdin.setEncoding("utf8");
    let buf = "";
    const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
    const fullConfig = (model, effort, mode) => [
      {
        id: "model",
        currentValue: model,
        options: [
          { value: "gemini-4-neon", name: "Gemini Neon" },
          { value: "gemini-helium", name: "Gemini Helium" },
        ],
      },
      {
        id: "thought_level",
        currentValue: effort,
        options: [
          { value: "low", name: "Low" },
          { value: "medium", name: "Medium" },
          { value: "high", name: "High" },
        ],
      },
      { id: "mode", currentValue: mode },
    ];
    let curModel = "gemini-4-neon";
    let curEffort = "high";
    let curMode = "default";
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
          send({ jsonrpc: "2.0", id: msg.id, result: { sessionId: "s-sync", configOptions: fullConfig(curModel, curEffort, curMode) } });
        } else if (msg.method === "session/set_mode") {
          curMode = msg.params.modeId;
          // Broadcast default high effort BEFORE client sends setEffort
          send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-sync", update: { sessionUpdate: "config_option_update", configOptions: fullConfig("gemini-4-neon", "high", curMode) } } });
          send({ jsonrpc: "2.0", id: msg.id, result: {} });
        } else if (msg.method === "session/set_config_option") {
          if (msg.params.configId === "model") {
            curModel = msg.params.value;
            curEffort = "high"; // Server resets effort when switching model
          } else if (msg.params.configId === "thought_level") {
            curEffort = msg.params.value;
          }
          const cfg = fullConfig(curModel, curEffort, curMode);
          send({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s-sync", update: { sessionUpdate: "config_option_update", configOptions: cfg } } });
          send({ jsonrpc: "2.0", id: msg.id, result: { configOptions: cfg } });
        }
      }
    });
  `;

  const io = createInteractiveStreams(120, 30);
  const inst = render(
    <App
      disableControlPlane
      initialSidebar="show"
      initialMode="plan"
      initialModel="gemini-helium"
      initialEffort="low"
      initialAnimations={false}
      acpClientOptions={{ command: process.execPath, args: ["-e", mockServerScript], rpcTimeoutMs: 5000 }}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(
      () =>
        io.getAll().includes("Plan \u00b7 low \u00b7 unified") &&
        io.getAll().includes("Plan \u00b7 Gemini Helium \u00b7 low") &&
        io.getAll().includes("acp v1.6.4"),
    );
    // Allow any trailing notifications to settle and confirm effort was NOT overwritten to high
    await new Promise((r) => setTimeout(r, 80));
    io.clear();
    io.stdin.write("\x1b[<35;85;5M"); // hover title (shifted +1 by SessionTabBar) to force fresh frame check
    await waitFor(() => io.getAll().includes("sessions"));
    const settled = io.getAll();
    assert.equal(settled.includes("Plan \u00b7 low \u00b7 unified"), true);
    assert.equal(settled.includes("Plan \u00b7 Gemini Helium \u00b7 low"), true);
    assert.equal(settled.includes("Plan \u00b7 high"), false);
  } finally {
    inst.unmount();
  }
});

test("UI regression: AgyLogo renders rainbow half-block Antigravity 'A' mark and pure-ASCII mono fallback", () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");
  const prevLevel = chalk.level;
  chalk.level = 3;
  let colorRaw: string;
  try {
    colorRaw = renderToString(
      <AgyLogo
        terminalWidth={80}
        bgBase={darkTheme.background.base}
        bgRaised={darkTheme.background.raised.base}
        textBase={darkTheme.text.base}
        textMuted={darkTheme.text.muted}
      />,
      80,
    );
  } finally {
    chalk.level = prevLevel;
  }
  const colorLines = stripAnsi(colorRaw).split(/\r?\n/).filter((l) => l.trim().length > 0);
  assert.equal(colorLines.length, 5);
  assert.equal(colorLines.some((l) => l.includes("\u2580")), true);
  assert.equal(colorLines.some((l) => l.includes("\u2584")), true);
  // TrueColor sequences for #f2922e (242;146;46) and #67b9f4 (103;185;244)
  assert.equal(colorRaw.includes("242;146;46"), true);
  assert.equal(colorRaw.includes("103;185;244"), true);

  const monoRaw = renderToString(
    <AgyLogo
      terminalWidth={80}
      bgBase={darkTheme.background.base}
      bgRaised={darkTheme.background.raised.base}
      textBase={darkTheme.text.base}
      textMuted={darkTheme.text.muted}
      mono
    />,
    80,
  );
  const monoText = stripAnsi(monoRaw);
  assert.equal(monoText.includes("[A] AGY CLI (mono)"), true);
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(monoText), false);
});

test("UI regression: hide/show thinking sequence (/thinking & Ctrl+O) and clamped line-based scroll never blanks chat", async () => {
  const scriptedFallback = async (_prompt: string, _opts: any, onEvent: any) => {
    onEvent({ type: "reasoning_delta", text: "SECRET_REASONING_CHAIN_XYZ" });
    const lines = Array.from({ length: 30 }, (_, i) => `Reply line ${i + 1}`).join("\n");
    onEvent({ type: "text_delta", text: `TOP_ANCHOR_MSG\n${lines}\nBOTTOM_ANCHOR_MSG` });
    onEvent({ type: "turn_done" });
  };

  const io = createInteractiveStreams(110, 24);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="show"
      initialShowThinking
      initialAnimations={false}
      fallbackStreamRunner={scriptedFallback}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await new Promise((r) => setTimeout(r, 40));

    // 1. Send a tall turn with reasoning; bottom anchor is visible by default
    io.clear();
    await typeAndEnter(io.stdin, "hello-scroll");
    await waitFor(() => io.getAll().includes("BOTTOM_ANCHOR_MSG"));

    // 2. Scroll WAY past the top (30 PgUp presses) — chat MUST stay visible, showing TOP_ANCHOR_MSG
    io.clear();
    for (let i = 0; i < 30; i++) {
      io.stdin.write("\x1b[5~"); // PgUp
    }
    await waitFor(() => io.getAll().includes("TOP_ANCHOR_MSG"));
    await waitFor(() => io.getAll().includes("SECRET_REASONING_CHAIN_XYZ"));

    // 3. Toggle thinking hidden via /thinking — reasoning disappears without losing user/assistant messages
    io.clear();
    await typeAndEnter(io.stdin, "/thinking");
    await waitFor(() => io.getAll().includes("thinking: hidden"));
    await new Promise((r) => setTimeout(r, 40));
    io.clear();
    io.stdin.write("\x1b[<35;72;5M"); // hover title (shifted +1 by SessionTabBar) to capture fresh frame
    await waitFor(() => io.getAll().includes("sessions"));
    const hiddenFrame = io.getAll();
    assert.equal(hiddenFrame.includes("SECRET_REASONING_CHAIN_XYZ"), false);
    assert.equal(hiddenFrame.includes("TOP_ANCHOR_MSG"), true);

    // 4. Toggle thinking back on via Ctrl+O — reasoning reappears immediately
    io.clear();
    io.stdin.write("\x0f"); // Ctrl+O
    await waitFor(() => io.getAll().includes("thinking: visible"));
    await waitFor(() => io.getAll().includes("SECRET_REASONING_CHAIN_XYZ"));

    // 5. Scroll back down with PgDn — returns cleanly to BOTTOM_ANCHOR_MSG
    io.clear();
    for (let i = 0; i < 30; i++) {
      io.stdin.write("\x1b[6~"); // PgDn
    }
    await waitFor(() => io.getAll().includes("BOTTOM_ANCHOR_MSG"));
  } finally {
    inst.unmount();
  }
});

test("UI v1.0: multi-line composer, smart bracketed paste, persistent history & word shortcuts", async () => {
  const histDir = fs.mkdtempSync(path.join(os.tmpdir(), "agyui-ui-hist-"));
  const receivedPrompts: string[] = [];
  const scriptedFallback = async (prompt: string, _opts: any, onEvent: any) => {
    receivedPrompts.push(prompt);
    onEvent({ type: "text_delta", text: `ACK:${prompt.split("\n").length}` });
    onEvent({ type: "turn_done" });
  };

  const io = createInteractiveStreams(100, 26);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      historyDir={histDir}
      initialSidebar="hide"
      initialAnimations={false}
      fallbackStreamRunner={scriptedFallback}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await new Promise((r) => setTimeout(r, 40));

    // 1. Multi-line via Ctrl+J (\n) and word editing (Ctrl+W / Ctrl+U)
    io.clear();
    io.stdin.write("hello world");
    await new Promise((r) => setTimeout(r, 25));
    io.stdin.write("\x17"); // Ctrl+W -> "hello "
    await new Promise((r) => setTimeout(r, 25));
    io.stdin.write("\n"); // Ctrl+J newline
    await new Promise((r) => setTimeout(r, 25));
    io.stdin.write("second line");
    await waitFor(() => io.getAll().includes("second line"));
    io.stdin.write("\x15"); // Ctrl+U clears second line
    await new Promise((r) => setTimeout(r, 25));
    io.stdin.write("kept");
    await new Promise((r) => setTimeout(r, 25));
    io.stdin.write("\r");
    await waitFor(() => receivedPrompts.length === 1);
    assert.equal(receivedPrompts[0], "hello \nkept");

    // 2. Smart bracketed paste: <=3 lines inline, >=4 lines collapsed chip expanded on send
    io.clear();
    io.stdin.write("\x1b[200~a1\na2\x1b[201~");
    await waitFor(() => io.getAll().includes("a1"));
    io.stdin.write("\r");
    await waitFor(() => receivedPrompts.length === 2);
    assert.equal(receivedPrompts[1], "a1\na2");

    io.clear();
    io.stdin.write("\x1b[200~L1\nL2\nL3\nL4\nL5\x1b[201~");
    await waitFor(() => io.getAll().includes("[Pasted 5 lines]"));
    io.stdin.write("\r");
    await waitFor(() => receivedPrompts.length === 3);
    assert.equal(receivedPrompts[2], "L1\nL2\nL3\nL4\nL5");

    // 3. Up arrow recalls persisted history
    io.clear();
    io.stdin.write("\x1b[A");
    await waitFor(() => io.getAll().includes("L1"));
  } finally {
    inst.unmount();
    fs.rmSync(histDir, { recursive: true, force: true });
  }
});

test("UI v1.0: editorial readability (thinking chip default, auto-unified diff + /expand, OSC 8 links, relative tool path)", async () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");

  // 1. DiffViewer auto-switches pure-add file to unified and truncates at 20 lines with +N more lines
  const addLines = Array.from({ length: 28 }, (_, i) => `+const v${i} = ${i};`).join("\n");
  const pureAddDiff = `--- /dev/null\n+++ b/newfile.ts\n@@ -0,0 +1,28 @@\n${addLines}\n`;
  const compactDiffOut = stripAnsi(
    renderToString(
      <DiffViewer path="newfile.ts" diffText={pureAddDiff} width={100} mode="split" theme={darkTheme} />,
      100,
    ),
  );
  assert.equal(compactDiffOut.includes("(auto-unified)"), true);
  assert.equal(compactDiffOut.includes("+9 more lines"), true);

  const expandedDiffOut = stripAnsi(
    renderToString(
      <DiffViewer path="newfile.ts" diffText={pureAddDiff} width={100} mode="split" theme={darkTheme} expanded />,
      100,
    ),
  );
  assert.equal(expandedDiffOut.includes("Collapse diff"), true);
  assert.equal(expandedDiffOut.includes("const v27 = 27;"), true);

  // 2. MarkdownView renders OSC 8 hyperlinks (and plain ASCII in --mono)
  const linkRaw = renderToString(
    <MarkdownView content="Read [Spec](https://example.com/spec)" maxWidth={60} theme={darkTheme} />,
    60,
  );
  assert.equal(linkRaw.includes("\x1b]8;;https://example.com/spec\x07Spec\x1b]8;;\x07"), true);

  const linkMono = stripAnsi(
    renderToString(
      <MarkdownView content="Read [Spec](https://example.com/spec)" maxWidth={60} theme={darkTheme} mono />,
      60,
    ),
  );
  assert.equal(linkMono.includes("Spec (https://example.com/spec)"), true);
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(linkMono), false);

  // 3. Thinking chip hidden by default in App, expands via Ctrl+O, relative tool paths, and /copy
  const copied: string[] = [];
  const cwdPath = path.join(process.cwd(), "src", "App.tsx");
  const scriptedFallback = async (_prompt: string, _opts: any, onEvent: any) => {
    onEvent({ type: "reasoning_delta", text: "HIDDEN_THOUGHT_V1" });
    onEvent({ type: "tool_start", tool: "read_file", target: cwdPath });
    onEvent({ type: "text_delta", text: "Here is code:\n```ts\nconst answer = 42;\n```" });
    onEvent({ type: "turn_done" });
  };
  const io = createInteractiveStreams(100, 26);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="hide"
      initialAnimations={false}
      fallbackStreamRunner={scriptedFallback}
      clipboardWriter={(txt) => {
        copied.push(txt);
        return { ok: true, method: "mock" };
      }}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await new Promise((r) => setTimeout(r, 40));
    io.clear();
    await typeAndEnter(io.stdin, "demo");
    await waitFor(() => io.getAll().includes("const answer = 42;"));
    const out = stripAnsi(io.getAll());
    assert.equal(out.includes("Thinking \u00b7 Ctrl+O"), true);
    assert.equal(out.includes("HIDDEN_THOUGHT_V1"), false);
    assert.equal(out.includes("src/App.tsx"), true);

    io.clear();
    io.stdin.write("\x0f"); // Ctrl+O
    await waitFor(() => io.getAll().includes("HIDDEN_THOUGHT_V1"));

    await typeAndEnter(io.stdin, "/copy code");
    await waitFor(() => copied.length === 1);
    assert.equal(copied[0], "const answer = 42;");

    await typeAndEnter(io.stdin, "/copy");
    await waitFor(() => copied.length === 2);
    assert.equal(copied[1].includes("Here is code:"), true);
  } finally {
    inst.unmount();
  }
});

test("UI v1.0: mouse footer/mouse toggle, sticky scroll, preflight banner, /new, /reconnect & auto-reconnect", async () => {
  // 1. Preflight banner + sticky scroll + /mouse toggle + /new
  const scriptedFallback = async (prompt: string, _opts: any, onEvent: any) => {
    const lines = Array.from({ length: 24 }, (_, i) => `${prompt} row ${i + 1}`).join("\n\n");
    onEvent({ type: "text_delta", text: lines });
    onEvent({ type: "turn_done" });
  };
  const io = createInteractiveStreams(100, 22);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="hide"
      initialAnimations={false}
      fallbackStreamRunner={scriptedFallback}
      preflightCheck={async () => ({ available: false, error: '"agy" not found' })}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => io.getAll().includes("agy CLI not found on PATH"));

    // Send turn 1 & scroll up so scrollbar + scrolled banner appear
    await typeAndEnter(io.stdin, "TURN1");
    await waitFor(() => io.getAll().includes("TURN1 row 24"));
    await new Promise((r) => setTimeout(r, 50));
    io.clear();
    for (let i = 0; i < 4; i++) {
      io.stdin.write("\x1b[5~");
      await new Promise((r) => setTimeout(r, 25));
    }
    await waitFor(() => io.getAll().includes("scrolled -"));

    // Send /mouse off — disables tracking
    io.clear();
    await typeAndEnter(io.stdin, "/mouse off");
    await waitFor(() => io.getAll().includes("Mouse tracking: OFF"));

    // /new clears transcript cleanly
    io.clear();
    await typeAndEnter(io.stdin, "/new");
    await waitFor(() => io.getAll().includes("Started new session"));
  } finally {
    inst.unmount();
  }

  // 2. Automatic 1-time ACP reconnect on unexpected drop
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agyui-reconn-"));
  const counterFile = path.join(tmpDir, "count.txt");
  const serverFile = path.join(tmpDir, "mock-acp.mjs");
  fs.writeFileSync(
    serverFile,
    `
import fs from "node:fs";
import readline from "node:readline";
const countPath = ${JSON.stringify(counterFile)};
const n = (fs.existsSync(countPath) ? Number(fs.readFileSync(countPath, "utf8")) : 0) + 1;
fs.writeFileSync(countPath, String(n), "utf8");
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const msg = JSON.parse(line);
  if (msg.method === "initialize") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { agentInfo: { name: "mock", version: "1.6.4" } } }) + "\\n");
  } else if (msg.method === "session/new") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { sessionId: "sess-1" } }) + "\\n");
    if (n === 1) {
      setTimeout(() => process.exit(1), 60);
    }
  } else if (msg.method === "session/resume" || msg.method === "session/load") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { sessionId: msg.params.sessionId } }) + "\\n");
  } else if (msg.id !== undefined) {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: {} }) + "\\n");
  }
});
`,
    "utf8",
  );

  const io2 = createInteractiveStreams(100, 22);
  const inst2 = render(
    <App
      disableControlPlane
      initialSidebar="hide"
      initialAnimations={false}
      acpClientOptions={{ command: process.execPath, args: [serverFile] }}
    />,
    {
      stdout: io2.stdout as unknown as NodeJS.WriteStream,
      stdin: io2.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => io2.getAll().includes("Reconnected"), 5000);
    assert.equal(Number(fs.readFileSync(counterFile, "utf8")) >= 2, true);
  } finally {
    inst2.unmount();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("UI v0.3: live /theme preview + Esc revert, FIFO queue + Alt+Up pop-back", async () => {
  // 1. Live /theme preview & Esc revert
  const io = createInteractiveStreams(100, 26);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialThemeName="tokyonight"
      initialSidebar="hide"
      initialAnimations={false}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => io.getAll().includes("tokyonight"));
    await typeAndEnter(io.stdin, "/theme");
    await waitFor(() => io.getAll().includes("live preview"));

    io.clear();
    io.stdin.write("\x1b[B"); // Down arrow previews next theme
    await waitFor(() => {
      const text = stripAnsi(io.getAll());
      return text.includes("Current:") && !text.includes("Current: tokyonight");
    });

    io.clear();
    io.stdin.write("\x1b"); // Esc reverts to tokyonight
    await waitFor(() => stripAnsi(io.getAll()).includes("tokyonight"));
  } finally {
    inst.unmount();
  }

  // 2. FIFO message queueing while busy + Alt+Up pop-back + auto-drain
  const seenPrompts: string[] = [];
  const firstTurn: { release: () => void } = { release: () => {} };
  const controlledFallback = async (prompt: string, _opts: any, onEvent: any) => {
    seenPrompts.push(prompt);
    if (seenPrompts.length === 1) {
      onEvent({ type: "text_delta", text: "working on first..." });
      await new Promise<void>((resolve) => {
        firstTurn.release = resolve;
      });
    }
    onEvent({ type: "text_delta", text: `Done: ${prompt}` });
    onEvent({ type: "turn_done" });
  };

  const io2 = createInteractiveStreams(100, 26);
  const inst2 = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="hide"
      initialAnimations={false}
      fallbackStreamRunner={controlledFallback}
    />,
    {
      stdout: io2.stdout as unknown as NodeJS.WriteStream,
      stdin: io2.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => io2.getAll().includes("Ask AGY"));
    await typeAndEnter(io2.stdin, "FIRST");
    await waitFor(() => io2.getAll().includes("working on first..."));

    await typeAndEnter(io2.stdin, "SECOND");
    await waitFor(() => io2.getAll().includes("Queued (1)"));

    await typeAndEnter(io2.stdin, "THIRD");
    await waitFor(() => io2.getAll().includes("Queued (2)"));

    // Alt+Up pops THIRD back into PromptBox
    io2.clear();
    io2.stdin.write("\x1b[1;3A");
    await waitFor(() => {
      const s = stripAnsi(io2.getAll());
      return s.includes("Queued (1)") && s.includes("THIRD");
    });

    // Release FIRST -> SECOND auto-drains
    firstTurn.release();
    await waitFor(() => seenPrompts.includes("SECOND"));
    await waitFor(() => stripAnsi(io2.getAll()).includes("Done: SECOND"));
  } finally {
    firstTurn.release();
    inst2.unmount();
  }
});

test("UI v0.3: Ctrl+Z/Y undo-redo, Ctrl+R history modal, slash-arg autocomplete & Ctrl+G editor", async () => {
  const histDir = fs.mkdtempSync(path.join(os.tmpdir(), "agyui-v03-hist-"));
  fs.writeFileSync(
    path.join(histDir, "history.json"),
    JSON.stringify(["older prompt", "target fuzzy prompt"]),
    "utf8",
  );
  const io = createInteractiveStreams(100, 26);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      historyDir={histDir}
      initialSidebar="hide"
      initialAnimations={false}
      externalEditorRunner={(txt) => ({
        ok: true,
        text: `edited:${txt}`,
        changed: true,
        editor: "mock-editor",
      })}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => io.getAll().includes("Ask AGY"));

    // Type, Ctrl+U clear, Ctrl+Z undo, Ctrl+Y redo
    for (const c of "hello world") {
      io.stdin.write(c);
      await new Promise((r) => setTimeout(r, 10));
    }
    await waitFor(() => stripAnsi(io.getAll()).includes("hello world"));

    io.clear();
    io.stdin.write("\x15"); // Ctrl+U
    await waitFor(() => !stripAnsi(io.getAll()).includes("hello world") && stripAnsi(io.getAll()).includes("Ask AGY"));

    io.clear();
    io.stdin.write("\x1a"); // Ctrl+Z restores
    await waitFor(() => stripAnsi(io.getAll()).includes("hello world"));

    io.clear();
    io.stdin.write("\x19"); // Ctrl+Y clears again
    await waitFor(() => stripAnsi(io.getAll()).includes("Ask AGY"));

    // Ctrl+R history modal
    io.clear();
    io.stdin.write("\x12"); // Ctrl+R
    await waitFor(() => stripAnsi(io.getAll()).includes("Prompt History (Ctrl+R)"));
    await waitFor(() => stripAnsi(io.getAll()).includes("target fuzzy prompt"));
    io.stdin.write("\r"); // Select top item (newest)
    await waitFor(() => stripAnsi(io.getAll()).includes("Loaded prompt from history"));

    // Ctrl+G external editor
    io.clear();
    io.stdin.write("\x07"); // Ctrl+G
    await waitFor(() => stripAnsi(io.getAll()).includes("edited:target fuzzy prompt"));

    // Clear and test slash-arg autocomplete (`/diff u` -> Enter -> unified)
    io.stdin.write("\x15");
    await new Promise((r) => setTimeout(r, 20));
    io.clear();
    for (const c of "/diff u") {
      io.stdin.write(c);
      await new Promise((r) => setTimeout(r, 10));
    }
    await waitFor(() => stripAnsi(io.getAll()).includes("Command Arguments"));
    await waitFor(() => stripAnsi(io.getAll()).includes("unified"));
    io.stdin.write("\r");
    await waitFor(() => stripAnsi(io.getAll()).includes("Diff view: unified"));
  } finally {
    inst.unmount();
    fs.rmSync(histDir, { recursive: true, force: true });
  }
});

test("UI v0.3: [#N copy], /copy code N, /find, /export, custom snippet, /doctor, F1 /keys & Sidebar warnings", async () => {
  // 1. Sidebar context warning colors (78% warn & 92% error) + pure ASCII in mono
  const theme = resolveNamedTheme("tokyonight", "dark", "root");
  const sidebarWarn = renderToString(
    <Sidebar
      width={34}
      height={24}
      paneMode="sidebar"
      sessionTitle="Test"
      titleShimmerActive={false}
      agyMode="auto"
      modelLabel="Gemini Neon"
      effortLabel="high"
      diffMode="unified"
      transportLabel="acp"
      contextUsed={78_000}
      contextSize={100_000}
      usageGroups={[]}
      usageHistory={[0.8, 0.7]}
      mcpServers={[]}
      modifiedFiles={[{ path: "src/App.tsx", additions: 2, deletions: 1 }]}
      conversations={[]}
      selectedConversationIdx={0}
      shellEntries={[]}
      shellInput=""
      shellFocused={false}
      shellScrollOffset={0}
      theme={theme}
      accentColor={theme.hue.blue["400"]}
      animations={false}
    />,
    34,
    24,
  );
  assert.equal(stripAnsi(sidebarWarn).includes("(78%)!"), true);

  const sidebarMonoErr = renderToString(
    <Sidebar
      width={34}
      height={24}
      paneMode="sidebar"
      sessionTitle="Test"
      titleShimmerActive={false}
      agyMode="auto"
      modelLabel="Gemini Neon"
      effortLabel="high"
      diffMode="unified"
      transportLabel="acp"
      contextUsed={92_000}
      contextSize={100_000}
      usageGroups={[]}
      usageHistory={[0.8, 0.7]}
      mcpServers={[]}
      modifiedFiles={[]}
      conversations={[]}
      selectedConversationIdx={0}
      shellEntries={[]}
      shellInput=""
      shellFocused={false}
      shellScrollOffset={0}
      theme={theme}
      accentColor={theme.hue.blue["400"]}
      animations={false}
      mono
    />,
    34,
    24,
  );
  assert.equal(stripAnsi(sidebarMonoErr).includes("(92%)!"), true);
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(stripAnsi(sidebarMonoErr)), false);

  // 2. Interactive session: code copy badges, /copy code 1, /find, /export, snippet, /doctor, F1, git pill & right-click diff
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agyui-v03-ui-"));
  const exportFile = path.join(tmpDir, "session.md");
  const copied: string[] = [];
  const receivedPrompts: string[] = [];

  const scripted = async (prompt: string, _opts: any, onEvent: any) => {
    receivedPrompts.push(prompt);
    onEvent({
      type: "text_delta",
      text: "Here is needle one:\n```ts\nconst first = 1;\n```\nAnd needle two:\n```py\nsecond = 2\n```",
    });
    onEvent({
      type: "tool_diff",
      path: "src/App.tsx",
      diff: "--- a/src/App.tsx\n+++ b/src/App.tsx\n@@ -1,1 +1,1 @@\n-old\n+new\n",
    });
    onEvent({ type: "turn_done" });
  };

  const io = createInteractiveStreams(120, 30);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialAnimations={false}
      initialSidebar="show"
      fallbackStreamRunner={scripted}
      clipboardWriter={(text) => {
        copied.push(text);
        return { ok: true, method: "mock" };
      }}
      preflightCheck={async () => ({ available: true, version: "1.6.4" })}
      gitStatusProvider={async () => ({ branch: "feat-qol", dirtyCount: 3 })}
      gitDiffProvider={async (fp) => ({
        title: fp,
        diffText: `--- a/${fp}\n+++ b/${fp}\n@@ -1,1 +1,1 @@\n-before\n+after\n`,
        isDiff: true,
      })}
      customSnippets={[
        {
          name: "/review",
          description: "Quick review",
          template: "Review file: $ARGUMENTS",
          source: "project",
          filePath: "review.md",
        },
      ]}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => stripAnsi(io.getAll()).includes("feat-qol *3"));

    // Custom snippet execution
    await typeAndEnter(io.stdin, "/review src/App.tsx");
    await waitFor(() => receivedPrompts.includes("Review file: src/App.tsx"));
    await waitFor(() => stripAnsi(io.getAll()).includes("[#1 copy]"));
    await waitFor(() => stripAnsi(io.getAll()).includes("[#2 copy]"));

    // /copy code 1
    await typeAndEnter(io.stdin, "/copy code 1");
    await waitFor(() => copied.length === 1);
    assert.equal(copied[0], "const first = 1;");

    // /find needle
    io.clear();
    await typeAndEnter(io.stdin, "/find needle");
    await waitFor(() => stripAnsi(io.getAll()).includes("Find: needle"));
    await waitFor(() => stripAnsi(io.getAll()).includes("[1/1]"));
    io.stdin.write("\x1b"); // Close find bar
    await new Promise((r) => setTimeout(r, 30));

    // /export
    io.clear();
    await typeAndEnter(io.stdin, `/export ${exportFile}`);
    await waitFor(() => fs.existsSync(exportFile));
    const exported = fs.readFileSync(exportFile, "utf8");
    assert.equal(exported.includes("const first = 1;"), true);

    // /doctor
    io.clear();
    await typeAndEnter(io.stdin, "/doctor");
    await waitFor(() => stripAnsi(io.getAll()).includes(`agyui Doctor (v${APP_VERSION})`));

    // F1 opens ShortcutsModal, Esc closes
    io.clear();
    io.stdin.write("\x1bOP");
    await waitFor(() => stripAnsi(io.getAll()).includes("Keyboard & Mouse Shortcuts"));
    io.stdin.write("\x1b");
    await new Promise((r) => setTimeout(r, 40));

    // Right-click Sidebar modified file row opens PreviewModal with git diff
    // Sidebar starts at x = 120 - 40 + 1 = 81 (or sidebarWidth clamped to 36 -> x=85)
    // Let's compute exact right-click coordinates from Sidebar layout (with hasContext=false):
    // Y=1 SessionTabBar, Y=2.. Sidebar (modified item at 1-based y=19)
    io.clear();
    io.stdin.write("\x1b[<2;90;19M"); // Right-click button=2 at col 90, row 19
    await waitFor(() => stripAnsi(io.getAll()).includes("Diff: src/App.tsx"));
    await waitFor(() => stripAnsi(io.getAll()).includes("+after"));
  } finally {
    inst.unmount();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("UI regression: PromptBox spans full containerWidth in Session/Mini while Home stays capped at 75", () => {
  const theme = resolveNamedTheme("tokyonight", "dark", "root");
  const fullOut = stripAnsi(
    renderToString(
      <PromptBox
        value="full width check"
        terminalWidth={120}
        containerWidth={120}
        accentColor={theme.hue.blue["400"]}
        bgBase={theme.background.base}
        surfaceColor={theme.background.raised.base}
        textColor={theme.text.base}
        mutedColor={theme.text.muted}
        modeLabel="plan"
        modelLabel="Gemini Helium"
        effortLabel="low"
        animations={false}
      />,
      120,
    ),
  );
  const fullCapLine = fullOut.split("\n").find((l) => l.includes("\u2579\u2580"));
  assert.ok(fullCapLine, "Expected half-block bottom cap line in full-width PromptBox");
  assert.equal([...fullCapLine.trimEnd()].length, 120);

  const homeOut = stripAnsi(
    renderToString(
      <PromptBox
        value="home width check"
        terminalWidth={120}
        accentColor={theme.hue.blue["400"]}
        bgBase={theme.background.base}
        surfaceColor={theme.background.raised.base}
        textColor={theme.text.base}
        mutedColor={theme.text.muted}
        modeLabel="plan"
        modelLabel="Gemini Helium"
        effortLabel="low"
        animations={false}
      />,
      120,
    ),
  );
  const homeCapLine = homeOut.split("\n").find((l) => l.includes("\u2579\u2580"));
  assert.ok(homeCapLine, "Expected half-block bottom cap line in Home PromptBox");
  assert.equal([...homeCapLine.trimEnd()].length, 75);
});

test("UI regression: Sidebar renders inline progress bars for Quota and Context rows (color & mono)", () => {
  const theme = resolveNamedTheme("tokyonight", "dark", "root");
  const usageGroups = [
    {
      name: "Gemini Models",
      buckets: [
        { id: "gw", name: "weekly", window: "weekly", remainingFraction: 0.88 },
        { id: "g5", name: "5h", window: "5h", remainingFraction: 0.56 },
      ],
    },
    {
      name: "Claude and GPT models",
      buckets: [
        { id: "cw", name: "weekly", window: "weekly", remainingFraction: 0.93 },
        { id: "c5", name: "5h", window: "5h", remainingFraction: 1.0 },
      ],
    },
  ];

  const colorOut = stripAnsi(
    renderToString(
      <Sidebar
        width={38}
        height={24}
        paneMode="sidebar"
        sessionTitle="Bar Test"
        titleShimmerActive={false}
        agyMode="auto"
        modelLabel="Gemini Neon"
        effortLabel="high"
        diffMode="unified"
        transportLabel="acp"
        contextUsed={78_000}
        contextSize={100_000}
        usageGroups={usageGroups}
        usageHistory={[0.88, 0.56, 0.93, 1.0]}
        mcpServers={[]}
        modifiedFiles={[]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput=""
        shellFocused={false}
        shellScrollOffset={0}
        theme={theme}
        accentColor={theme.hue.blue["400"]}
        animations={false}
      />,
      38,
      24,
    ),
  );
  assert.equal(colorOut.includes("\u2588"), true, "Expected filled block bar glyph in color Quota/ctx");
  assert.equal(colorOut.includes("\u2591"), true, "Expected empty shade bar glyph in color Quota/ctx");
  assert.equal(colorOut.includes("weekly"), true, "Expected full 'weekly' label without truncation");
  assert.equal(colorOut.includes("wee~"), false, "Expected 'weekly' not to be clipped to 'wee~'");
  assert.equal(colorOut.includes("5h"), true, "Expected '5h' label");
  assert.equal(colorOut.includes("88%"), true);
  assert.equal(colorOut.includes("56%"), true);
  assert.equal(colorOut.includes("93%"), true);
  assert.equal(colorOut.includes("100%"), true);
  assert.equal(colorOut.includes("(78%)!"), true);
  // Check single-row integrity: Quota header (row 10) -> group (11) -> 2 buckets (12,13) -> group 2 (14) -> 2 buckets (15,16)
  const lines = colorOut.split("\n");
  const quotaIdx = lines.findIndex((l) => l.trim().startsWith("Quota"));
  assert.ok(quotaIdx >= 0);
  assert.equal(lines[quotaIdx + 2].includes("88%"), true);
  assert.equal(lines[quotaIdx + 3].includes("56%"), true);
  assert.equal(lines[quotaIdx + 5].includes("93%"), true);
  assert.equal(lines[quotaIdx + 6].includes("100%"), true);

  const monoOut = renderToString(
    <Sidebar
      width={38}
      height={24}
      paneMode="sidebar"
      sessionTitle="Bar Test"
      titleShimmerActive={false}
      agyMode="auto"
      modelLabel="Gemini Neon"
      effortLabel="high"
      diffMode="unified"
      transportLabel="acp"
      contextUsed={78_000}
      contextSize={100_000}
      usageGroups={usageGroups}
      usageHistory={[0.88, 0.56, 0.93, 1.0]}
      mcpServers={[]}
      modifiedFiles={[]}
      conversations={[]}
      selectedConversationIdx={0}
      shellEntries={[]}
      shellInput=""
      shellFocused={false}
      shellScrollOffset={0}
      theme={theme}
      accentColor={theme.hue.blue["400"]}
      animations={false}
      mono
    />,
    38,
    24,
  );
  const monoStripped = stripAnsi(monoOut);
  assert.equal(monoStripped.includes("#"), true);
  assert.equal(monoStripped.includes("-"), true);
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(monoStripped), false);
});

test("UI regression: PromptBox hover feedback for tab_mode & input area, plus live Home SGR mouse interaction", async () => {
  const theme = resolveNamedTheme("agy-opencode", "dark", "root");
  const prevLevel = chalk.level;
  chalk.level = 3;
  const hexToRgb = (hex: string): [number, number, number] => {
    const clean = hex.replace(/^#/, "");
    return [
      Number.parseInt(clean.slice(0, 2), 16),
      Number.parseInt(clean.slice(2, 4), 16),
      Number.parseInt(clean.slice(4, 6), 16),
    ];
  };
  const fgTrueColor = (hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    return `\x1b[38;2;${r};${g};${b}m`;
  };
  const bgTrueColor = (hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    return `\x1b[48;2;${r};${g};${b}m`;
  };
  const accentAnsi = fgTrueColor(theme.hue.purple["400"]);
  const hoverBgAnsi = bgTrueColor(theme.background.raised.high);
  const baseBgAnsi = bgTrueColor(theme.background.raised.base);

  try {
  // 1. Static render checks for hoveredFooterTarget="tab_mode" and hoveredInput
  const normalPrompt = renderToString(
    <PromptBox
      value=""
      terminalWidth={90}
      accentColor={theme.hue.purple["400"]}
      bgBase={theme.background.base}
      surfaceColor={theme.background.raised.base}
      hoverSurfaceColor={theme.background.raised.high}
      textColor={theme.text.base}
      mutedColor={theme.text.muted}
      modeLabel="plan"
      modelLabel="Gemini Helium"
      effortLabel="low"
      animations={false}
    />,
    90,
  );
  const tabHoverPrompt = renderToString(
    <PromptBox
      value=""
      terminalWidth={90}
      accentColor={theme.hue.purple["400"]}
      bgBase={theme.background.base}
      surfaceColor={theme.background.raised.base}
      hoverSurfaceColor={theme.background.raised.high}
      textColor={theme.text.base}
      mutedColor={theme.text.muted}
      modeLabel="plan"
      modelLabel="Gemini Helium"
      effortLabel="low"
      hoveredFooterTarget={{ kind: "tab_mode" }}
      animations={false}
    />,
    90,
  );
  const inputHoverPrompt = renderToString(
    <PromptBox
      value=""
      terminalWidth={90}
      accentColor={theme.hue.purple["400"]}
      bgBase={theme.background.base}
      surfaceColor={theme.background.raised.base}
      hoverSurfaceColor={theme.background.raised.high}
      textColor={theme.text.base}
      mutedColor={theme.text.muted}
      modeLabel="plan"
      modelLabel="Gemini Helium"
      effortLabel="low"
      hoveredInput
      animations={false}
    />,
    90,
  );
  const monoTabHoverPrompt = renderToString(
    <PromptBox
      value=""
      terminalWidth={90}
      accentColor={theme.hue.purple["400"]}
      bgBase={theme.background.base}
      surfaceColor={theme.background.raised.base}
      hoverSurfaceColor={theme.background.raised.high}
      textColor={theme.text.base}
      mutedColor={theme.text.muted}
      modeLabel="plan"
      modelLabel="Gemini Helium"
      effortLabel="low"
      hoveredFooterTarget={{ kind: "tab_mode" }}
      animations={false}
      mono
    />,
    90,
  );

  assert.equal(tabHoverPrompt.includes(`${accentAnsi}tab mode`), true, "Expected tab mode highlighted in accentColor");
  assert.equal(inputHoverPrompt.includes(hoverBgAnsi), true, "Expected hoveredInput to use hoverSurfaceColor");
  assert.equal(normalPrompt.includes(baseBgAnsi), true, "Expected non-hovered PromptBox to use surfaceColor");
  assert.equal(normalPrompt.includes(hoverBgAnsi), false, "Expected non-hovered PromptBox not to use hoverSurfaceColor");
  assert.equal(monoTabHoverPrompt.includes("\x1b[7m"), true, "Expected mono tab_mode hover to use inverse");
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(stripAnsi(monoTabHoverPrompt)), false);

  // 2. Live Home screen SGR mouse interaction with odd dimensions (119x27)
  const cols = 119;
  const rows = 27;
  const io = createInteractiveStreams(cols, rows);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="hide"
      initialMode="plan"
      initialModel="gemini-helium"
      initialEffort="low"
      initialAnimations={false}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await new Promise((r) => setTimeout(r, 80));

    // Measure exact rendered positions from the live frame output (1-based rows & cols)
    const getFrameLines = () => stripAnsi(io.getAll()).split(/\r?\n/);
    let frameLines = getFrameLines();
    const findLineAndCol = (needle: string): { row: number; col: number } => {
      for (let i = frameLines.length - 1; i >= 0; i--) {
        const idx = frameLines[i].indexOf(needle);
        if (idx >= 0) {
          // Return relative row within the last rendered frame (at most `rows` lines)
          const frameStart = Math.max(0, frameLines.length - rows);
          return { row: i - frameStart + 1, col: idx + 1 };
        }
      }
      return { row: -1, col: -1 };
    };

    const placeholderPos = findLineAndCol("Ask AGY anything");
    const planPos = findLineAndCol("Plan");
    const modelPos = findLineAndCol("gemini-helium");
    const tabModePos = findLineAndCol("tab mode");
    assert.ok(placeholderPos.row > 0, `Could not find placeholder in frame:\n${frameLines.slice(-rows).join("\n")}`);
    assert.ok(planPos.row > 0, "Could not find Plan in Home footer");
    assert.ok(modelPos.row > 0, "Could not find gemini-helium in Home footer");
    assert.ok(tabModePos.row > 0, "Could not find tab mode in Home footer");

    // Hover text box input area -> swaps PromptBox surface from baseBgAnsi to hoverBgAnsi
    // (top SessionTabBar's active `New session` tab still uses baseBgAnsi, so check the PromptBox line itself)
    io.clear();
    io.stdin.write(`\x1b[<35;${placeholderPos.col + 4};${placeholderPos.row}M`);
    await waitFor(() => {
      const rawLines = io.getRaw().split(/\r?\n/);
      const pLine = rawLines.find((l) => stripAnsi(l).includes("Ask AGY anything"));
      return Boolean(pLine && pLine.includes(hoverBgAnsi) && !pLine.includes(baseBgAnsi));
    });

    // Type "hello world", then click between "hello" and "world" (col + 6) and insert "X"
    io.clear();
    io.stdin.write("hello world");
    await waitFor(() => io.getAll().includes("hello world"));
    frameLines = getFrameLines();
    const textPos = findLineAndCol("hello world");
    assert.ok(textPos.row > 0, "Could not find typed text in Home PromptBox");

    io.clear();
    // Click on the 'w' of "world" (offset 6 inside "hello world")
    io.stdin.write(`\x1b[<0;${textPos.col + 6};${textPos.row}M`);
    await new Promise((r) => setTimeout(r, 40));
    io.stdin.write("X");
    await waitFor(() => io.getAll().includes("hello X\u258fworld"));

    // Hover & click `Plan` -> highlights in purple and toggles to `Build`
    io.clear();
    io.stdin.write(`\x1b[<35;${planPos.col};${planPos.row}M`);
    await waitFor(() => io.getRaw().includes(accentAnsi));
    io.clear();
    io.stdin.write(`\x1b[<0;${planPos.col};${planPos.row}M`);
    await waitFor(() => io.getAll().includes("Build"));

    // Hover & click `tab mode` -> highlights in Build's blue accent and toggles back to `Plan`
    io.clear();
    io.stdin.write(`\x1b[<35;${tabModePos.col + 2};${tabModePos.row}M`);
    await waitFor(() => io.getRaw().includes("tab mode") && io.getRaw().includes(`${fgTrueColor(theme.hue.blue["400"])}tab mode`));
    io.clear();
    io.stdin.write(`\x1b[<0;${tabModePos.col + 2};${tabModePos.row}M`);
    await waitFor(() => io.getAll().includes("Plan"));

    // Hover & click `gemini-helium` -> highlights in Plan's purple accent and opens Model Picker modal ("Select Model")
    io.clear();
    const modelPosAfter = findLineAndCol("gemini-helium");
    const targetModelCol = modelPosAfter.col > 0 ? modelPosAfter.col : modelPos.col;
    const targetModelRow = modelPosAfter.row > 0 ? modelPosAfter.row : modelPos.row;
    io.stdin.write(`\x1b[<35;${targetModelCol + 2};${targetModelRow}M`);
    await waitFor(() => io.getRaw().includes(`${fgTrueColor(theme.hue.purple["400"])}gemini-helium`));
    io.clear();
    io.stdin.write(`\x1b[<0;${targetModelCol + 2};${targetModelRow}M`);
    await waitFor(() => io.getAll().includes("Select Model"));
  } finally {
    inst.unmount();
  }
  } finally {
    chalk.level = prevLevel;
  }
});

test("UI FR-10: universal mouse coverage (Toast, BottomBar, Preflight+Sidebar, Modals, FindBar, Queued, Thinking, JumpBottom & Scrollbar)", async () => {
  const cols = 119;
  const rows = 27;
  const theme = resolveNamedTheme("agy-opencode", "dark", "root");
  const prevLevel = chalk.level;
  chalk.level = 3;
  const fgTrueColor = (hex: string) => {
    const clean = hex.replace(/^#/, "");
    return `\x1b[38;2;${Number.parseInt(clean.slice(0, 2), 16)};${Number.parseInt(clean.slice(2, 4), 16)};${Number.parseInt(clean.slice(4, 6), 16)}m`;
  };
  const planAccent = fgTrueColor(theme.hue.purple["400"]);

  const getLatestFrame = (io: ReturnType<typeof createInteractiveStreams>) =>
    io.getLastNonEmpty() || stripAnsi(io.getAll()).split(/\r?\n/).slice(-rows).join("\n");
  const makeFinder = (io: ReturnType<typeof createInteractiveStreams>) => (needle: string) => {
    const src = io.getLastNonEmpty() || stripAnsi(io.getAll());
    const lines = src.replace(/\r?\n$/, "").split(/\r?\n/);
    const frameStart = Math.max(0, lines.length - rows);
    for (let i = lines.length - 1; i >= frameStart; i--) {
      const tail = lines[i].length > cols ? lines[i].slice(-cols) : lines[i];
      const idx = tail.indexOf(needle);
      if (idx >= 0) return { row: i - frameStart + 1, col: idx + 1, line: tail };
    }
    return { row: -1, col: -1, line: "" };
  };

  try {
    // 1. Home screen: Toast dismiss, Bottom status bar (`theme`, `diff`, `git`, `transport`)
    const ioHome = createInteractiveStreams(cols, rows);
    const instHome = render(
      <App
        disableAcp
        disableControlPlane
        initialSidebar="hide"
        initialMode="plan"
        initialThemeName="agy-opencode"
        initialAnimations={false}
        gitStatusProvider={async () => ({ branch: "feat-mouse", dirtyCount: 2 })}
      />,
      {
        stdout: ioHome.stdout as unknown as NodeJS.WriteStream,
        stdin: ioHome.stdin as unknown as NodeJS.ReadStream,
        patchConsole: false,
        exitOnCtrlC: false,
        interactive: true,
      },
    );
    try {
      await waitFor(() => stripAnsi(ioHome.getAll()).includes("feat-mouse"));
      const find = makeFinder(ioHome);

      // Click Toast to dismiss it without triggering anything underneath
      const toastPos = find("Theme: agy-opencode");
      const diffPosInitial = find("unified diff");
      const diffNeedle = diffPosInitial.row > 0 ? "unified diff" : "split diff";
      const dPos = find(diffNeedle);
      const gitPos = find("feat-mouse");
      const initLines = stripAnsi(ioHome.getAll()).split(/\r?\n/);
      const bottomLine = initLines[initLines.length - 1] ?? "";
      const themeCol0 = bottomLine.indexOf("agy-opencode");

      assert.ok(toastPos.row > 0, "Expected startup toast to be visible");
      assert.ok(dPos.row > 0, "Expected diff mode pill on bottom status bar");
      assert.ok(gitPos.row > 0, "Expected git branch pill on bottom status bar");
      assert.ok(themeCol0 >= 0, "Expected theme name on bottom status bar");

      ioHome.clear();
      ioHome.stdin.write(`\x1b[<0;${toastPos.col + 2};${toastPos.row}M`);
      await waitFor(() => {
        const s = stripAnsi(ioHome.getAll());
        return s.includes("Ask AGY anything") && !s.includes("Theme: agy-opencode");
      });

      // Bottom bar: click `git` pill shows git branch toast
      ioHome.clear();
      ioHome.stdin.write(`\x1b[<0;${gitPos.col + 1};${gitPos.row}M`);
      await waitFor(() => stripAnsi(ioHome.getAll()).includes("Branch feat-mouse (2 dirty)"));

      // Bottom bar: click `theme` pill opens Theme Picker modal (before `diff` changes rightText width)
      ioHome.clear();
      ioHome.stdin.write(`\x1b[<0;${themeCol0 + 2};${rows}M`);
      await waitFor(() => stripAnsi(ioHome.getAll()).includes("Themes ("));

      // Close Theme Picker by clicking outside (top-left corner 1,1)
      ioHome.clear();
      ioHome.stdin.write("\x1b[<0;1;1M");
      await waitFor(() => {
        const s = stripAnsi(ioHome.getAll());
        return s.includes("Ask AGY anything") && !s.includes("live preview");
      });

      // Bottom bar: click `diff` to cycle diff view (`auto` -> `split`)
      ioHome.clear();
      ioHome.stdin.write(`\x1b[<0;${dPos.col + 1};${dPos.row}M`);
      await waitFor(() => stripAnsi(ioHome.getAll()).includes("Diff view:"));

      // Open ShortcutsModal via F1, hover `esc / F1` on the title row and click to close
      ioHome.clear();
      ioHome.stdin.write("\x1bOP"); // F1
      await waitFor(() => stripAnsi(ioHome.getAll()).includes("Keyboard & Mouse Shortcuts"));
      const shortcutsTitle = find("Keyboard & Mouse Shortcuts");
      const closeCol0 = shortcutsTitle.line.indexOf("esc / F1");
      assert.ok(
        shortcutsTitle.row > 0 && closeCol0 >= 0,
        "Expected esc / F1 close label on ShortcutsModal title row",
      );
      ioHome.clear();
      ioHome.stdin.write(`\x1b[<35;${closeCol0 + 2};${shortcutsTitle.row}M`);
      await waitFor(() => {
        const raw = ioHome.getRaw();
        return raw.includes(planAccent) && raw.includes("esc / F1");
      });
      ioHome.clear();
      ioHome.stdin.write(`\x1b[<0;${closeCol0 + 2};${shortcutsTitle.row}M`);
      await waitFor(() => {
        const s = stripAnsi(ioHome.getAll());
        return s.includes("Ask AGY anything") && !s.includes("Keyboard & Mouse Shortcuts");
      });
    } finally {
      instHome.unmount();
    }

    // 2. Paste preview modal: click `e expand inline`
    const ioPaste = createInteractiveStreams(cols, rows);
    const instPaste = render(
      <App
        disableAcp
        disableControlPlane
        initialSidebar="hide"
        initialAnimations={false}
      />,
      {
        stdout: ioPaste.stdout as unknown as NodeJS.WriteStream,
        stdin: ioPaste.stdin as unknown as NodeJS.ReadStream,
        patchConsole: false,
        exitOnCtrlC: false,
        interactive: true,
      },
    );
    try {
      await waitFor(() => stripAnsi(ioPaste.getAll()).includes("Ask AGY anything"));
      // Bracketed paste of 5 lines collapses into [Pasted 5 lines] chip
      ioPaste.stdin.write("\x1b[200~line1\nline2\nline3\nline4\nline5\x1b[201~");
      await waitFor(() => stripAnsi(ioPaste.getAll()).includes("[Pasted 5 lines]"));
      const findP = makeFinder(ioPaste);
      const chipPos = findP("[Pasted 5 lines]");
      assert.ok(chipPos.row > 0, "Expected [Pasted 5 lines] chip in PromptBox");

      // Click chip -> opens PreviewModal with `e expand inline`
      ioPaste.clear();
      ioPaste.stdin.write(`\x1b[<0;${chipPos.col + 3};${chipPos.row}M`);
      await waitFor(() => stripAnsi(ioPaste.getAll()).includes("e expand inline"));

      // Click `e expand inline` -> expands paste inline and closes modal
      const expPos = findP("e expand inline");
      assert.ok(expPos.row > 0, "Expected e expand inline footer action");
      ioPaste.clear();
      ioPaste.stdin.write(`\x1b[<0;${expPos.col + 3};${expPos.row}M`);
      await waitFor(() => {
        const s = stripAnsi(ioPaste.getAll());
        return !s.includes("e expand inline") && s.includes("line1") && s.includes("line5");
      });
    } finally {
      instPaste.unmount();
    }

    // 3. Session screen: Preflight+Sidebar Y alignment, Thinking chip/header toggle, Queued pop, Find bar, JumpBottom & Scrollbar
    let releaseTurn: (() => void) | null = null;
    let turnNum = 0;
    const scriptedSession = async (prompt: string, _opts: any, onEvent: any) => {
      turnNum += 1;
      if (turnNum === 1) {
        onEvent({ type: "reasoning_delta", text: "Deep internal chain of thought" });
        const longReply = Array.from({ length: 24 }, (_, i) => `ALPHA_ROW_${i + 1} ${prompt}`).join("\n\n");
        onEvent({ type: "text_delta", text: longReply });
        onEvent({ type: "turn_done" });
      } else {
        onEvent({ type: "text_delta", text: "Hold busy..." });
        await new Promise<void>((res) => {
          releaseTurn = res;
        });
        onEvent({ type: "text_delta", text: "Done busy" });
        onEvent({ type: "turn_done" });
      }
    };

    const ioSess = createInteractiveStreams(cols, rows);
    const instSess = render(
      <App
        disableAcp
        disableControlPlane
        initialSidebar="show"
        initialMode="auto"
        initialAnimations={false}
        fallbackStreamRunner={scriptedSession}
        preflightCheck={async () => ({ available: false, error: "missing agy" })}
      />,
      {
        stdout: ioSess.stdout as unknown as NodeJS.WriteStream,
        stdin: ioSess.stdin as unknown as NodeJS.ReadStream,
        patchConsole: false,
        exitOnCtrlC: false,
        interactive: true,
      },
    );
    try {
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("[dismiss]"));
      const findS = makeFinder(ioSess);

      // Verify Sidebar `agents` tab click works accurately even WITH preflight banner visible (row shifted by +1)
      const agentsTab = findS("agents");
      const infoTab = findS("info");
      const dismissPos = findS("[dismiss]");
      assert.ok(agentsTab.row > 0, "Expected agents tab in Sidebar");
      assert.ok(infoTab.row > 0, "Expected info tab in Sidebar");
      assert.ok(dismissPos.row > 0, "Expected [dismiss] on preflight banner");
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${agentsTab.col + 1};${agentsTab.row}M`);
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("Agent View"));

      // Switch back to `info` tab
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${infoTab.col + 1};${infoTab.row}M`);
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("Quota"));

      // Click preflight `[dismiss]`
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${dismissPos.col + 2};${dismissPos.row}M`);
      await waitFor(() => {
        const s = stripAnsi(ioSess.getAll());
        return s.length > 0 && !s.includes("agy CLI not found on PATH");
      });

      // Send Turn 1 (emits reasoning + 24 lines)
      await typeAndEnter(ioSess.stdin, "SEEKME");
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("ALPHA_ROW_24"));

      // Open Ctrl+F Find bar, search "SEEKME" (matches both user msg and assistant reply -> 2 matches),
      // then click `Enter/n next`, `N prev`, and `Esc close`
      ioSess.stdin.write("\x06"); // Ctrl+F
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("Find:"));
      ioSess.stdin.write("SEEKME");
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("1/2]"));

      const nextBtn = findS("Enter/n next");
      const prevBtn = findS("N prev");
      const closeBtn = findS("Esc close");
      assert.ok(nextBtn.row > 0, "Expected Enter/n next button in Find bar");
      assert.ok(prevBtn.row > 0, "Expected N prev button in Find bar");
      assert.ok(closeBtn.row > 0, "Expected Esc close button in Find bar");
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${nextBtn.col + 2};${nextBtn.row}M`);
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("2/2]"));

      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${prevBtn.col + 1};${prevBtn.row}M`);
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("1/2]"));

      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${closeBtn.col + 2};${closeBtn.row}M`);
      await waitFor(() => {
        const s = stripAnsi(ioSess.getAll());
        return s.length > 0 && !s.includes("Esc close");
      });

      // Scroll to top using mouse wheel up -> click `▸ Thinking · Ctrl+O` to reveal, then click `▾ Thinking` to collapse
      for (let i = 0; i < 20; i++) {
        ioSess.stdin.write("\x1b[<64;10;5M");
        await new Promise((r) => setTimeout(r, 8));
      }
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("Thinking \u00b7 Ctrl+O"));
      const chipThink = findS("Thinking \u00b7 Ctrl+O");
      assert.ok(chipThink.row > 0, "Expected collapsed thinking chip");
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${chipThink.col + 2};${chipThink.row}M`);
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("Deep internal chain of thought"));

      const expandedThink = findS("\u25be Thinking");
      const jumpPos = findS("scrolled -");
      assert.ok(expandedThink.row > 0, "Expected expanded thinking header");
      assert.ok(jumpPos.row > 0, "Expected jump-to-bottom pill while scrolled up");
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${expandedThink.col + 2};${expandedThink.row}M`);
      await waitFor(() => {
        const s = stripAnsi(ioSess.getAll());
        return s.includes("Thinking \u00b7 Ctrl+O") && !s.includes("Deep internal chain of thought");
      });

      // Click jump-to-bottom pill (`[scrolled -...L · PgDn or click to bottom]`)
      await new Promise((r) => setTimeout(r, 30));
      const jumpPosAfter = findS("scrolled -");
      assert.ok(jumpPosAfter.row > 0, "Expected jump-to-bottom pill after collapsing thinking");
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${jumpPosAfter.col + 4};${jumpPosAfter.row}M`);
      await waitFor(() => ioSess.getAll().length > 0 && !getLatestFrame(ioSess).includes("scrolled -"));

      // Scrollbar click at row 6 (below floating toast) & drag down to bottom
      const sessLines = getLatestFrame(ioSess).split(/\r?\n/);
      let sbCol = -1;
      for (let i = 5; i <= Math.min(14, sessLines.length - 1); i++) {
        const tail = sessLines[i].length > cols ? sessLines[i].slice(-cols) : sessLines[i];
        const mainSlice = tail.slice(0, 77);
        const idxBlock = mainSlice.lastIndexOf("\u2588");
        const idxTrack = mainSlice.lastIndexOf("\u2502");
        if (idxBlock >= 0) {
          sbCol = idxBlock + 1;
          break;
        }
        if (idxTrack >= 0) {
          sbCol = idxTrack + 1;
          break;
        }
      }
      assert.ok(sbCol > 0, "Expected vertical scrollbar column in Session transcript");
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${sbCol};6M`);
      await waitFor(() => getLatestFrame(ioSess).includes("scrolled -"));
      const dragEndRow = Math.max(7, jumpPos.row - 1);
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<32;${sbCol};${dragEndRow}M\x1b[<0;${sbCol};${dragEndRow}m`);
      await waitFor(() => ioSess.getAll().length > 0 && !getLatestFrame(ioSess).includes("scrolled -"));

      // Start Turn 2 (stays busy) -> queue a follow-up -> click Queued (1) chip to pop it back
      await typeAndEnter(ioSess.stdin, "BUSY");
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("Hold busy..."));
      await typeAndEnter(ioSess.stdin, "QUEUED_ITEM");
      await waitFor(() => stripAnsi(ioSess.getAll()).includes("Queued (1)"));
      const qPos = findS("Queued (1)");
      assert.ok(qPos.row > 0, "Expected Queued (1) chip");
      ioSess.clear();
      ioSess.stdin.write(`\x1b[<0;${qPos.col + 2};${qPos.row}M`);
      await waitFor(() => {
        const s = stripAnsi(ioSess.getAll());
        return !s.includes("Queued (1)") && s.includes("QUEUED_ITEM");
      });
    } finally {
      if (releaseTurn) (releaseTurn as () => void)();
      instSess.unmount();
    }

    // 4. --mono pure 7-bit ASCII checks for dismissable/hovered ToastNotification & hovered close ModalPicker
    const monoToast = renderToString(
      <ToastNotification
        title="Notice"
        message="Saved theme"
        terminalWidth={60}
        accentColor={theme.hue.blue["400"]}
        surfaceBg={theme.background.raised.high}
        textBase={theme.text.base}
        textMuted={theme.text.muted}
        hovered
        dismissable
        mono
      />,
      60,
    );
    assert.equal(stripAnsi(monoToast).includes("x"), true);
    assert.equal(/[^\t\r\n\x20-\x7e]/.test(stripAnsi(monoToast)), false);

    const monoModal = renderToString(
      <ModalPicker
        inline
        title="Themes"
        query=""
        options={[{ id: "a", label: "agy-opencode" }]}
        selectedIndex={0}
        terminalWidth={80}
        terminalHeight={24}
        dialogTheme={theme}
        accentColor={theme.hue.blue["400"]}
        closeHovered
        mono
      />,
      80,
      24,
    );
    assert.equal(monoModal.includes("\x1b[7m"), true, "Expected inverse highlight on mono close hover");
    assert.equal(/[^\t\r\n\x20-\x7e]/.test(stripAnsi(monoModal)), false);
  } finally {
    chalk.level = prevLevel;
  }
});

test("UI regression: PromptBox stays rock-steady during rapid thinking & streaming (no twitch, BMP spinner on win32)", async () => {
  const cols = 120;
  const rows = 28;
  const prevEnv = process.env.AGYUI_OCTANT_SPINNER;
  delete process.env.AGYUI_OCTANT_SPINNER;

  // Track exact number of rendered frames emitted during the hidden-reasoning burst
  const io = createInteractiveStreams(cols, rows);
  let frameDuringHiddenReasoning = 0;
  let inHiddenBurst = false;
  const origWrite = io.stdout.write;
  io.stdout.write = (chunk: string | Uint8Array, ...rest: unknown[]) => {
    const s = String(chunk);
    if (inHiddenBurst && s.includes("\u2579\u2580")) {
      frameDuringHiddenReasoning += 1;
    }
    return (origWrite as (...a: unknown[]) => boolean).call(io.stdout, chunk, ...rest);
  };

  let releaseThinking: (() => void) | null = null;
  let finishAnswer: (() => void) | null = null;
  const scriptedRunner = async (_prompt: string, _opts: any, onEvent: any) => {
    for (let i = 1; i <= 30; i++) {
      onEvent({
        type: "reasoning_delta",
        text: `HiddenThought_${i} verifying layout invariants and avoiding redraw storms. `,
      });
      await new Promise((r) => setTimeout(r, 4));
    }
    await new Promise<void>((res) => {
      releaseThinking = res;
    });
    for (let i = 1; i <= 20; i++) {
      onEvent({ type: "text_delta", text: `Reply token ${i}. ` });
      await new Promise((r) => setTimeout(r, 6));
    }
    await new Promise<void>((res) => {
      finishAnswer = res;
    });
    onEvent({ type: "turn_done" });
  };

  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="auto"
      initialShowThinking={false}
      initialAnimations
      fallbackStreamRunner={scriptedRunner}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
      incrementalRendering: true,
    },
  );
  try {
    await waitFor(() => stripAnsi(io.getAll()).includes("Ask AGY anything"));
    io.clear();
    inHiddenBurst = true;
    await typeAndEnter(io.stdin, "THINKTEST");
    await waitFor(() => stripAnsi(io.getAll()).includes("Thinking \u00b7 Ctrl+O"));
    await waitFor(() => releaseThinking !== null);
    inHiddenBurst = false;

    // Hidden reasoning of 30 rapid deltas must NOT cause 30 PromptBox redraws
    assert.equal(
      frameDuringHiddenReasoning < 15,
      true,
      `Expected hidden reasoning burst to avoid redraw storm, got ${frameDuringHiddenReasoning} frames`,
    );

    // On win32 without AGYUI_OCTANT_SPINNER=1, spinner must not emit astral octants (U+1FBE6 / U+1FBE7)
    if (process.platform === "win32") {
      const rawBurst = io.getRaw();
      assert.equal(rawBurst.includes("\u{1FBE6}"), false, "Unexpected astral U+1FBE6 on win32");
      assert.equal(rawBurst.includes("\u{1FBE7}"), false, "Unexpected astral U+1FBE7 on win32");
    }

    // Pressing Ctrl+O while thinking is still buffered must reveal the full accumulated reasoning immediately
    io.clear();
    io.stdin.write("\x0f");
    await waitFor(() => stripAnsi(io.getAll()).includes("HiddenThought_30"));

    // Release assistant answer streaming and verify zero PromptBox cap-row / width twitching
    io.clear();
    (releaseThinking as (() => void) | null)?.();
    await waitFor(() => finishAnswer !== null);
    (finishAnswer as (() => void) | null)?.();
    await waitFor(() => stripAnsi(io.getAll()).includes("Reply token 20."));

    const allLines = stripAnsi(io.getAll()).split(/\r?\n/);
    const capWidths = new Set<number>();
    for (const l of allLines) {
      const m = l.match(/\u2579\u2580+/);
      if (m) capWidths.add([...m[0]].length);
      assert.equal(
        [...l].length <= cols * 2,
        true,
        `Unexpected oversized line during thinking stream: len=${[...l].length}`,
      );
    }
    assert.equal(capWidths.size <= 1, true, `Expected invariant PromptBox cap width, got ${[...capWidths]}`);
  } finally {
    (releaseThinking as (() => void) | null)?.();
    (finishAnswer as (() => void) | null)?.();
    inst.unmount();
    if (prevEnv === undefined) delete process.env.AGYUI_OCTANT_SPINNER;
    else process.env.AGYUI_OCTANT_SPINNER = prevEnv;
  }
});

test("UI MCP modal: Sidebar click opens MCP list, Space/click toggles connect/disconnect, filter & mono ASCII", async () => {
  const cols = 110;
  const rows = 26;
  const theme = resolveNamedTheme("agy-opencode", "dark", "root");
  let serverState = [
    { name: "rea", type: "stdio", status: "enabled", command: "npx -y rea-agents@6.5.0 mcp" },
    { name: "openpencil", type: "stdio", status: "disabled", command: "openpencil-mcp" },
  ];
  const toggleCalls: Array<{ name: string; enable: boolean }> = [];

  const io = createInteractiveStreams(cols, rows);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="show"
      initialAnimations={false}
      mcpListProvider={async () => serverState.map((s) => ({ ...s }))}
      mcpToggleProvider={async (name, enable) => {
        toggleCalls.push({ name, enable });
        serverState = serverState.map((s) =>
          s.name === name ? { ...s, status: enable ? "enabled" : "disabled" } : s,
        );
        return { ok: true };
      }}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );

  const getLatest = () => stripAnsi(io.getAll()).split(/\r?\n/).slice(-rows).join("\n");
  const findPos = (needle: string) => {
    const lines = getLatest().split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) {
      const tail = lines[i].length > cols ? lines[i].slice(-cols) : lines[i];
      const idx = tail.indexOf(needle);
      if (idx >= 0) return { row: i + 1, col: idx + 1 };
    }
    return { row: -1, col: -1 };
  };

  try {
    // 1. Sidebar displays MCP (2), rea (Connected), openpencil (Disabled)
    await waitFor(() => getLatest().includes("MCP (2)") && getLatest().includes("Connected") && getLatest().includes("Disabled"));
    const mcpHeader = findPos("MCP (2)");
    assert.ok(mcpHeader.row > 0, "Expected MCP (2) header in Sidebar");

    // 2. Clicking MCP (2) opens MCP Servers modal
    io.clear();
    io.stdin.write(`\x1b[<0;${mcpHeader.col + 1};${mcpHeader.row}M`);
    await waitFor(() => {
      const s = getLatest();
      return (
        s.includes("MCP Servers") &&
        s.includes("Search MCP servers") &&
        s.includes("Connected \u2713") &&
        s.includes("Disabled \u00d7") &&
        s.includes("1/2 connected") &&
        s.includes("disconnect space")
      );
    });

    // 3. Space toggles selected `rea` -> Disabled × (keeps modal open!)
    io.clear();
    io.stdin.write(" ");
    await waitFor(() => {
      const s = getLatest();
      return (
        s.includes("MCP Servers") &&
        s.includes("0/2 connected") &&
        s.includes("connect space")
      );
    });
    assert.deepEqual(toggleCalls[0], { name: "rea", enable: false });

    // 4. Filter by "open" -> shows only openpencil inside modal; click row to connect it
    io.clear();
    io.stdin.write("open");
    await waitFor(() => {
      const s = getLatest();
      const hasReaModalRow = s.split(/\r?\n/).some((line) => /\b(\u2503|\u203a| )\s+rea\s+Disabled\s*\u00d7/.test(line));
      return s.includes("> open") && s.includes("openpencil") && !hasReaModalRow;
    });
    const openLineIdx = getLatest()
      .split(/\r?\n/)
      .findIndex((l) => l.includes("openpencil") && l.includes("Disabled \u00d7"));
    const openCol0 =
      openLineIdx >= 0 ? getLatest().split(/\r?\n/)[openLineIdx].indexOf("openpencil") : -1;
    const openPos = { row: openLineIdx + 1, col: openCol0 + 1 };
    assert.ok(openPos.row > 0 && openPos.col > 0, "Expected openpencil row inside MCP modal");
    io.clear();
    io.stdin.write(`\x1b[<0;${openPos.col + 2};${openPos.row}M`);
    await waitFor(() => {
      const s = getLatest();
      return s.includes("1/2 connected") && s.includes("Connected \u2713") && s.includes("disconnect space");
    });
    assert.deepEqual(toggleCalls[1], { name: "openpencil", enable: true });

    // 5. Clicking outside closes modal cleanly
    io.clear();
    io.stdin.write("\x1b[<0;1;1M");
    await waitFor(() => io.getAll().length > 0 && !getLatest().includes("Search MCP servers"));
  } finally {
    inst.unmount();
  }

  // 6. --mono pure 7-bit ASCII check on MCP ModalPicker + Sidebar MCP rows
  const monoMcpModal = renderToString(
    <ModalPicker
      inline
      title="MCP Servers"
      filterPlaceholder="Search MCP servers"
      activeAccentBar
      query=""
      options={[
        { id: "rea", label: "rea", detail: "Connected [ok]" },
        { id: "openpencil", label: "openpencil", detail: "Disabled [x]" },
      ]}
      selectedIndex={0}
      footerLeft="1/2 connected"
      footerRight="disconnect space"
      terminalWidth={80}
      terminalHeight={24}
      dialogTheme={theme}
      accentColor={theme.hue.blue["400"]}
      mono
    />,
    80,
    24,
  );
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(stripAnsi(monoMcpModal)), false);
  assert.equal(stripAnsi(monoMcpModal).includes("| rea"), true);

  const monoSidebar = renderToString(
    <Sidebar
      width={38}
      height={24}
      paneMode="sidebar"
      sessionTitle="MCP Mono"
      titleShimmerActive={false}
      agyMode="auto"
      modelLabel="Gemini Neon"
      effortLabel="high"
      diffMode="unified"
      transportLabel="acp"
      contextUsed={0}
      contextSize={0}
      usageGroups={[]}
      usageHistory={[]}
      mcpServers={serverState}
      modifiedFiles={[]}
      conversations={[]}
      selectedConversationIdx={0}
      shellEntries={[]}
      shellInput=""
      shellFocused={false}
      shellScrollOffset={0}
      theme={theme}
      accentColor={theme.hue.blue["400"]}
      animations={false}
      mono
    />,
    38,
    24,
  );
  const monoSidebarPlain = stripAnsi(monoSidebar);
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(monoSidebarPlain), false);
  assert.equal(monoSidebarPlain.includes("Connected"), true);
  assert.equal(monoSidebarPlain.includes("Disabled"), true);
});

test("UI Plan & Build: Tab toggle, assistant mode footer, clickable handoff bar & /plan /build commands", async () => {
  const cols = 100;
  const rows = 26;
  const recordedTurns: Array<{ prompt: string; mode?: string }> = [];
  const runner = async (prompt: string, opts: any, onEvent: any) => {
    recordedTurns.push({ prompt, mode: opts.mode });
    onEvent({
      type: "text_delta",
      text: opts.mode === "plan" ? "Step 1: Add auth\nStep 2: Add tests" : "Implemented auth and tests.",
    });
    onEvent({ type: "turn_done" });
  };

  const io = createInteractiveStreams(cols, rows);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="hide"
      initialMode="auto"
      initialModel="gemini-4-neon"
      initialEffort="high"
      initialAnimations={false}
      fallbackStreamRunner={runner}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );

  const getLatest = () => stripAnsi(io.getAll()).split(/\r?\n/).slice(-rows).join("\n");
  const findPos = (needle: string) => {
    const lines = getLatest().split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) {
      const tail = lines[i].length > cols ? lines[i].slice(-cols) : lines[i];
      const idx = tail.indexOf(needle);
      if (idx >= 0) return { row: i + 1, col: idx + 1 };
    }
    return { row: -1, col: -1 };
  };

  try {
    // 1. Starts in Build (`auto`), Tab switches to Plan
    await waitFor(() => getLatest().includes("Build"));
    io.clear();
    io.stdin.write("\t");
    await waitFor(() => getLatest().includes("Plan"));

    // 2. Submit prompt in Plan mode -> assistant response shows `Plan · gemini-4-neon` footer + Plan handoff bar
    await typeAndEnter(io.stdin, "create auth plan");
    await waitFor(() => {
      const s = getLatest();
      return (
        s.includes("Step 1: Add auth") &&
        s.includes("Plan \u00b7 gemini-4-neon") &&
        s.includes("Plan ready") &&
        s.includes("[Build & Execute]") &&
        s.includes("[Dismiss]")
      );
    });
    assert.deepEqual(recordedTurns[0], { prompt: "create auth plan", mode: "plan" });

    // 3. Click `[Build & Execute]` -> switches to Build, hides handoff bar, and executes plan in `auto` (Build) mode
    const buildBtn = findPos("[Build & Execute]");
    assert.ok(buildBtn.row > 0, "Expected [Build & Execute] button on handoff bar");
    io.clear();
    io.stdin.write(`\x1b[<0;${buildBtn.col + 3};${buildBtn.row}M`);
    await waitFor(() => {
      const s = getLatest();
      return (
        s.includes("Implemented auth and tests.") &&
        s.includes("Build \u00b7 gemini-4-neon") &&
        !s.includes("[Build & Execute]")
      );
    });
    assert.deepEqual(recordedTurns[1], {
      prompt: "Proceed to implement the plan above.",
      mode: "auto",
    });

    // 4. `/plan design api` switches to Plan and runs immediately, then clicking `[Dismiss]` hides the handoff bar
    await typeAndEnter(io.stdin, "/plan design api");
    await waitFor(() => getLatest().includes("Plan ready") && getLatest().includes("[Dismiss]"));
    assert.deepEqual(recordedTurns[2], { prompt: "design api", mode: "plan" });
    const dismissBtn = findPos("[Dismiss]");
    assert.ok(dismissBtn.row > 0, "Expected [Dismiss] button on handoff bar");
    io.clear();
    io.stdin.write(`\x1b[<0;${dismissBtn.col + 2};${dismissBtn.row}M`);
    await waitFor(() => io.getAll().length > 0 && !getLatest().includes("[Build & Execute]"));

    // 5. `/mode accept-edits` stays supported, and Tab toggles cleanly to Plan
    await typeAndEnter(io.stdin, "/mode accept-edits");
    await waitFor(() => getLatest().includes("accept-edits"));
    io.clear();
    io.stdin.write("\t");
    await waitFor(() => getLatest().includes("Mode switched: Plan"));
  } finally {
    inst.unmount();
  }
});

test("UI regression & PRD compliance: Ctrl+F click autocomplete recovery, Find paste, ModalPicker scroll after hover, short-terminal PreviewModal, live thinking chip click, hover toast queue & Math/Mermaid mono", async () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");

  // 1. Static MarkdownView Math & Mermaid + Sidebar --mono ASCII safety
  const richMd = [
    "Inline $\\alpha + \\beta = x^2$ and cost $5.",
    "",
    "$$",
    "\\frac{\\pi}{2} \\ge \\sqrt{x^2 + 1}",
    "$$",
    "",
    "```mermaid",
    "flowchart LR",
    "A[Input] --> B[Output]",
    "```",
  ].join("\n");
  const richColor = stripAnsi(
    renderToString(
      <MarkdownView content={richMd} maxWidth={70} theme={darkTheme} mono={false} />,
      70,
      24,
    ),
  );
  assert.equal(richColor.includes("\u03b1 + \u03b2 = x\u00b2"), true);
  assert.equal(richColor.includes("$5"), true);
  assert.equal(richColor.includes("(\u03c0)/(2) \u2265 \u221a(x\u00b2 + 1)"), true);
  assert.equal(richColor.includes("[Input] \u2500\u25b8 [Output]"), true);
  assert.equal(richColor.includes("[#1 copy]"), true);

  const richMono = stripAnsi(
    renderToString(
      <MarkdownView content={richMd} maxWidth={70} theme={darkTheme} mono />,
      70,
      24,
    ),
  );
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(richMono), false);
  assert.equal(richMono.includes("[Input] --> [Output]"), true);

  const monoSidebar = stripAnsi(
    renderToString(
      <Sidebar
        width={42}
        height={24}
        paneMode="sidebar"
        sessionTitle="Session — Test"
        titleShimmerActive={false}
        agyMode="Build"
        modelLabel="Gemini — Pro"
        effortLabel="high"
        diffMode="unified"
        transportLabel="acp · v1.6.4"
        contextUsed={1000}
        contextSize={10000}
        usageGroups={[
          {
            name: "Models · Tier",
            buckets: [{ id: "b1", name: "5h · win", window: "5h\u00b7win", remainingFraction: 0.7 }],
          },
        ]}
        usageHistory={[0.7, 0.8]}
        mcpServers={[{ name: "obs—vault", type: "stdio", status: "enabled", command: "obs" }]}
        modifiedFiles={[{ path: "src/App.tsx", additions: 12, deletions: 3 }]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput="echo \u2014hi"
        shellFocused={false}
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        animations={false}
        mono
      />,
      42,
      24,
    ),
  );
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(monoSidebar), false, "Sidebar --mono must emit pure 7-bit ASCII");
  assert.equal(monoSidebar.includes("+12 -3"), true, "Modified file additions/deletions must be grouped together");

  // 2. Short-terminal (100x24) interactive test:
  //    - Ctrl+F paste -> FindBar
  //    - Clicking PromptBox after Ctrl+F closes FindBar AND keeps `/` autocomplete working
  //    - Hovering ModalPicker item 0 then arrowing down 14 times scrolls selection into view (not frozen!)
  //    - Hovering Toast + triggering a second notice queues it (+1 more) and click advances to it
  const cols = 100;
  const rows = 24;
  let releaseThinking: (() => void) | null = null;
  const scripted = async (_prompt: string, _opts: any, onEvent: any) => {
    onEvent({ type: "reasoning_delta", text: "LIVE_SECRET_REASONING_TOKEN" });
    await new Promise<void>((res) => {
      releaseThinking = res;
    });
    onEvent({ type: "text_delta", text: "Done." });
    onEvent({ type: "turn_done" });
  };
  const io = createInteractiveStreams(cols, rows);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="hide"
      initialAnimations={false}
      fallbackStreamRunner={scripted}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  const findPos = (needle: string) => {
    const lines = stripAnsi(io.getAll()).split(/\r?\n/);
    const frameStart = Math.max(0, lines.length - rows);
    for (let i = lines.length - 1; i >= frameStart; i--) {
      const tail = lines[i].length > cols ? lines[i].slice(-cols) : lines[i];
      const idx = tail.indexOf(needle);
      if (idx >= 0) return { row: i - frameStart + 1, col: idx + 1, line: tail };
    }
    return { row: -1, col: -1, line: "" };
  };
  const getLatest = () => stripAnsi(io.getAll()).split(/\r?\n/).slice(-rows).join("\n");

  try {
    await waitFor(() => getLatest().includes("Ask AGY anything"));

    // 2a. Hover ToastNotification -> trigger /diff notice while hovered -> shows `+1 more` -> click advances
    const toastPos = findPos("Theme: agy-opencode");
    assert.ok(toastPos.row > 0, "Expected startup toast");
    io.stdin.write(`\x1b[<35;${toastPos.col + 2};${toastPos.row}M`); // hover toast
    await new Promise((r) => setTimeout(r, 30));
    io.stdin.write("\t"); // Tab switches mode -> fires notice while toast is hovered
    await waitFor(() => getLatest().includes("+1 more"));
    io.clear();
    io.stdin.write(`\x1b[<0;${toastPos.col + 2};${toastPos.row}M`); // click dismiss -> advances to queued toast
    await waitFor(() => getLatest().includes("Mode switched: Plan"));
    // Dismiss second toast cleanly
    const toast2 = findPos("Mode switched: Plan");
    if (toast2.row > 0) {
      io.stdin.write(`\x1b[<0;${toast2.col + 2};${toast2.row}M`);
      await new Promise((r) => setTimeout(r, 30));
    }

    // 2b. Open /theme on 24-row terminal -> hover option 0 -> arrow Down 14 times -> must scroll past first page
    await typeAndEnter(io.stdin, "/theme");
    await waitFor(() => getLatest().includes("Themes (") && getLatest().includes("agy-opencode"));
    const firstOpt = findPos("agy-opencode");
    assert.ok(firstOpt.row > 0, "Expected agy-opencode option in theme picker");
    io.stdin.write(`\x1b[<35;${firstOpt.col + 1};${firstOpt.row}M`); // hover locks modalWindowStart=0
    await new Promise((r) => setTimeout(r, 30));
    for (let i = 0; i < 14; i++) {
      io.stdin.write("\x1b[B"); // Down arrow
    }
    await waitFor(() => getLatest().includes("Current: github") || getLatest().includes("Current: gruvbox") || getLatest().includes("Current: flexoki"));
    // Selected theme from page 2 must be visibly rendered in the options list (not stuck showing items 0..4)
    const afterDown = getLatest();
    assert.equal(
      afterDown.includes("gruvbox") || afterDown.includes("github") || afterDown.includes("flexoki"),
      true,
      "Keyboard Down arrow after mouse hover must scroll ModalPicker window",
    );
    io.stdin.write("\x1b"); // Esc closes /theme
    await waitFor(() => getLatest().includes("Ask AGY anything"));

    // 2c. Open 25-line paste chip PreviewModal on 24-row terminal -> `e expand inline` stays visible & clickable!
    const bigPaste = Array.from({ length: 25 }, (_, i) => `P_LINE_${i + 1}`).join("\n");
    io.stdin.write(`\x1b[200~${bigPaste}\x1b[201~`);
    await waitFor(() => getLatest().includes("[Pasted 25 lines]"));
    const chipPos = findPos("[Pasted 25 lines]");
    assert.ok(chipPos.row > 0, "Expected [Pasted 25 lines] chip");
    io.clear();
    io.stdin.write(`\x1b[<0;${chipPos.col + 3};${chipPos.row}M`);
    await waitFor(() => getLatest().includes("e expand inline"));
    const expBtn = findPos("e expand inline");
    assert.ok(expBtn.row > 0 && expBtn.row <= rows, "Expected e expand inline visible inside 24-row terminal");
    io.stdin.write("\x1b"); // close preview
    await waitFor(() => !getLatest().includes("e expand inline"));
    io.stdin.write("\x15"); // Ctrl+U clear prompt
    await waitFor(() => getLatest().includes("Ask AGY anything"));

    // 2d. Start a turn with live streaming reasoning -> click LIVE thinking chip to reveal reasoning!
    await typeAndEnter(io.stdin, "hello");
    await waitFor(() => getLatest().includes("Thinking \u00b7 Ctrl+O"));
    const liveChip = findPos("Thinking \u00b7 Ctrl+O");
    assert.ok(liveChip.row > 0, "Expected live streaming thinking chip");
    io.clear();
    io.stdin.write(`\x1b[<0;${liveChip.col + 2};${liveChip.row}M`);
    await waitFor(() => getLatest().includes("LIVE_SECRET_REASONING_TOKEN"));
    if (releaseThinking) (releaseThinking as () => void)();
    await waitFor(() => getLatest().includes("Done."));

    // 2e. Ctrl+F paste goes into FindBar, then clicking PromptBox closes FindBar AND keeps `/` autocomplete working!
    io.stdin.write("\x06"); // Ctrl+F
    await waitFor(() => getLatest().includes("Find:"));
    io.stdin.write("\x1b[200~Done\x1b[201~");
    await waitFor(() => getLatest().includes("Find: Done"));

    const promptRow = findPos("Ask AGY anything");
    assert.ok(promptRow.row > 0, "Expected PromptBox placeholder in Session");
    io.clear();
    io.stdin.write(`\x1b[<0;${promptRow.col + 2};${promptRow.row}M`);
    await waitFor(() => io.getAll().length > 0 && !getLatest().includes("Find: Done"));

    // Typing `/` MUST open Slash Commands autocomplete (proves findInputFocused was cleanly cleared!)
    io.clear();
    io.stdin.write("/mo");
    await waitFor(() => getLatest().includes("Slash Commands") && getLatest().includes("/model"));
  } finally {
    if (releaseThinking) (releaseThinking as () => void)();
    inst.unmount();
  }
});

test("UI regression (round 2): Home Ctrl+F never freezes input, blockquote highlight stays single-line, narrow ModalPicker clicks stay aligned, emoji Backspace & runtime /mini alt-screen", async () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");

  // 1. MarkdownView blockquote Ctrl+F highlight stays on 1 line (not stacked vertically into 3!)
  const bqOut = stripAnsi(
    renderToString(
      <MarkdownView
        content="> hello world foo"
        maxWidth={60}
        theme={darkTheme}
        highlightQuery="world"
      />,
      60,
      10,
    ),
  );
  const nonEmptyBqLines = bqOut.split(/\r?\n/).filter((l) => l.trim().length > 0);
  assert.equal(nonEmptyBqLines.length, 1, `Blockquote highlight must stay 1 line, got:\n${bqOut}`);
  assert.equal(nonEmptyBqLines[0].includes("hello world foo"), true);

  // 2. Interactive test at narrow 44x24:
  //    - Home Ctrl+F shows notice and NEVER freezes typing in Home PromptBox
  //    - Narrow /theme subtitle stays 1 line so clicking option row 2 selects option index 1 (dracula/aura/etc., not off-by-1!)
  //    - Emoji backspace in ModalPicker leaves zero lone surrogates
  //    - Runtime /mini emits `\x1b[?1049l` to restore native scrollback
  const cols = 44;
  const rows = 24;
  const io = createInteractiveStreams(cols, rows);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="hide"
      initialAnimations={false}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  const getLatest = () => stripAnsi(io.getAll()).split(/\r?\n/).slice(-rows).join("\n");
  const findPos = (needle: string) => {
    const lines = stripAnsi(io.getAll()).split(/\r?\n/);
    const frameStart = Math.max(0, lines.length - rows);
    for (let i = lines.length - 1; i >= frameStart; i--) {
      const tail = lines[i].length > cols ? lines[i].slice(-cols) : lines[i];
      const idx = tail.indexOf(needle);
      if (idx >= 0) return { row: i - frameStart + 1, col: idx + 1, line: tail };
    }
    return { row: -1, col: -1, line: "" };
  };

  try {
    await waitFor(() => getLatest().includes("Ask AGY anything"));

    // 2a. Ctrl+F on Home screen shows helpful notice and keeps Home PromptBox responsive!
    io.clear();
    io.stdin.write("\x06"); // Ctrl+F
    await waitFor(() => getLatest().includes("No messages to search yet"));
    io.stdin.write("ok");
    await waitFor(() => getLatest().includes("ok"));
    io.stdin.write("\x15"); // Ctrl+U clear
    await waitFor(() => getLatest().includes("Ask AGY anything"));

    // 2b. Narrow 44-col /theme modal: subtitle truncates to 1 line, clicking `opencode-classic` selects it accurately
    await typeAndEnter(io.stdin, "/theme");
    await waitFor(() => getLatest().includes("Themes (") && getLatest().includes("opencode-classic"));
    // Emoji backspace in filter query must cleanly remove the whole code point without leaving a lone surrogate
    io.stdin.write("x\u{1F680}");
    await waitFor(() => getLatest().includes("> x\u{1F680}"));
    io.stdin.write("\x7f"); // Backspace removes 🚀 cleanly
    io.stdin.write("\x7f"); // Backspace removes x
    await waitFor(() => getLatest().includes("opencode-classic"));
    const opt2 = findPos("opencode-classic");
    assert.ok(opt2.row > 0, "Expected opencode-classic visible in 44-col /theme modal");
    io.clear();
    io.stdin.write(`\x1b[<0;${opt2.col + 1};${opt2.row}M`);
    await waitFor(() => getLatest().includes("Theme: opencode-classic"));

    // 2c. Runtime `/mini` emits `\x1b[?1049l` to exit alt-screen so native scrollback works
    io.clear();
    await typeAndEnter(io.stdin, "/mini");
    await waitFor(() => io.getRaw().includes("\x1b[?1049l") && io.getAll().includes("agy mini"));
  } finally {
    inst.unmount();
  }
});

test("UI regression (round 3): Sidebar UTF-16 emoji padding & height clipping, narrow App (<29 cols) zero overflow, FR-09 wiring & /agents /plugins /server /doctor & synchronous cleanup", async () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");

  // 1. Sidebar display-width padding (`padRightCols`) keeps hovered emoji (2-col) & astral (1-col) rows exact-width
  const emojiSidebarOut = stripAnsi(
    renderToString(
      <Sidebar
        width={34}
        height={24}
        paneMode="sidebar"
        sessionTitle={"\u{1F680} Deploy"}
        titleShimmerActive={false}
        agyMode="Build"
        modelLabel="Gemini Neon"
        effortLabel="high"
        diffMode="unified"
        transportLabel="acp"
        contextUsed={0}
        contextSize={0}
        usageGroups={[]}
        usageHistory={[0.5]}
        mcpServers={[]}
        modifiedFiles={[]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput=""
        shellFocused={false}
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        hoveredTarget={{ kind: "title" }}
        animations={false}
      />,
      34,
      24,
    ),
  );
  const titleLine = emojiSidebarOut.split(/\r?\n/).find((l) => l.includes("\u{1F680} Deploy") && l.includes("sessions"));
  assert.ok(titleLine, `Expected hovered emoji title row with intact 'sessions', got:\n${emojiSidebarOut}`);
  // `🚀` occupies 2 terminal cells + 7 (` Deploy`) + 13 spaces + 8 (`sessions`) = 30 cells (= 29 code points)
  const trimmedTitle = titleLine!.trim();
  assert.equal([...trimmedTitle].length, 29, `Expected 29 code points (30 display cells with 2-col emoji), got ${[...trimmedTitle].length}: "${trimmedTitle}"`);

  // Also test 1-cell astral Unicode (U+1D465 `𝑥`: UTF-16 length 2, display width 1) to verify no UTF-16 padEnd drift
  const astralSidebarOut = stripAnsi(
    renderToString(
      <Sidebar
        width={34}
        height={24}
        paneMode="sidebar"
        sessionTitle={"\u{1D465} Deploy"}
        titleShimmerActive={false}
        agyMode="Build"
        modelLabel="Gemini Neon"
        effortLabel="high"
        diffMode="unified"
        transportLabel="acp"
        contextUsed={0}
        contextSize={0}
        usageGroups={[]}
        usageHistory={[0.5]}
        mcpServers={[]}
        modifiedFiles={[]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput=""
        shellFocused={false}
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        hoveredTarget={{ kind: "title" }}
        animations={false}
      />,
      34,
      24,
    ),
  );
  const astralLine = astralSidebarOut.split(/\r?\n/).find((l) => l.includes("\u{1D465} Deploy") && l.includes("sessions"));
  assert.ok(astralLine, `Expected hovered astral title row with 'sessions', got:\n${astralSidebarOut}`);
  assert.equal([...astralLine!.trim()].length, 30, `Expected 30 code points for 1-col astral char (no UTF-16 drift)`);

  // 2. Sidebar enforces `height={height} overflow="hidden"` so short terminals never overflow vertically
  const shortSidebarOut = stripAnsi(
    renderToString(
      <Sidebar
        width={42}
        height={10}
        paneMode="sidebar"
        sessionTitle="Short Terminal"
        titleShimmerActive={false}
        agyMode="Build"
        modelLabel="Gemini Neon"
        effortLabel="high"
        diffMode="unified"
        transportLabel="acp"
        contextUsed={5000}
        contextSize={100000}
        usageGroups={[
          {
            name: "Gemini Models",
            buckets: [
              { id: "d", name: "Daily", window: "daily", remainingFraction: 0.7 },
              { id: "w", name: "Weekly", window: "weekly", remainingFraction: 0.4 },
            ],
          },
        ]}
        usageHistory={[0.7, 0.5]}
        mcpServers={[
          { name: "alpha", type: "stdio", status: "enabled", command: "alpha" },
          { name: "beta", type: "stdio", status: "disabled", command: "beta" },
        ]}
        modifiedFiles={[{ path: "src/App.tsx", additions: 5, deletions: 1 }]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput=""
        shellFocused={false}
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        animations={false}
      />,
      42,
      10,
    ),
  );
  const shortLines = shortSidebarOut.replace(/\r?\n$/, "").split(/\r?\n/);
  assert.equal(shortLines.length <= 10, true, `Expected Sidebar height <= 10 rows, got ${shortLines.length}`);

  // 3. Narrow App (< 29 cols) with visible Sidebar must never overflow horizontally (`mainWidth + sidebarWidth <= cols`)
  for (const narrowCols of [20, 24, 28]) {
    const narrowAppOut = stripAnsi(
      renderToString(
        <App
          disableAcp
          disableControlPlane
          initialSidebar="show"
          initialAnimations={false}
        />,
        narrowCols,
        14,
      ),
    );
    for (const line of narrowAppOut.split(/\r?\n/)) {
      assert.equal(
        [...line].length <= narrowCols,
        true,
        `Horizontal overflow at cols=${narrowCols}: len=${[...line].length}, line="${line}"`,
      );
    }
  }

  // 4. FR-09 end-to-end wiring: session flags reach fallbackStreamRunner & /agents /plugins /server /doctor work live
  const capturedOpts: AgySessionOptions[] = [];
  const io = createInteractiveStreams(100, 30);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="hide"
      initialAnimations={false}
      agent="architect"
      addDirs={["/repo/extra-a", "/repo/extra-b"]}
      project="proj-alpha"
      serverMode="attach"
      resumeConversationId="conv-99"
      preflightCheck={async () => ({ available: true, version: "1.6.4" })}
      agentsProvider={async () => [{ name: "architect", description: "System designer", source: "workspace" }]}
      pluginsProvider={async () => [
        { name: "agy-fast", enabled: true, version: "0.4.1", components: "1 rule, 1 MCP server" },
        { name: "superpowers", enabled: false, version: "7.0.2" },
      ]}
      serverStatusProvider={async () => ({
        status: "running",
        rawStatus: "running",
        pid: 4321,
        activeTurns: 2,
        skew: "none",
      })}
      fallbackStreamRunner={async (_prompt, opts, onEvent) => {
        capturedOpts.push(opts);
        onEvent({ type: "text_delta", text: "ok-wired" });
        onEvent({ type: "turn_done" });
      }}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );

  try {
    await waitFor(() => stripAnsi(io.getAll()).includes("Ask AGY anything"));

    // 4a. Submit prompt -> verify FR-09 session options forwarded into fallbackStreamRunner
    io.clear();
    await typeAndEnter(io.stdin, "hello fr09");
    await waitFor(() => stripAnsi(io.getAll()).includes("ok-wired"));
    assert.equal(capturedOpts.length, 1);
    assert.equal(capturedOpts[0].agent, "architect");
    assert.deepEqual(capturedOpts[0].addDirs, ["/repo/extra-a", "/repo/extra-b"]);
    assert.equal(capturedOpts[0].project, "proj-alpha");
    assert.equal(capturedOpts[0].serverMode, "attach");
    assert.equal(capturedOpts[0].conversationId, "conv-99");

    // 4b. /agents
    io.clear();
    await typeAndEnter(io.stdin, "/agents");
    await waitFor(() => stripAnsi(io.getAll()).includes("AGY Agents (1) | active: architect"));

    // 4c. /plugins
    io.clear();
    await typeAndEnter(io.stdin, "/plugins");
    await waitFor(() => stripAnsi(io.getAll()).includes("AGY Plugins (1/2 enabled)") && stripAnsi(io.getAll()).includes("agy-fast"));

    // 4d. /server
    io.clear();
    await typeAndEnter(io.stdin, "/server");
    await waitFor(() => stripAnsi(io.getAll()).includes("AGY Shared Server: running | pid 4321 | 2 active turns | skew: none | session flag: --server"));

    // 4e. /doctor includes server, plugins, agents & APP_VERSION
    io.clear();
    await typeAndEnter(io.stdin, "/doctor");
    await waitFor(
      () =>
        stripAnsi(io.getAll()).includes(`agyui Doctor (v${APP_VERSION})`) &&
        stripAnsi(io.getAll()).includes("server:    running | pid 4321") &&
        stripAnsi(io.getAll()).includes("plugins:   1/2 enabled") &&
        stripAnsi(io.getAll()).includes("agents:    1 available | active: architect"),
    );
  } finally {
    inst.unmount();
  }

  // 5. Synchronous cleanup callback (`onRegisterCleanup`) & `onAltScreenChange` on runtime `/mini` toggle
  const altEvents: boolean[] = [];
  const cleanupHolder: { fn: (() => void) | null } = { fn: null };
  const ioMini = createInteractiveStreams(80, 24);
  const instMini = render(
    <App
      initialMini
      disableAcp
      disableControlPlane
      initialAnimations={false}
      onAltScreenChange={(active) => altEvents.push(active)}
      onRegisterCleanup={(fn) => {
        cleanupHolder.fn = fn;
      }}
    />,
    {
      stdout: ioMini.stdout as unknown as NodeJS.WriteStream,
      stdin: ioMini.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => stripAnsi(ioMini.getAll()).includes("agy mini") && cleanupHolder.fn !== null);
    ioMini.clear();
    await typeAndEnter(ioMini.stdin, "/mini");
    await waitFor(() => ioMini.getRaw().includes("\x1b[?1049h") && altEvents.includes(true));

    // Simulate cli.tsx shutdownOnSignal calling registered cleanup BEFORE unmount passive effects run
    ioMini.clear();
    assert.ok(cleanupHolder.fn);
    cleanupHolder.fn();
    assert.equal(ioMini.getRaw().includes("\x1b[?1049l"), true, "Synchronous cleanup must immediately exit alt-screen");
    assert.equal(altEvents[altEvents.length - 1], false, "onAltScreenChange must be notified false on cleanup");
  } finally {
    instMini.unmount();
  }
});

test("UI regression (review round): Sidebar ZWJ/VS16 emoji padding, narrow row alignment & short shell tabs, narrow MarkdownView/DiffViewer & App Toast borders", () => {
  const darkTheme = resolveNamedTheme("agy-opencode", "dark", "root");

  // 1. Sidebar hovered title with ZWJ, skin-tone, flag, and BMP+VS16 emoji keeps exact 30-col width and intact 'sessions'
  for (const title of [
    "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466} Family",
    "\u{1F44B}\u{1F3FD} Wave",
    "\u{1F1FA}\u{1F1F8} Flag",
    "\u2699\uFE0F Gear",
    "\u2600\uFE0F Sun",
  ]) {
    const out = stripAnsi(
      renderToString(
        <Sidebar
          width={34}
          height={12}
          paneMode="sidebar"
          sessionTitle={title}
          titleShimmerActive={false}
          agyMode="Build"
          modelLabel="Gemini"
          effortLabel="high"
          diffMode="unified"
          transportLabel="acp"
          contextUsed={0}
          contextSize={0}
          usageGroups={[]}
          usageHistory={[0.5]}
          mcpServers={[]}
          modifiedFiles={[]}
          conversations={[]}
          selectedConversationIdx={0}
          shellEntries={[]}
          shellInput=""
          shellFocused={false}
          shellScrollOffset={0}
          theme={darkTheme}
          accentColor={darkTheme.hue.blue["400"]}
          hoveredTarget={{ kind: "title" }}
          animations={false}
        />,
        34,
        12,
      ),
    );
    const titleRow = out.split(/\r?\n/)[3] ?? "";
    assert.equal(titleRow.includes("sessions"), true, `Expected intact 'sessions' for "${title}", got "${titleRow}"`);
    assert.equal(displayWidth(titleRow.trim()), 30, `Expected 30 display cols for "${title}", got "${titleRow}"`);
  }

  // 2. Sidebar hovered Quota bucket with wide emoji keeps space between label and bar without overflow
  const quotaEmojiOut = stripAnsi(
    renderToString(
      <Sidebar
        width={34}
        height={18}
        paneMode="sidebar"
        sessionTitle="Chat"
        titleShimmerActive={false}
        agyMode="Build"
        modelLabel="Gemini"
        effortLabel="high"
        diffMode="unified"
        transportLabel="acp"
        contextUsed={0}
        contextSize={0}
        usageGroups={[{ name: "Models", buckets: [{ id: "1", name: "\u{1F525}5h", window: "\u{1F525}5h", remainingFraction: 0.7 }] }]}
        usageHistory={[0.7]}
        mcpServers={[]}
        modifiedFiles={[]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[]}
        shellInput=""
        shellFocused={false}
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        hoveredTarget={{ kind: "quota_bucket", groupIndex: 0, bucketIndex: 0, label: "\u{1F525}5h", pct: 70 }}
        animations={false}
      />,
      34,
      18,
    ),
  );
  const bucketRow = quotaEmojiOut.split(/\r?\n/).find((l) => l.includes("\u{1F525}5h") && l.includes("70%"));
  assert.ok(bucketRow, `Expected emoji quota bucket row, got:\n${quotaEmojiOut}`);
  assert.equal(bucketRow!.includes("\u{1F525}5h \u2588"), true, `Expected space between emoji label and bar, got "${bucketRow}"`);
  // 2 (paddingX) + 2 (indent) + 4 (🔥5h) + 1 (space) + 16 (bar) + 5 ("  70%") = 30 cells (exact, <= 34)
  assert.equal(displayWidth(bucketRow!), 30);

  // 3. Narrow Sidebar (width=5, 8, 12) never wraps y=4 (mode/effort/diff) or crushes y=11 (group header)
  for (const w of [5, 8, 12]) {
    const out = stripAnsi(
      renderToString(
        <Sidebar
          width={w}
          height={22}
          paneMode="sidebar"
          sessionTitle="Chat"
          titleShimmerActive={false}
          agyMode="Build"
          modelLabel="Gemini"
          effortLabel="high"
          diffMode="unified"
          transportLabel="acp"
          contextUsed={1000}
          contextSize={10000}
          usageGroups={[{ name: "Gemini", buckets: [{ id: "d", name: "Daily", window: "5h", remainingFraction: 0.7 }] }]}
          usageHistory={[0.7]}
          mcpServers={[{ name: "fast", type: "stdio", status: "enabled", command: "fast" }]}
          modifiedFiles={[{ path: "src/App.tsx", additions: 12, deletions: 4 }]}
          conversations={[]}
          selectedConversationIdx={0}
          shellEntries={[]}
          shellInput=""
          shellFocused={false}
          shellScrollOffset={0}
          theme={darkTheme}
          accentColor={darkTheme.hue.blue["400"]}
          animations={false}
        />,
        w,
        22,
      ),
    );
    const lines = out.split(/\r?\n/);
    assert.equal(lines[5]?.trim().startsWith("Ge"), true, `width=${w}: expected model at y=5 (no y=4 wrap), got y=5:"${lines[5]}"`);
    assert.equal(lines[10]?.trim().startsWith("Qu"), true, `width=${w}: expected Quota at y=10, got y=10:"${lines[10]}"`);
    assert.equal(lines[11]?.trim().startsWith("Ge"), true, `width=${w}: expected group name at y=11 (not crushed), got y=11:"${lines[11]}"`);
    assert.equal(lines[15]?.trim().startsWith("MC"), true, `width=${w}: expected MCP at y=15, got y=15:"${lines[15]}"`);
    assert.equal(lines[18]?.trim().startsWith("Mo"), true, `width=${w}: expected Modified at y=18, got y=18:"${lines[18]}"`);
  }

  // 4. Short Sidebar shell pane (height=8) keeps tabs, header, output, and input prompt all visible
  const shortShellOut = stripAnsi(
    renderToString(
      <Sidebar
        width={24}
        height={8}
        paneMode="shell"
        sessionTitle="Chat"
        titleShimmerActive={false}
        agyMode="Build"
        modelLabel="Gemini"
        effortLabel="high"
        diffMode="unified"
        transportLabel="acp"
        contextUsed={0}
        contextSize={0}
        usageGroups={[]}
        usageHistory={[]}
        mcpServers={[]}
        modifiedFiles={[]}
        conversations={[]}
        selectedConversationIdx={0}
        shellEntries={[{ id: "1", command: "echo hi", output: ["line1", "line2", "line3", "line4", "line5"], exitCode: 0, running: false }]}
        shellInput="ls"
        shellFocused
        shellScrollOffset={0}
        theme={darkTheme}
        accentColor={darkTheme.hue.blue["400"]}
        animations={false}
      />,
      24,
      8,
    ),
  );
  const shortShellLines = shortShellOut.replace(/\r?\n$/, "").split(/\r?\n/);
  assert.equal(shortShellLines.length <= 8, true);
  assert.equal(shortShellLines[1]?.includes("inf"), true, `Expected visible tab bar at y=1, got:\n${shortShellOut}`);
  assert.equal(shortShellOut.includes("> ls"), true, `Expected visible shell input prompt, got:\n${shortShellOut}`);

  // 5. Narrow MarkdownView (maxWidth=12) and DiffViewer (width=10) never overflow horizontally
  const narrowMdOut = stripAnsi(
    renderToString(
      <MarkdownView
        content={"```ts\nconst x = 1;\n```\n\n$$\nx = 1\n$$"}
        maxWidth={12}
        theme={darkTheme}
      />,
      12,
      10,
    ),
  );
  for (const l of narrowMdOut.split(/\r?\n/)) {
    assert.equal(displayWidth(l) <= 12, true, `MarkdownView overflow at maxWidth=12: "${l}" (dw=${displayWidth(l)})`);
  }

  const narrowDiffOut = stripAnsi(
    renderToString(
      <DiffViewer
        path="src/a.ts"
        diffText={"--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,1 +1,1 @@\n-const a = '\u4E2D\u6587';\n+const a = '\u{1F680}ok';\n"}
        width={10}
        mode="unified"
        theme={darkTheme}
      />,
      10,
      10,
    ),
  );
  for (const l of narrowDiffOut.split(/\r?\n/)) {
    assert.equal(displayWidth(l) <= 10, true, `DiffViewer overflow at width=10: "${l}" (dw=${displayWidth(l)})`);
  }

  // 6. Narrow App (20x12, sidebar=show) preserves intact ToastNotification left & right borders without overflow
  const narrowToastApp = stripAnsi(
    renderToString(
      <App disableAcp disableControlPlane initialSidebar="show" initialAnimations={false} />,
      20,
      12,
    ),
  );
  const narrowAppLines = narrowToastApp.replace(/\r?\n$/, "").split(/\r?\n/);
  assert.equal(narrowAppLines.length <= 12, true, `Expected <= 12 rows at 20x12, got ${narrowAppLines.length}`);
  assert.equal(narrowAppLines[0]?.includes("+"), true, `Expected SessionTabBar on row 0, got: "${narrowAppLines[0]}"`);
  assert.equal(narrowAppLines[2]?.includes("inf"), true, `Expected unobstructed tab bar at row 2, got: "${narrowAppLines[2]}"`);
  assert.equal(
    narrowAppLines[4]?.startsWith("\u2503") && narrowAppLines[4].includes("\u2715") && narrowAppLines[4].indexOf("\u2503", 1) > 0,
    true,
    `Expected intact left & right Toast borders below tab bar on narrow 20x12 App, got: "${narrowAppLines[4]}"`,
  );
  for (const l of narrowAppLines) {
    assert.equal(displayWidth(l) <= 20, true, `Horizontal overflow at 20x12: "${l}" (dw=${displayWidth(l)})`);
  }
});

test("UI FR-04: right pane switches automatically to fullscreen below 108 cols, yields to PermissionDock & responds to resize", async () => {
  // 1. Static render at cols=100 (< 108) shows fullscreen Sidebar with `esc` close control and hides PromptBox
  const fsOut = stripAnsi(
    renderToString(
      <App disableAcp disableControlPlane initialSidebar="show" initialAnimations={false} />,
      100,
      26,
    ),
  );
  assert.equal(fsOut.includes("Quota"), true, "Expected Sidebar Quota visible in fullscreen right pane");
  assert.equal(fsOut.includes("esc"), true, "Expected clickable `esc` control in fullscreen right pane tab bar");
  assert.equal(fsOut.includes("Ask AGY anything"), false, "Expected PromptBox hidden in fullscreen right pane");
  for (const line of fsOut.split(/\r?\n/)) {
    assert.equal(displayWidth(line) <= 100, true, `Fullscreen color overflow: "${line}"`);
  }

  // 2. Mono pure-ASCII check at cols=90 (< 108)
  const fsMonoOut = stripAnsi(
    renderToString(
      <App disableAcp disableControlPlane initialSidebar="show" initialMono initialAnimations={false} />,
      90,
      24,
    ),
  );
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(fsMonoOut), false, "Fullscreen mono right pane must emit pure 7-bit ASCII");
  assert.equal(fsMonoOut.includes("esc"), true);
  assert.equal(fsMonoOut.includes("Ask AGY anything"), false);
  for (const line of fsMonoOut.split(/\r?\n/)) {
    assert.equal(displayWidth(line) <= 90, true, `Fullscreen mono overflow: "${line}"`);
  }

  // 3. Interactive test: click `esc` to close, Ctrl+B to reopen, Esc to close, live resize across 108 threshold
  const io = createInteractiveStreams(100, 26);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="show"
      initialAnimations={false}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => stripAnsi(io.getAll()).includes("esc") && stripAnsi(io.getAll()).includes("Quota"));
    assert.equal(stripAnsi(io.getAll()).includes("Ask AGY anything"), false);

    // Click `esc` in tab bar (cols=100, padX=2, innerW=96 -> `esc` at contentX 93..95 -> 1-based x=96..98, y=3 after SessionTabBar)
    io.clear();
    io.stdin.write("\x1b[<0;97;3M");
    await waitFor(() => stripAnsi(io.getAll()).includes("Ask AGY anything"));

    // Ctrl+B reopens fullscreen right pane at cols=100
    io.clear();
    io.stdin.write("\x02");
    await waitFor(() => stripAnsi(io.getAll()).includes("Quota") && stripAnsi(io.getAll()).includes("esc"));

    // Esc closes fullscreen right pane back to chat
    io.clear();
    io.stdin.write("\x1b");
    await waitFor(() => stripAnsi(io.getAll()).includes("Ask AGY anything"));

    // Reopen with Ctrl+B, then resize to 112 (>= 108) -> inline side-by-side (both PromptBox and Quota visible)
    io.clear();
    io.stdin.write("\x02");
    await waitFor(() => stripAnsi(io.getAll()).includes("Quota"));
    io.clear();
    (io.stdout as unknown as { columns: number }).columns = 112;
    io.stdout.emit("resize");
    await waitFor(() => {
      const f = io.getLastNonEmpty();
      return f.includes("Quota") && f.includes("Ask AGY anything");
    });

    // Resize back to 90 (< 108) -> switches automatically back to fullscreen (PromptBox hidden, esc visible)
    io.clear();
    (io.stdout as unknown as { columns: number }).columns = 90;
    io.stdout.emit("resize");
    await waitFor(() => {
      const f = io.getLastNonEmpty();
      return f.includes("Quota") && f.includes("esc") && !f.includes("Ask AGY anything");
    });
  } finally {
    inst.unmount();
  }

  // 4. Fullscreen right pane yields automatically to activePermission at cols=100 (< 108)
  const mockPermScript = `
    process.stdin.setEncoding("utf8");
    let buf = "";
    let pendingPromptId = null;
    const send = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
    process.stdin.on("data", (chunk) => {
      buf += chunk;
      const lines = buf.split(/\\r?\\n/);
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.method === "initialize") {
          send({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: 1, agentInfo: { name: "MockACP", version: "1.6.4" } } });
        } else if (msg.method === "session/new") {
          send({ jsonrpc: "2.0", id: msg.id, result: { sessionId: "s-perm", models: { availableModels: [{ modelId: "m1", name: "MockModel" }] } } });
        } else if (msg.method === "session/set_mode" || msg.method === "session/set_model" || msg.method === "session/set_config_option") {
          send({ jsonrpc: "2.0", id: msg.id, result: {} });
        } else if (msg.method === "session/prompt") {
          pendingPromptId = msg.id;
          setTimeout(() => {
            send({
              jsonrpc: "2.0",
              id: 777,
              method: "session/request_permission",
              params: {
                sessionId: "s-perm",
                toolCall: { title: "run_perm_check" },
                options: [
                  { optionId: "allow_once", name: "Allow once", kind: "allow_once" },
                  { optionId: "reject_once", name: "Reject", kind: "reject_once" }
                ]
              }
            });
          }, 300);
        } else if (msg.id === 777 && pendingPromptId !== null) {
          const id = pendingPromptId;
          pendingPromptId = null;
          send({ jsonrpc: "2.0", id, result: { stopReason: "end_turn" } });
        }
      }
    });
  `;
  const ioPerm = createInteractiveStreams(100, 26);
  const instPerm = render(
    <App
      disableControlPlane
      initialSidebar="show"
      initialAnimations={false}
      acpClientOptions={{ command: process.execPath, args: ["-e", mockPermScript] }}
    />,
    {
      stdout: ioPerm.stdout as unknown as NodeJS.WriteStream,
      stdin: ioPerm.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => ioPerm.getAll().includes("acp v1.6.4"));
    // Close fullscreen right pane to submit prompt, then immediately reopen while turn is in flight
    ioPerm.stdin.write("\x1b");
    await waitFor(() => ioPerm.getAll().includes("Ask AGY anything"));
    ioPerm.clear();
    await typeAndEnter(ioPerm.stdin, "need-perm");
    await new Promise((r) => setTimeout(r, 40));
    ioPerm.stdin.write("\x02");
    await waitFor(() => {
      const f = ioPerm.getLastNonEmpty();
      return f.includes("Quota") && f.includes("esc");
    });
    // When session/request_permission arrives (~150ms later), fullscreen yields automatically to PermissionDock
    await waitFor(() => {
      const f = ioPerm.getLastNonEmpty();
      return f.includes("run_perm_check") && !f.includes("Quota");
    });
    // Dismiss permission with Esc -> sidebarPref="show" automatically restores fullscreen right pane
    ioPerm.clear();
    ioPerm.stdin.write("\x1b");
    await waitFor(() => {
      const f = ioPerm.getLastNonEmpty();
      return f.includes("Quota") && f.includes("esc") && !f.includes("run_perm_check");
    });
  } finally {
    instPerm.unmount();
  }
});

test("UI regression: rainbow Antigravity 'A' logo renders on empty Session canvas with sidebar=show and hides once chatting", async () => {
  // 1. Color mode at cols=130 with sidebar="show" (matches saved user config)
  const prevLevel = chalk.level;
  let colorRaw = "";
  try {
    chalk.level = 3;
    colorRaw = renderToString(
      <App
        disableAcp
        disableControlPlane
        initialThemeName="opencode-classic"
        initialSidebar="show"
        initialAnimations={false}
      />,
      130,
      26,
    );
  } finally {
    chalk.level = prevLevel;
  }
  const colorPlain = stripAnsi(colorRaw);
  assert.equal(colorRaw.includes("242;146;46"), true, "Expected TrueColor orange pixel from rainbow 'A'");
  assert.equal(colorPlain.includes("\u2580"), true);
  assert.equal(colorPlain.includes("\u2584"), true);
  assert.equal(colorPlain.includes("Quota"), true, "Expected Sidebar visible alongside empty-state logo");
  assert.equal(colorPlain.includes("Ask AGY anything"), true, "Expected PromptBox visible alongside empty-state logo");

  // 2. Mono mode renders pure 7-bit ASCII [A] fallback
  const monoPlain = stripAnsi(
    renderToString(
      <App
        disableAcp
        disableControlPlane
        initialThemeName="opencode-classic"
        initialSidebar="show"
        initialMono
        initialAnimations={false}
      />,
      130,
      26,
    ),
  );
  assert.equal(/[^\t\r\n\x20-\x7e]/.test(monoPlain), false, "Mono empty-state logo must emit pure 7-bit ASCII");
  assert.equal(monoPlain.includes("[A] AGY CLI (mono)"), true);

  // 3. Sending a message hides the empty-state rainbow 'A' logo and renders the reply
  const io = createInteractiveStreams(130, 26);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialThemeName="opencode-classic"
      initialSidebar="show"
      initialAnimations={false}
      fallbackStreamRunner={async (_prompt, _opts, onEvent) => {
        onEvent({ type: "text_delta", text: "HELLO_AFTER_LOGO" });
        onEvent({ type: "turn_done" });
      }}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => io.getLastNonEmpty().includes("\u2584\u2580\u2580"));
    io.clear();
    await typeAndEnter(io.stdin, "hi");
    await waitFor(() => {
      const f = io.getLastNonEmpty();
      return f.includes("HELLO_AFTER_LOGO") && !f.includes("\u2584\u2580\u2580");
    });
  } finally {
    inst.unmount();
  }
});

test("UI FR-10: top SessionTabBar mouse hover, click to switch/resume, click + New session, wheel scroll & mono ASCII", async () => {
  const sampleConversations = [
    { id: "conv-1", size: "12 KB", modified: "2026-12-29 10:00", status: "idle", title: "UTS Binus OOP 5 tahun" },
    { id: "conv-2", size: "8 KB", modified: "2026-12-29 11:00", status: "idle", title: "Reading YouTube website" },
    { id: "conv-3", size: "4 KB", modified: "2026-12-29 12:00", status: "idle", title: "Test message" },
    { id: "conv-4", size: "6 KB", modified: "2026-12-29 13:00", status: "idle", title: "Extra Tab Four" },
    { id: "conv-5", size: "9 KB", modified: "2026-12-29 14:00", status: "idle", title: "Extra Tab Five" },
  ];

  // 1. Static render checks: --mono pure 7-bit ASCII & zero horizontal overflow across widths
  for (const w of [20, 44, 80, 120]) {
    const monoOut = stripAnsi(
      renderToString(
        <App
          disableAcp
          disableControlPlane
          initialMono
          initialAnimations={false}
          conversationsProvider={async () => sampleConversations}
        />,
        w,
        20,
      ),
    );
    assert.equal(/[^\t\r\n\x20-\x7e]/.test(monoOut), false, `Mono overflow/non-ASCII at width=${w}`);
    for (const l of monoOut.split(/\r?\n/)) {
      assert.equal(displayWidth(l) <= w, true, `Horizontal overflow at width=${w}: "${l}"`);
    }
  }

  // 2. Interactive SGR mouse test at 110x26
  const io = createInteractiveStreams(110, 26);
  const inst = render(
    <App
      disableAcp
      disableControlPlane
      initialSidebar="show"
      initialAnimations={false}
      conversationsProvider={async () => sampleConversations}
    />,
    {
      stdout: io.stdout as unknown as NodeJS.WriteStream,
      stdin: io.stdin as unknown as NodeJS.ReadStream,
      patchConsole: false,
      exitOnCtrlC: false,
      interactive: true,
    },
  );
  try {
    await waitFor(() => {
      const top = io.getLastNonEmpty().split(/\r?\n/)[0] ?? "";
      return top.includes("New session") && top.includes("UTS Binus OOP 5 tahun") && top.includes("+ New session");
    });

    const getTopRow = () => io.getLastNonEmpty().split(/\r?\n/)[0] ?? "";
    const initialTop = getTopRow();

    // Hover `+ New session` on row 1 (no escape leak)
    const newCol0 = initialTop.indexOf("+ New session");
    assert.ok(newCol0 >= 0);
    const c1Col0 = initialTop.indexOf("UTS Binus OOP 5 tahun");
    assert.ok(c1Col0 >= 0);
    io.clear();
    io.stdin.write(`\x1b[<35;${newCol0 + 3};1M`);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(io.getAll().includes("[<35"), false);

    // Click `UTS Binus OOP 5 tahun` on row 1 -> resumes conversation
    io.clear();
    io.stdin.write(`\x1b[<0;${c1Col0 + 3};1M`);
    await waitFor(() => io.getAll().includes("Resumed session: UTS Binus OOP 5 tahun"));

    // Click `+ New session` on row 1 -> starts new session & brings back empty-state rainbow 'A' logo
    const topAfter = getTopRow();
    const newColAfter = topAfter.includes("+ New session") ? topAfter.indexOf("+ New session") : newCol0;
    assert.ok(newColAfter >= 0);
    io.clear();
    io.stdin.write(`\x1b[<0;${newColAfter + 3};1M`);
    await waitFor(() => {
      const f = io.getLastNonEmpty();
      return f.includes("Started new session") && f.includes("\u2584\u2580\u2580");
    });

    // Wheel down over row 1 -> scrolls tab bar horizontally (shows `<` or later session tab)
    io.clear();
    io.stdin.write("\x1b[<65;10;1M");
    await waitFor(() => {
      const top = getTopRow();
      return top.includes("\u2039") || top.includes("Extra Tab Four") || top.includes("Extra Tab Five");
    });

    // Wheel up over row 1 -> scrolls back to beginning (`New session`)
    io.clear();
    io.stdin.write("\x1b[<64;10;1M");
    await waitFor(() => getTopRow().includes("New session"));
  } finally {
    inst.unmount();
  }
});
