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
import { resolveNamedTheme } from "../src/core/themes.ts";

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
  assert.equal(fullOut.includes("auto"), true);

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
  const stdout = new Writable({
    write(chunk, _enc, cb) {
      const s = chunk.toString();
      frames += s;
      lastFrame = s;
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
    getLatest: () => stripAnsi(lastFrame),
    clear: () => {
      frames = "";
      lastFrame = "";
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

  // 2. Interactive SGR mouse events against live App (cols=100, rows=30 -> sidebarWidth=42, mainWidth=58)
  const io = createInteractiveStreams(100, 30);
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

    // Sidebar starts at x = 59 (1-based). contentX=0 is x=61.
    // Moving mouse over sparkline (row 12 in no-context, no-usageGroups layout:
    // y=1 pad, y=2 tabs, y=3 blank, y=4 title, y=5 mode·effort·diff, y=6 model, y=7 transport,
    // y=8 thinking, y=9 blank, y=10 Quota, y=11 Loading..., y=12 sparkline)
    io.clear();
    io.stdin.write("\x1b[<35;62;12M");
    await waitFor(() => io.getAll().includes("Quota \u00b7"));
    // Ensure mouse escape sequences never leaked into prompt input
    assert.equal(io.getAll().includes("[<35"), false);

    // Clicking `thinking` row (y=8, x=62) toggles hidden (default) -> visible
    io.clear();
    io.stdin.write("\x1b[<0;62;8M");
    await waitFor(() => io.getAll().includes("thinking: visible"));

    // Hovering title (y=4) shows "sessions" hint
    io.clear();
    io.stdin.write("\x1b[<35;62;4M");
    await waitFor(() => io.getAll().includes("sessions"));

    // Clicking `mode` (`auto`, y=5, x=61) cycles mode to `plan`
    io.clear();
    io.stdin.write("\x1b[<0;61;5M");
    await waitFor(() => io.getAll().includes("plan"));

    // Clicking `model` (y=6, x=62) opens Model Picker modal; clicking outside (x=2, y=2) closes it
    io.clear();
    io.stdin.write("\x1b[<0;62;6M");
    await waitFor(() => io.getAll().includes("Select Model"));
    io.clear();
    io.stdin.write("\x1b[<0;2;2M");
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(io.getAll().includes("Select Model"), false);

    // Clicking `agents` tab (y=2, contentX=7..14 -> x=68..75) switches to Agent View
    io.clear();
    io.stdin.write("\x1b[<0;70;2M");
    await waitFor(() => io.getAll().includes("Agent View"));

    // Clicking `shell` tab (y=2, contentX=16..22 -> x=77..83) switches & focuses shell
    io.clear();
    io.stdin.write("\x1b[<0;78;2M");
    await waitFor(() => io.getAll().includes("Shell (focused)"));

    // Clicking `info` tab (y=2, contentX=0..5 -> x=61..66) returns to info pane
    io.clear();
    io.stdin.write("\x1b[<0;62;2M");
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
        io.getAll().includes("plan \u00b7 low \u00b7 unified") &&
        io.getAll().includes("plan \u00b7 Gemini Helium \u00b7 low") &&
        io.getAll().includes("acp v1.6.4"),
    );
    // Allow any trailing notifications to settle and confirm effort was NOT overwritten to high
    await new Promise((r) => setTimeout(r, 80));
    io.clear();
    io.stdin.write("\x1b[<35;85;4M"); // hover title to force fresh frame check
    await waitFor(() => io.getAll().includes("sessions"));
    const settled = io.getAll();
    assert.equal(settled.includes("plan \u00b7 low \u00b7 unified"), true);
    assert.equal(settled.includes("plan \u00b7 Gemini Helium \u00b7 low"), true);
    assert.equal(settled.includes("plan \u00b7 high"), false);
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

  const io = createInteractiveStreams(100, 24);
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
    io.stdin.write("\x1b[<35;62;4M"); // hover title to capture fresh frame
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
    await waitFor(() => stripAnsi(io.getAll()).includes("agyui Doctor (v0.3.0)"));

    // F1 opens ShortcutsModal, Esc closes
    io.clear();
    io.stdin.write("\x1bOP");
    await waitFor(() => stripAnsi(io.getAll()).includes("Keyboard & Mouse Shortcuts"));
    io.stdin.write("\x1b");
    await new Promise((r) => setTimeout(r, 40));

    // Right-click Sidebar modified file row opens PreviewModal with git diff
    // Sidebar starts at x = 120 - 40 + 1 = 81 (or sidebarWidth clamped to 36 -> x=85)
    // Let's compute exact right-click coordinates from Sidebar layout (with hasContext=false):
    // Y=1 tabs, 3 title, 4 mode/effort/diff, 5 model, 6 transport, 7 thinking, 9 quota_header,
    // 10 "Loading agy usage...", 11 sparkline, 13 mcp_header, 14 "No MCP servers", 16 Modified(1), 17 modified item (1-based y=18)
    io.clear();
    io.stdin.write("\x1b[<2;90;18M"); // Right-click button=2 at col 90, row 18
    await waitFor(() => stripAnsi(io.getAll()).includes("Diff: src/App.tsx"));
    await waitFor(() => stripAnsi(io.getAll()).includes("+after"));
  } finally {
    inst.unmount();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
