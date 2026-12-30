// agy-bridge.ts
// Adapter non-invasif ke agy.exe v1.6.4 via ACP (--stdio) & NDJSON (stream-json)

export type AgyMode = "auto" | "plan" | "accept-edits";
export type AgyEffort = "none" | "low" | "medium" | "high" | "xhigh" | "max";

export const AGY_MODE_ACCENT: Record<
  AgyMode,
  { hue: "blue" | "purple" | "green"; label: string }
> = {
  auto: { hue: "blue", label: "auto" },
  plan: { hue: "purple", label: "plan" },
  "accept-edits": { hue: "green", label: "accept-edits" },
};

export const AGY_FLAG_BADGES = {
  sandbox: { hue: "orange" as const, label: "sandbox" },
  skipPermissions: { hue: "red" as const, label: "unsafe" },
};

/** User-facing OpenCode-style mode label (`auto` -> `Build`, `plan` -> `Plan`) */
export function formatAgyModeLabel(mode: AgyMode): string {
  if (mode === "auto") return "Build";
  if (mode === "plan") return "Plan";
  return "accept-edits";
}

/** OpenCode-style `Tab` toggle: switches cleanly between `Build` (`auto`) and `Plan` (`plan`) */
export function togglePlanBuildMode(current: AgyMode): AgyMode {
  return current === "plan" ? "auto" : "plan";
}

/** Parse user/CLI mode input accepting `build` as an alias for `auto` */
export function parseAgyModeInput(raw: string): AgyMode | null {
  const norm = raw.trim().toLowerCase();
  if (norm === "build" || norm === "auto") return "auto";
  if (norm === "plan") return "plan";
  if (norm === "accept-edits" || norm === "accept" || norm === "edits") return "accept-edits";
  return null;
}

export interface AgySessionOptions {
  addDirs?: string[];
  agent?: string;
  mode?: AgyMode;
  model?: string;
  effort?: AgyEffort;
  conversationId?: string;
  continueRecent?: boolean;
  project?: string;
  sandbox?: boolean;
  dangerouslySkipPermissions?: boolean;
  serverMode?: "attach" | "embedded" | "auto";
}

/** Bangun argumen CLI untuk transport utama: agy acp --stdio */
export function buildAgyAcpArgs(opts: AgySessionOptions = {}): string[] {
  const args = ["acp", "--stdio"];
  for (const dir of opts.addDirs ?? []) {
    args.push("--add-dir", dir);
  }
  if (opts.agent) args.push("--agent", opts.agent);
  if (opts.sandbox) args.push("--sandbox");
  if (opts.dangerouslySkipPermissions) {
    args.push("--dangerously-skip-permissions");
  }
  return args;
}

/** Bangun argumen CLI untuk transport fallback NDJSON bidirectional */
export function buildAgyStreamJsonArgs(opts: AgySessionOptions = {}): string[] {
  const args = [
    "-p",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
  ];
  if (opts.continueRecent) args.push("--continue");
  if (opts.conversationId) args.push("--conversation", opts.conversationId);
  if (opts.mode) args.push("--mode", opts.mode);
  if (opts.model) args.push("--model", opts.model);
  if (opts.effort) args.push("--effort", opts.effort);
  if (opts.agent) args.push("--agent", opts.agent);
  if (opts.project) args.push("--project", opts.project);
  for (const dir of opts.addDirs ?? []) {
    args.push("--add-dir", dir);
  }
  if (opts.sandbox) args.push("--sandbox");
  if (opts.dangerouslySkipPermissions) {
    args.push("--dangerously-skip-permissions");
  }
  if (opts.serverMode === "attach") args.push("--server");
  if (opts.serverMode === "embedded") args.push("--no-server");
  return args;
}

const EFFORT_SUFFIX_RE = /-(none|low|medium|high|xhigh|max)$/i;
const MODEL_EFFORT_LABEL_RE = /\s*\((?:none|low|medium|high|xhigh|extra|max)\)\s*$/i;

/**
 * Pisahkan base model ID dan thinking effort yang tertanam di suffix ID
 * (mis. `gemini-helium-low` -> `{ baseModelId: "gemini-helium", embeddedEffort: "low" }`).
 * Tidak menyentuh suffix nama varian seperti `gemini-pro-orchestrator-neon`.
 */
export function splitModelIdAndEffort(modelId: string): {
  baseModelId: string;
  embeddedEffort?: AgyEffort;
} {
  const trimmed = modelId.trim();
  const match = EFFORT_SUFFIX_RE.exec(trimmed);
  if (!match) {
    return { baseModelId: trimmed };
  }
  return {
    baseModelId: trimmed.slice(0, -match[0].length),
    embeddedEffort: match[1].toLowerCase() as AgyEffort,
  };
}

/**
 * Hapus suffix thinking effort dalam tanda kurung di akhir label model
 * (mis. `"Gemini Helium (Low)"` -> `"Gemini Helium"`).
 * Mempertahankan suffix non-effort seperti `"Orchestrator (Neon)"` & `"Orchestrator (Carbon)"`.
 */
export function stripModelEffortLabel(label: string): string {
  return label.replace(MODEL_EFFORT_LABEL_RE, "").trim();
}

/**
 * Hindari konflik CLI `agy.exe` (`--model gemini-4-neon-high conflicts with --effort=low`):
 * jika `--model` sudah membawa akhiran effort yang berbeda dengan `--effort`,
 * lepaskan akhiran tersebut agar `agy` menggunakan base model + effort yang diminta.
 */
export function reconcileModelAndEffort(
  model?: string,
  effort?: AgyEffort,
): { model?: string; effort?: AgyEffort } {
  if (!model) return { model, effort };
  const { baseModelId, embeddedEffort } = splitModelIdAndEffort(model);
  if (!embeddedEffort) return { model, effort };
  if (!effort || embeddedEffort === effort) {
    return { model, effort };
  }
  return { model: baseModelId, effort };
}

/**
 * Bangun argumen CLI aktual untuk eksekusi satu giliran `agy.exe` v1.6.4 dalam mode
 * `--output-format stream-json` (menghindari bug urutan flag `-p` yang memakan flag berikutnya).
 */
export function buildAgyPrintStreamArgs(
  prompt: string,
  opts: AgySessionOptions = {},
): string[] {
  const args = ["--output-format", "stream-json"];
  const { model, effort } = reconcileModelAndEffort(opts.model, opts.effort);
  if (opts.continueRecent && !opts.conversationId) args.push("--continue");
  if (opts.conversationId) args.push("--conversation", opts.conversationId);
  if (opts.mode) args.push("--mode", opts.mode);
  if (model) args.push("--model", model);
  if (effort) args.push("--effort", effort);
  if (opts.agent) args.push("--agent", opts.agent);
  if (opts.project) args.push("--project", opts.project);
  for (const dir of opts.addDirs ?? []) {
    args.push("--add-dir", dir);
  }
  if (opts.sandbox) args.push("--sandbox");
  if (opts.dangerouslySkipPermissions) {
    args.push("--dangerously-skip-permissions");
  }
  if (opts.serverMode === "attach") args.push("--server");
  if (opts.serverMode === "embedded") args.push("--no-server");
  // Gunakan `-p=<prompt>` agar prompt yang diawali `-` tidak disalahartikan sebagai flag
  args.push(`-p=${prompt}`);
  return args;
}

export type AgyUiEvent =
  | { type: "session_init"; conversationId: string }
  | { type: "text_delta"; text: string }
  | { type: "reasoning_delta"; text: string }
  | { type: "tool_start"; tool: string; target?: string }
  | { type: "tool_diff"; path: string; diff: string }
  | { type: "permission_request"; id: string; summary: string }
  | { type: "usage_update"; inputTokens?: number; outputTokens?: number }
  | { type: "turn_done"; responseText?: string }
  | { type: "error"; message: string };

/**
 * Parser defensif untuk baris NDJSON dari output `stream-json` AGY.
 * Mendukung skema native `agy.exe` v1.6.4 (`event: "init" | "step_update" | "result"`)
 * maupun skema event terstruktur (`type: "text_delta" | ...`).
 */
export function parseAgyNdjsonLine(line: string): AgyUiEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  let obj: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    obj = parsed as Record<string, unknown>;
  } catch {
    return null;
  }

  // 1. Skema native agy.exe v1.6.4 (`event: "init" | "step_update" | "result"`)
  const nativeEvent = typeof obj.event === "string" ? obj.event : "";
  if (nativeEvent === "init") {
    const convId = typeof obj.conversation_id === "string" ? obj.conversation_id : "";
    return convId ? { type: "session_init", conversationId: convId } : null;
  }
  if (nativeEvent === "step_update" && obj.step_update && typeof obj.step_update === "object") {
    const su = obj.step_update as Record<string, unknown>;
    const stepType = typeof su.step_type === "string" ? su.step_type : "";
    if (typeof su.text_delta === "string" && su.text_delta.length > 0) {
      if (stepType.includes("thought") || stepType.includes("reason")) {
        return { type: "reasoning_delta", text: su.text_delta };
      }
      return { type: "text_delta", text: su.text_delta };
    }
    if (typeof su.thinking_delta === "string" && su.thinking_delta.length > 0) {
      return { type: "reasoning_delta", text: su.thinking_delta };
    }
    if (typeof su.reasoning_delta === "string" && su.reasoning_delta.length > 0) {
      return { type: "reasoning_delta", text: su.reasoning_delta };
    }
    if (typeof su.tool_name === "string" && su.tool_name) {
      return {
        type: "tool_start",
        tool: su.tool_name,
        target: typeof su.target === "string" ? su.target : undefined,
      };
    }
    if (su.usage && typeof su.usage === "object") {
      const u = su.usage as Record<string, unknown>;
      return {
        type: "usage_update",
        inputTokens: typeof u.input_tokens === "number" ? u.input_tokens : undefined,
        outputTokens: typeof u.output_tokens === "number" ? u.output_tokens : undefined,
      };
    }
    return null;
  }
  if (nativeEvent === "result" && obj.result && typeof obj.result === "object") {
    const res = obj.result as Record<string, unknown>;
    const status = typeof res.status === "string" ? res.status.toUpperCase() : "";
    if (status === "ERROR" || (typeof res.error === "string" && res.error.length > 0)) {
      return {
        type: "error",
        message: typeof res.error === "string" && res.error ? res.error : "AGY turn failed",
      };
    }
    return {
      type: "turn_done",
      responseText: typeof res.response === "string" ? res.response : undefined,
    };
  }

  // 2. Skema terstruktur berbasis `type`
  const kind = typeof obj.type === "string" ? obj.type : "";
  if (kind === "text_delta" && typeof obj.text === "string") {
    return { type: "text_delta", text: obj.text };
  }
  if (kind === "reasoning_delta" && typeof obj.text === "string") {
    return { type: "reasoning_delta", text: obj.text };
  }
  if (kind === "tool_start" && typeof obj.tool === "string") {
    return {
      type: "tool_start",
      tool: obj.tool,
      target: typeof obj.target === "string" ? obj.target : undefined,
    };
  }
  if (kind === "tool_diff" && typeof obj.path === "string" && typeof obj.diff === "string") {
    return { type: "tool_diff", path: obj.path, diff: obj.diff };
  }
  if (kind === "permission_request" && typeof obj.id === "string") {
    return {
      type: "permission_request",
      id: obj.id,
      summary: typeof obj.summary === "string" ? obj.summary : "Permission required",
    };
  }
  if (kind === "usage_update") {
    return {
      type: "usage_update",
      inputTokens: typeof obj.inputTokens === "number" ? obj.inputTokens : undefined,
      outputTokens: typeof obj.outputTokens === "number" ? obj.outputTokens : undefined,
    };
  }
  if (kind === "turn_done") {
    return { type: "turn_done" };
  }
  if (kind === "error" && typeof obj.message === "string") {
    return { type: "error", message: obj.message };
  }
  return null;
}

/** Pemetaan event AGY ke trigger suara notifikasi OpenCode-style */
export function mapAgyEventToSound(
  event: AgyUiEvent,
): "done" | "permission" | "error" | null {
  if (event.type === "turn_done") return "done";
  if (event.type === "permission_request") return "permission";
  if (event.type === "error") return "error";
  return null;
}

import { spawn } from "node:child_process";

function isJsonObjectLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return false;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return !!parsed && typeof parsed === "object" && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/**
 * Jalankan satu giliran AGY via transport NDJSON (`agy --output-format stream-json ... -p=<prompt>`).
 * Mengabaikan frame kontrol JSON yang tidak perlu ditampilkan; fallback aman ke text_delta hanya untuk non-JSON.
 */
export function runAgyTurnStream(
  prompt: string,
  opts: AgySessionOptions,
  onEvent: (event: AgyUiEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    onEvent({ type: "error", message: "Turn aborted by user" });
    onEvent({ type: "turn_done" });
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const child = spawn("agy", buildAgyPrintStreamArgs(prompt, opts), {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let stdoutBuf = "";
    let stderrBuf = "";
    let finished = false;
    let sawTextDelta = false;
    let sawError = false;
    let emittedTurnDone = false;

    const emitParsedLine = (line: string) => {
      if (finished) return;
      const trimmed = line.trim();
      if (!trimmed) return;
      const parsed = parseAgyNdjsonLine(trimmed);
      if (parsed) {
        if (parsed.type === "text_delta") sawTextDelta = true;
        if (parsed.type === "error") sawError = true;
        if (parsed.type === "turn_done") {
          if (!sawTextDelta && parsed.responseText) {
            sawTextDelta = true;
            onEvent({ type: "text_delta", text: parsed.responseText });
          }
          if (!emittedTurnDone) {
            emittedTurnDone = true;
            onEvent(parsed);
          }
          return;
        }
        onEvent(parsed);
      } else if (!isJsonObjectLine(trimmed)) {
        // Hanya tampilkan baris plain-text non-JSON; jangan bocorkan frame kontrol JSON mentah ke UI
        sawTextDelta = true;
        onEvent({ type: "text_delta", text: `${line}\n` });
      }
    };

    const finish = (err?: string) => {
      if (finished) return;
      finished = true;
      if (err && !sawError) {
        sawError = true;
        onEvent({ type: "error", message: err });
      }
      if (!emittedTurnDone) {
        emittedTurnDone = true;
        onEvent({ type: "turn_done" });
      }
      resolve();
    };

    const onAbort = () => {
      child.kill();
      finish("Turn aborted by user");
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      if (finished) return;
      stdoutBuf += chunk;
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? "";
      for (const line of lines) {
        if (finished) return;
        emitParsedLine(line);
      }
    });

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderrBuf += chunk;
    });

    child.on("error", (err) => {
      signal?.removeEventListener("abort", onAbort);
      finish(`Failed to start agy: ${err.message}`);
    });

    child.on("close", (code) => {
      signal?.removeEventListener("abort", onAbort);
      if (!finished && stdoutBuf.trim()) {
        emitParsedLine(stdoutBuf);
      }
      if (code !== 0 && code !== null) {
        finish(stderrBuf.trim() || `agy exited with code ${code}`);
      } else {
        finish();
      }
    });
  });
}
