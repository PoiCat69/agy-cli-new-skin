// acp-client.ts
// Persistent JSON-RPC 2.0 client untuk `agy acp --stdio` (Antigravity ACP Server v1.6.4)

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import {
  buildAgyAcpArgs,
  splitModelIdAndEffort,
  stripModelEffortLabel,
  type AgyMode,
  type AgySessionOptions,
} from "./agy-bridge.ts";
import { APP_VERSION } from "./version.ts";

export interface AcpModelOption {
  modelId: string;
  name: string;
}

export interface AcpThoughtLevelOption {
  value: string;
  name: string;
}

export interface AcpSlashCommand {
  name: string;
  description: string;
}

export interface AcpPermissionOption {
  optionId: string;
  name: string;
  kind: "allow_once" | "allow_always" | "reject_once" | "reject_always" | string;
}

export interface AcpPermissionRequest {
  requestId: number | string;
  sessionId?: string;
  toolCallId?: string;
  title: string;
  summary: string;
  options: AcpPermissionOption[];
}

export type AcpEvent =
  | { type: "connected"; agentName: string; agentVersion: string }
  | {
      type: "session_ready";
      sessionId: string;
      models: AcpModelOption[];
      currentModelId?: string;
      currentModeId?: string;
      currentEffort?: string;
      thoughtLevels?: AcpThoughtLevelOption[];
      hasThoughtLevel?: boolean;
    }
  | { type: "text_delta"; text: string }
  | { type: "reasoning_delta"; text: string }
  | { type: "tool_start"; id: string; tool: string; target?: string; status?: string }
  | { type: "tool_update"; id: string; status?: string; title?: string; target?: string; diff?: { path: string; text: string } }
  | { type: "tool_diff"; path: string; diff: string }
  | { type: "permission_request"; request: AcpPermissionRequest }
  | { type: "commands_update"; commands: AcpSlashCommand[] }
  | { type: "usage_update"; used: number; size: number }
  | { type: "mode_update"; modeId: string }
  | { type: "model_update"; modelId: string }
  | { type: "effort_update"; effort: string }
  | { type: "thought_levels_update"; levels: AcpThoughtLevelOption[]; currentEffort?: string }
  | { type: "title_update"; title: string }
  | { type: "turn_done"; stopReason?: string }
  | { type: "error"; message: string }
  | { type: "disconnected"; code: number | null };

interface PendingRpc {
  resolve: (result: any) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** Konversi diff object ACP (oldText/newText atau unified diff) ke unified diff ringkas dengan LCS line diff */
export function buildUnifiedDiffText(
  filePath: string,
  oldText?: string,
  newText?: string,
): string {
  const oldLines = oldText === undefined ? [] : oldText.split(/\r?\n/);
  const newLines = newText === undefined ? [] : newText.split(/\r?\n/);
  const oldStart = oldLines.length === 0 ? 0 : 1;
  const newStart = newLines.length === 0 ? 0 : 1;
  const out: string[] = [
    `--- ${oldText === undefined ? "/dev/null" : `a/${filePath}`}`,
    `+++ ${newText === undefined ? "/dev/null" : `b/${filePath}`}`,
    `@@ -${oldStart},${oldLines.length} +${newStart},${newLines.length} @@`,
  ];

  if (oldLines.length === 0) {
    for (const n of newLines) out.push(`+${n}`);
    return out.join("\n");
  }
  if (newLines.length === 0) {
    for (const o of oldLines) out.push(`-${o}`);
    return out.join("\n");
  }

  // Trim matching prefix & suffix first so LCS DP only runs on the changed core
  let prefix = 0;
  while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) {
    prefix++;
  }
  let oldEnd = oldLines.length;
  let newEnd = newLines.length;
  while (oldEnd > prefix && newEnd > prefix && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }

  for (let i = 0; i < prefix; i++) out.push(` ${oldLines[i]}`);

  const aLen = oldEnd - prefix;
  const bLen = newEnd - prefix;
  if (aLen === 0) {
    for (let j = prefix; j < newEnd; j++) out.push(`+${newLines[j]}`);
  } else if (bLen === 0) {
    for (let i = prefix; i < oldEnd; i++) out.push(`-${oldLines[i]}`);
  } else if (aLen * bLen <= 250_000) {
    // Exact bottom-up LCS DP table (typed Uint32Array for speed & low GC)
    const stride = bLen + 1;
    const dp = new Uint32Array((aLen + 1) * stride);
    for (let i = aLen - 1; i >= 0; i--) {
      const oLine = oldLines[prefix + i];
      const rowOff = i * stride;
      const nextRowOff = (i + 1) * stride;
      for (let j = bLen - 1; j >= 0; j--) {
        if (oLine === newLines[prefix + j]) {
          dp[rowOff + j] = dp[nextRowOff + j + 1] + 1;
        } else {
          const down = dp[nextRowOff + j];
          const right = dp[rowOff + j + 1];
          dp[rowOff + j] = down >= right ? down : right;
        }
      }
    }
    let i = 0;
    let j = 0;
    while (i < aLen && j < bLen) {
      if (oldLines[prefix + i] === newLines[prefix + j]) {
        out.push(` ${oldLines[prefix + i]}`);
        i++;
        j++;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
        out.push(`-${oldLines[prefix + i]}`);
        i++;
      } else {
        out.push(`+${newLines[prefix + j]}`);
        j++;
      }
    }
    while (i < aLen) {
      out.push(`-${oldLines[prefix + i]}`);
      i++;
    }
    while (j < bLen) {
      out.push(`+${newLines[prefix + j]}`);
      j++;
    }
  } else {
    // Huge-diff O(N) fallback to avoid memory spikes on massive generated files
    for (let i = prefix; i < oldEnd; i++) out.push(`-${oldLines[i]}`);
    for (let j = prefix; j < newEnd; j++) out.push(`+${newLines[j]}`);
  }

  for (let i = oldEnd; i < oldLines.length; i++) out.push(` ${oldLines[i]}`);
  return out.join("\n");
}

/** Ekstrak event UI dari notifikasi JSON-RPC `session/update` ACP */
export function parseAcpSessionUpdate(update: Record<string, unknown>): AcpEvent[] {
  const kind = typeof update.sessionUpdate === "string" ? update.sessionUpdate : "";
  const events: AcpEvent[] = [];

  if (kind === "agent_message_chunk") {
    const content = update.content as Record<string, unknown> | undefined;
    const text =
      typeof content?.text === "string"
        ? content.text
        : typeof update.text === "string"
          ? update.text
          : "";
    if (text) events.push({ type: "text_delta", text });
    return events;
  }

  if (kind === "agent_thought_chunk") {
    const content = update.content as Record<string, unknown> | undefined;
    const text =
      typeof content?.text === "string"
        ? content.text
        : typeof update.text === "string"
          ? update.text
          : "";
    if (text) events.push({ type: "reasoning_delta", text });
    return events;
  }

  if (kind === "available_commands_update" && Array.isArray(update.availableCommands)) {
    const commands: AcpSlashCommand[] = [];
    for (const raw of update.availableCommands) {
      if (raw && typeof raw === "object") {
        const rec = raw as Record<string, unknown>;
        if (typeof rec.name === "string") {
          commands.push({
            name: rec.name.startsWith("/") ? rec.name : `/${rec.name}`,
            description: typeof rec.description === "string" ? rec.description.replace(/\s+/g, " ").trim() : "",
          });
        }
      }
    }
    events.push({ type: "commands_update", commands });
    return events;
  }

  if (kind === "usage_update") {
    const used = typeof update.used === "number" ? update.used : 0;
    const size = typeof update.size === "number" ? update.size : 0;
    events.push({ type: "usage_update", used, size });
    return events;
  }

  if (kind === "current_mode_update" && typeof update.currentModeId === "string") {
    events.push({ type: "mode_update", modeId: update.currentModeId });
    return events;
  }

  if (kind === "config_option_update" && Array.isArray(update.configOptions)) {
    events.push(...parseConfigOptionsEvents(update.configOptions));
    return events;
  }

  if (kind === "session_info_update" && typeof update.title === "string" && update.title.trim()) {
    events.push({ type: "title_update", title: update.title.trim() });
    return events;
  }

  if (kind === "tool_call" || kind === "tool_call_update") {
    const id = String(update.toolCallId ?? update.id ?? "tool");
    const rawTitle =
      typeof update.title === "string" && update.title.trim()
        ? update.title.trim()
        : typeof update.kind === "string" && update.kind.trim()
          ? update.kind.trim()
          : undefined;
    const rawStatus =
      typeof update.status === "string" && update.status.trim()
        ? update.status.trim()
        : undefined;
    const locations = Array.isArray(update.locations) ? update.locations : [];
    const firstLoc = locations[0] as Record<string, unknown> | undefined;
    const target = typeof firstLoc?.path === "string" ? firstLoc.path : undefined;

    if (kind === "tool_call") {
      events.push({
        type: "tool_start",
        id,
        tool: rawTitle ?? "tool",
        target,
        status: rawStatus ?? "in_progress",
      });
    } else {
      events.push({ type: "tool_update", id, status: rawStatus, title: rawTitle, target });
    }

    const contentList = Array.isArray(update.content) ? update.content : [];
    for (const item of contentList) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      if (rec.type === "diff" && typeof rec.path === "string") {
        const diffText =
          typeof rec.diff === "string"
            ? rec.diff
            : buildUnifiedDiffText(
                rec.path,
                typeof rec.oldText === "string" ? rec.oldText : undefined,
                typeof rec.newText === "string" ? rec.newText : undefined,
              );
        events.push({ type: "tool_diff", path: rec.path, diff: diffText });
      }
    }
    return events;
  }

  return events;
}

/** Parse server-to-client JSON-RPC request `session/request_permission` */
export function parseAcpPermissionRequest(
  requestId: number | string,
  params: Record<string, unknown>,
): AcpPermissionRequest {
  const toolCall = (params.toolCall ?? {}) as Record<string, unknown>;
  const title =
    typeof toolCall.title === "string"
      ? toolCall.title
      : typeof params.title === "string"
        ? params.title
        : "Tool permission required";
  const locations = Array.isArray(toolCall.locations) ? toolCall.locations : [];
  const firstPath = (locations[0] as Record<string, unknown> | undefined)?.path;
  const summary =
    typeof params.summary === "string"
      ? params.summary
      : typeof firstPath === "string"
        ? `${title} (${firstPath})`
        : title;

  const rawOptions = Array.isArray(params.options) ? params.options : [];
  const options: AcpPermissionOption[] = rawOptions
    .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
    .map((o, idx) => ({
      optionId: String(o.optionId ?? o.id ?? `opt_${idx}`),
      name: String(o.name ?? o.label ?? "Option"),
      kind: String(o.kind ?? "allow_once"),
    }));

  if (options.length === 0) {
    options.push(
      { optionId: "allow_once", name: "Allow once", kind: "allow_once" },
      { optionId: "allow_always", name: "Always allow", kind: "allow_always" },
      { optionId: "reject_once", name: "Reject", kind: "reject_once" },
    );
  }

  return {
    requestId,
    sessionId: typeof params.sessionId === "string" ? params.sessionId : undefined,
    toolCallId: typeof toolCall.toolCallId === "string" ? toolCall.toolCallId : undefined,
    title,
    summary,
    options,
  };
}

function parseConfigOptionsEvents(configOptions: unknown[]): AcpEvent[] {
  const events: AcpEvent[] = [];
  let hasModelOpt = false;
  let hasThoughtOpt = false;
  let thoughtOptions: AcpThoughtLevelOption[] | undefined;
  let currentEffort: string | undefined;

  for (const opt of configOptions) {
    if (!opt || typeof opt !== "object") continue;
    const rec = opt as Record<string, unknown>;
    if (rec.id === "mode" && typeof rec.currentValue === "string") {
      events.push({ type: "mode_update", modeId: rec.currentValue });
    } else if (rec.id === "model") {
      hasModelOpt = true;
      if (typeof rec.currentValue === "string") {
        const { baseModelId } = splitModelIdAndEffort(rec.currentValue);
        if (baseModelId) {
          events.push({ type: "model_update", modelId: baseModelId });
        }
      }
    } else if (rec.id === "thought_level") {
      hasThoughtOpt = true;
      if (typeof rec.currentValue === "string") {
        currentEffort = rec.currentValue;
        events.push({ type: "effort_update", effort: rec.currentValue });
      }
      if (Array.isArray(rec.options)) {
        thoughtOptions = rec.options
          .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
          .map((o) => ({
            value: String(o.value ?? ""),
            name: String(o.name ?? o.value ?? ""),
          }));
      }
    }
  }

  if (hasThoughtOpt && thoughtOptions) {
    events.push({ type: "thought_levels_update", levels: thoughtOptions, currentEffort });
  } else if (hasModelOpt && !hasThoughtOpt) {
    // Full configOptions snapshot for a model without thought_level (e.g. Orchestrator)
    events.push({ type: "thought_levels_update", levels: [] });
  }

  return events;
}

export interface AcpModelConfigResult {
  thoughtLevels?: AcpThoughtLevelOption[];
  hasThoughtLevel?: boolean;
  currentEffort?: string;
}

function extractSessionConfig(res: any): {
  models: AcpModelOption[];
  currentModelId?: string;
  currentModeId?: string;
  currentEffort?: string;
  thoughtLevels?: AcpThoughtLevelOption[];
  hasThoughtLevel?: boolean;
} {
  const configOptions: any[] = Array.isArray(res?.configOptions) ? res.configOptions : [];
  const modelOpt = configOptions.find((o) => o && typeof o === "object" && o.id === "model");
  const thoughtOpt = configOptions.find((o) => o && typeof o === "object" && o.id === "thought_level");

  let models: AcpModelOption[] = [];
  let currentModelId: string | undefined;

  if (modelOpt && Array.isArray(modelOpt.options) && modelOpt.options.length > 0) {
    models = modelOpt.options.map((o: any) => ({
      modelId: String(o.value ?? ""),
      name: String(o.name ?? o.value ?? ""),
    }));
    if (typeof modelOpt.currentValue === "string" && modelOpt.currentValue) {
      currentModelId = splitModelIdAndEffort(modelOpt.currentValue).baseModelId;
    }
  } else if (Array.isArray(res?.models?.availableModels)) {
    const seen = new Set<string>();
    for (const m of res.models.availableModels) {
      const rawId = String(m?.modelId ?? "");
      const rawName = String(m?.name ?? rawId);
      const { baseModelId } = splitModelIdAndEffort(rawId);
      if (!baseModelId || seen.has(baseModelId)) continue;
      seen.add(baseModelId);
      models.push({
        modelId: baseModelId,
        name: stripModelEffortLabel(rawName) || baseModelId,
      });
    }
    if (typeof res?.models?.currentModelId === "string" && res.models.currentModelId) {
      currentModelId = splitModelIdAndEffort(res.models.currentModelId).baseModelId;
    }
  }

  const currentModeId = typeof res?.modes?.currentModeId === "string" ? res.modes.currentModeId : undefined;
  const currentEffort =
    thoughtOpt && typeof thoughtOpt.currentValue === "string" ? thoughtOpt.currentValue : undefined;
  const thoughtLevels: AcpThoughtLevelOption[] | undefined =
    thoughtOpt && Array.isArray(thoughtOpt.options) && thoughtOpt.options.length > 0
      ? thoughtOpt.options.map((o: any) => ({
          value: String(o.value ?? ""),
          name: String(o.name ?? o.value ?? ""),
        }))
      : undefined;
  const hasThoughtLevel = configOptions.length > 0 ? Boolean(thoughtOpt) : undefined;

  return { models, currentModelId, currentModeId, currentEffort, thoughtLevels, hasThoughtLevel };
}

export interface AcpClientOptions {
  command?: string;
  args?: string[];
  sessionOptions?: AgySessionOptions;
  cwd?: string;
  rpcTimeoutMs?: number;
}

/**
 * Persistent JSON-RPC 2.0 ACP client.
 * Mendukung kustomisasi `command`/`args` untuk pengujian deterministik tanpa spawning `agy.exe` asli.
 */
export class AgyAcpClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRpc>();
  private stdoutBuf = "";
  private listeners = new Set<(event: AcpEvent) => void>();
  private closed = false;
  private readonly command: string;
  private readonly args: string[];
  private readonly cwd: string;
  private readonly rpcTimeoutMs: number;
  public sessionId: string | null = null;

  constructor(opts: AcpClientOptions = {}) {
    this.command = opts.command ?? "agy";
    this.args = opts.args ?? buildAgyAcpArgs(opts.sessionOptions);
    this.cwd = opts.cwd ?? process.cwd();
    this.rpcTimeoutMs = opts.rpcTimeoutMs ?? 20_000;
  }

  getSpawnArgs(): readonly string[] {
    return [...this.args];
  }

  onEvent(listener: (event: AcpEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: AcpEvent): void {
    for (const fn of this.listeners) {
      fn(event);
    }
  }

  start(): void {
    if (this.child || this.closed) return;
    const child = spawn(this.command, this.args, {
      cwd: this.cwd,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.child = child;

    // Guard against async EPIPE / ERR_STREAM_DESTROYED crashes if ACP exits mid-write
    child.stdin.on("error", () => {
      // Handled via child close/error events and pending RPC rejections
    });

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      this.stdoutBuf += chunk;
      const lines = this.stdoutBuf.split(/\r?\n/);
      this.stdoutBuf = lines.pop() ?? "";
      for (const line of lines) {
        this.handleLine(line);
      }
    });

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", () => {
      // Abaikan log diagnostik stderr ACP agar tidak mengotori kanvas TUI
    });

    child.on("error", (err) => {
      this.child = null;
      this.rejectAll(err);
      this.emit({ type: "error", message: `ACP process error: ${err.message}` });
    });

    child.on("close", (code) => {
      if (this.stdoutBuf.trim()) {
        const trailing = this.stdoutBuf;
        this.stdoutBuf = "";
        this.handleLine(trailing);
      }
      this.child = null;
      this.rejectAll(new Error(`ACP closed (code ${code ?? "null"})`));
      this.emit({ type: "disconnected", code });
    });
  }

  private rejectAll(err: Error): void {
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(err);
    }
    this.pending.clear();
  }

  private writeJson(payload: Record<string, unknown>): void {
    if (!this.child || this.child.killed || !this.child.stdin.writable) {
      throw new Error("ACP process is not running");
    }
    this.child.stdin.write(JSON.stringify(payload) + "\n");
  }

  private request<T = any>(method: string, params: Record<string, unknown>, timeoutMs = this.rpcTimeoutMs): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`ACP timeout on ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.writeJson({ jsonrpc: "2.0", id, method, params });
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private notify(method: string, params: Record<string, unknown>): void {
    if (!this.child || this.child.killed || !this.child.stdin.writable) return;
    try {
      this.writeJson({ jsonrpc: "2.0", method, params });
    } catch {
      // Abaikan jika pipe stdin ACP sudah tertutup saat cancel/shutdown
    }
  }

  private handleLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
      msg = parsed as Record<string, unknown>;
    } catch {
      return;
    }

    // 1. JSON-RPC Response untuk request kita
    if (msg.id !== undefined && msg.method === undefined) {
      const id = Number(msg.id);
      const pending = this.pending.get(id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(id);
      if (msg.error && typeof msg.error === "object") {
        const errObj = msg.error as Record<string, unknown>;
        pending.reject(new Error(String(errObj.message ?? "ACP JSON-RPC error")));
      } else {
        pending.resolve(msg.result);
      }
      return;
    }

    // 2. Server-to-Client Request (mis. session/request_permission)
    if (msg.id !== undefined && typeof msg.method === "string") {
      const reqId = msg.id as number | string;
      const params = (msg.params && typeof msg.params === "object" ? msg.params : {}) as Record<string, unknown>;
      if (msg.method === "session/request_permission") {
        const request = parseAcpPermissionRequest(reqId, params);
        this.emit({ type: "permission_request", request });
      } else {
        // Balas method tidak dikenal agar server tidak hang
        try {
          this.writeJson({
            jsonrpc: "2.0",
            id: reqId,
            error: { code: -32601, message: `Unsupported client method: ${msg.method}` },
          });
        } catch {
          // Abaikan jika pipe stdin ACP sudah tertutup
        }
      }
      return;
    }

    // 3. Server-to-Client Notification (session/update)
    if (msg.method === "session/update" && msg.params && typeof msg.params === "object") {
      const params = msg.params as Record<string, unknown>;
      const update = params.update as Record<string, unknown> | undefined;
      if (update && typeof update === "object") {
        for (const ev of parseAcpSessionUpdate(update)) {
          this.emit(ev);
        }
      }
    }
  }

  async initialize(): Promise<{ agentName: string; agentVersion: string }> {
    this.start();
    const res = await this.request("initialize", {
      protocolVersion: 1,
      clientCapabilities: {},
      clientInfo: { name: "agyui", version: APP_VERSION },
    });
    const agentName = String(res?.agentInfo?.name ?? "Antigravity ACP");
    const agentVersion = String(res?.agentInfo?.version ?? "1.6.4");
    this.emit({ type: "connected", agentName, agentVersion });
    return { agentName, agentVersion };
  }

  async newSession(cwd = this.cwd): Promise<{
    sessionId: string;
    models: AcpModelOption[];
    currentModelId?: string;
    currentModeId?: string;
    currentEffort?: string;
    thoughtLevels?: AcpThoughtLevelOption[];
  }> {
    const res = await this.request("session/new", { cwd, mcpServers: [] });
    const sessionId = String(res?.sessionId ?? "");
    this.sessionId = sessionId;
    const cfg = extractSessionConfig(res);
    this.emit({ type: "session_ready", sessionId, ...cfg });
    return { sessionId, ...cfg };
  }

  async resumeSession(sessionId: string, cwd = this.cwd): Promise<void> {
    let res: any;
    try {
      res = await this.request("session/resume", { sessionId, cwd, mcpServers: [] });
    } catch {
      res = await this.request("session/load", { sessionId, cwd, mcpServers: [] });
    }
    this.sessionId = sessionId;
    const cfg = extractSessionConfig(res);
    this.emit({ type: "session_ready", sessionId, ...cfg });
  }

  async setMode(mode: AgyMode): Promise<void> {
    if (!this.sessionId) return;
    try {
      await this.request("session/set_mode", { sessionId: this.sessionId, modeId: mode }, 8000);
    } catch {
      try {
        await this.request(
          "session/set_config_option",
          { sessionId: this.sessionId, configId: "mode", value: mode },
          8000,
        );
      } catch {
        // Fallback aman jika server belum mendukung live mode switch
      }
    }
  }

  async setModel(modelId: string): Promise<AcpModelConfigResult | undefined> {
    if (!this.sessionId) return undefined;
    const { baseModelId } = splitModelIdAndEffort(modelId);
    const targetModel = baseModelId || modelId;
    let res: any;
    try {
      res = await this.request(
        "session/set_config_option",
        { sessionId: this.sessionId, configId: "model", value: targetModel },
        8000,
      );
    } catch {
      try {
        res = await this.request("session/set_model", { sessionId: this.sessionId, modelId: targetModel }, 8000);
      } catch {
        return undefined;
      }
    }
    if (Array.isArray(res?.configOptions)) {
      const cfg = extractSessionConfig(res);
      for (const ev of parseConfigOptionsEvents(res.configOptions)) {
        this.emit(ev);
      }
      return {
        thoughtLevels: cfg.thoughtLevels,
        hasThoughtLevel: cfg.hasThoughtLevel,
        currentEffort: cfg.currentEffort,
      };
    }
    return undefined;
  }

  async setEffort(effort: string): Promise<void> {
    if (!this.sessionId) return;
    try {
      const res = await this.request(
        "session/set_config_option",
        { sessionId: this.sessionId, configId: "thought_level", value: effort },
        8000,
      );
      if (Array.isArray(res?.configOptions)) {
        for (const ev of parseConfigOptionsEvents(res.configOptions)) {
          this.emit(ev);
        }
      }
    } catch {
      // Fallback aman
    }
  }

  /** Kirim prompt turn — timeout panjang (10 menit) karena agent turn bisa berjalan lama */
  async prompt(text: string): Promise<string> {
    if (!this.sessionId) {
      await this.newSession();
    }
    const res = await this.request(
      "session/prompt",
      {
        sessionId: this.sessionId,
        prompt: [{ type: "text", text }],
      },
      10 * 60 * 1000,
    );
    const stopReason = typeof res?.stopReason === "string" ? res.stopReason : "end_turn";
    this.emit({ type: "turn_done", stopReason });
    return stopReason;
  }

  cancel(): void {
    if (!this.sessionId) return;
    this.notify("session/cancel", { sessionId: this.sessionId });
  }

  /** Balas server-to-client `session/request_permission` (aman jika proses sudah berhenti) */
  respondPermission(requestId: number | string, optionId: string | null): boolean {
    const outcome = optionId
      ? { outcome: "selected", optionId }
      : { outcome: "cancelled" };
    try {
      this.writeJson({
        jsonrpc: "2.0",
        id: requestId,
        result: { outcome },
      });
      return true;
    } catch {
      return false;
    }
  }

  close(): void {
    this.closed = true;
    this.rejectAll(new Error("ACP client closed"));
    if (this.child && !this.child.killed) {
      this.child.kill();
    }
    this.child = null;
  }
}
