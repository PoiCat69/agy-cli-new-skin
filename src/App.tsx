import React, { useEffect, useMemo, useRef, useState } from "react";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { Box, Static, Text, measureElement, useApp, useInput, useStdin, useStdout, type DOMElement } from "ink";
import {
  AgyAcpClient,
  type AcpClientOptions,
  type AcpPermissionRequest,
  type AcpSlashCommand,
  type AcpThoughtLevelOption,
} from "./core/acp-client.ts";
import {
  AGY_FLAG_BADGES,
  AGY_MODE_ACCENT,
  runAgyTurnStream,
  splitModelIdAndEffort,
  stripModelEffortLabel,
  type AgyEffort,
  type AgyMode,
} from "./core/agy-bridge.ts";
import {
  fetchAgyConversations,
  fetchAgyMcpServers,
  fetchAgyModels,
  fetchAgyUsage,
  normalizeBaseModels,
  scanWorkspaceFiles,
  type AgyConversationItem,
  type AgyMcpItem,
  type AgyModelItem,
  type AgyUsageGroup,
} from "./core/agy-control.ts";
import {
  applyAutocompleteItem,
  computeAutocomplete,
  type SlashCommandEntry,
} from "./core/autocomplete.ts";
import { DEFAULT_CONFIG, saveConfig, type AgyTuiConfig } from "./core/config.ts";
import { parseUnifiedDiff } from "./core/diff-parser.ts";
import { formatMiniHeader, monoSanitize } from "./core/frontend-modes.ts";
import {
  LAYOUT,
  clampSidebarWidth,
  resolveDiffViewMode,
  shouldAutoShowSidebar,
  type DiffViewMode,
} from "./core/layout.ts";
import { ICONS, type SoundEvent } from "./core/motion.ts";
import {
  DISABLE_SGR_MOUSE,
  ENABLE_SGR_MOUSE,
  attachSgrMouseInterceptor,
  hitTestModalPicker,
  hitTestSidebar,
  isMouseEscapeChunk,
  parseSgrMouseInput,
  sameSidebarHoverTarget,
  type MouseEvent,
  type SidebarHoverTarget,
} from "./core/mouse.ts";
import { dispatchAttentionNotification } from "./core/notifications.ts";
import { createSlotRegistry, type SlotContext, type SlotRegistry } from "./core/slots.ts";
import {
  listAvailableThemes,
  resolveNamedTheme,
  type CustomThemeDefinition,
} from "./core/themes.ts";
import type { ThemeMode } from "./core/tokens.ts";
import { AgyLogo } from "./components/AgyLogo.tsx";
import { AutocompletePopover } from "./components/AutocompletePopover.tsx";
import { DiffViewer } from "./components/DiffViewer.tsx";
import { MarkdownView } from "./components/MarkdownView.tsx";
import { ToastNotification } from "./components/Overlays.tsx";
import { PermissionDock } from "./components/PermissionDock.tsx";
import { PromptBox } from "./components/PromptBox.tsx";
import { ModalPicker, computePickerWindow, type PickerOption } from "./components/Selectors.tsx";
import {
  Sidebar,
  type ActiveRightPane,
  type ModifiedFileStat,
  type ShellEntry,
} from "./components/Sidebar.tsx";

export interface AppProps {
  initialMini?: boolean;
  initialThemeName?: string;
  initialThemeMode?: ThemeMode;
  initialMono?: boolean;
  initialMode?: AgyMode;
  initialModel?: string;
  initialEffort?: AgyEffort;
  initialSound?: boolean;
  initialSoundVolume?: number;
  initialCustomSoundPath?: string;
  initialAnimations?: boolean;
  initialSidebar?: "auto" | "show" | "hide";
  initialDiffView?: "auto" | DiffViewMode;
  initialShowThinking?: boolean;
  initialSpinnerPreset?: string;
  resumeConversationId?: string;
  continueRecent?: boolean;
  disableAcp?: boolean;
  disableControlPlane?: boolean;
  sandbox?: boolean;
  dangerouslySkipPermissions?: boolean;
  customThemes?: Record<string, CustomThemeDefinition>;
  slotRegistry?: SlotRegistry;
  acpClientOptions?: AcpClientOptions;
  fallbackStreamRunner?: typeof runAgyTurnStream;
  notificationWriter?: (chunk: string) => void;
}

type ModalKind = "none" | "command" | "model" | "effort" | "theme" | "sessions";

interface ChatEntry {
  id: string;
  role: "user" | "assistant" | "reasoning" | "tool" | "diff" | "system" | "error";
  text: string;
  path?: string;
  toolCallId?: string;
  toolName?: string;
  toolTarget?: string;
  status?: string;
}

function resolveToolStatusVisual(
  status: string | undefined,
  theme: Record<string, any>,
  mono: boolean,
): { icon: string; color: string } {
  const norm = (status ?? "in_progress").trim().toLowerCase();
  if (norm === "completed" || norm === "done" || norm === "success") {
    return {
      icon: mono ? "[ok]" : ICONS.connected,
      color: theme.text.feedback.success.base as string,
    };
  }
  if (norm === "failed" || norm === "error") {
    return {
      icon: mono ? "[err]" : ICONS.failed,
      color: theme.text.feedback.error.base as string,
    };
  }
  if (norm === "cancelled" || norm === "canceled") {
    return {
      icon: mono ? "[x]" : ICONS.disconnected,
      color: theme.text.feedback.warning.base as string,
    };
  }
  return {
    icon: mono ? "->" : "\u2192",
    color: theme.text.feedback.info.base as string,
  };
}

function formatReasoningPreview(text: string, maxChars = 320): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxChars) return collapsed;
  const tail = collapsed.slice(-maxChars);
  const firstSpace = tail.search(/\s/);
  const cleanTail = firstSpace > 0 && firstSpace < tail.length - 1 ? tail.slice(firstSpace + 1) : tail;
  return `... ${cleanTail}`;
}

const AGY_MODES: readonly AgyMode[] = ["auto", "plan", "accept-edits"];
const EFFORT_LEVELS: readonly AgyEffort[] = ["none", "low", "medium", "high", "xhigh", "max"];

const BUILTIN_SLASH_COMMANDS: SlashCommandEntry[] = [
  { name: "/model", description: "Switch active AGY model (live list)" },
  { name: "/effort", description: "Select reasoning effort (none..max)" },
  { name: "/theme", description: "Open 35+ theme switcher & custom JSON themes" },
  { name: "/dark", description: "Switch theme mode to dark" },
  { name: "/light", description: "Switch theme mode to light" },
  { name: "/mode", description: "Cycle mode (auto | plan | accept-edits)" },
  { name: "/sessions", description: "Browse & resume saved AGY conversations" },
  { name: "/resume", description: "Alias for /sessions" },
  { name: "/pane", description: "Cycle right pane (info | agents | shell)" },
  { name: "/shell", description: "Open & focus integrated shell runner" },
  { name: "/diff", description: "Cycle diff view (auto | split | unified)" },
  { name: "/thinking", description: "Toggle agent thinking sequence visibility" },
  { name: "/sound", description: "Toggle opt-in attention notifications" },
  { name: "/animations", description: "Toggle animations / reduced motion" },
  { name: "/mini", description: "Toggle Mini Split-Footer / Fullscreen" },
  { name: "/mono", description: "Toggle pure 7-bit ASCII monochrome mode" },
  { name: "/clear", description: "Clear conversation transcript" },
  { name: "/help", description: "Show keyboard shortcuts & slash commands" },
  { name: "/exit", description: "Quit agyui cleanly" },
];

export function App({
  initialMini = false,
  initialThemeName = DEFAULT_CONFIG.theme,
  initialThemeMode = DEFAULT_CONFIG.themeMode,
  initialMono = false,
  initialMode = DEFAULT_CONFIG.mode,
  initialModel = DEFAULT_CONFIG.model,
  initialEffort = DEFAULT_CONFIG.effort,
  initialSound = DEFAULT_CONFIG.sound,
  initialSoundVolume = DEFAULT_CONFIG.soundVolume,
  initialCustomSoundPath,
  initialAnimations = DEFAULT_CONFIG.animations,
  initialSidebar = DEFAULT_CONFIG.sidebar,
  initialDiffView = DEFAULT_CONFIG.diffView,
  initialShowThinking = DEFAULT_CONFIG.showThinking,
  initialSpinnerPreset = DEFAULT_CONFIG.spinnerPreset,
  resumeConversationId,
  continueRecent = false,
  disableAcp = false,
  disableControlPlane = false,
  sandbox = false,
  dangerouslySkipPermissions = false,
  customThemes = {},
  slotRegistry,
  acpClientOptions,
  fallbackStreamRunner = runAgyTurnStream,
  notificationWriter,
}: AppProps) {
  const { exit } = useApp();
  const { stdout } = useStdout();
  const { stdin, isRawModeSupported } = useStdin();
  const registry = useMemo(() => slotRegistry ?? createSlotRegistry(), [slotRegistry]);

  const getTermSize = () => {
    const tty = stdout as Partial<NodeJS.WriteStream>;
    return {
      cols: Math.max(20, tty.columns || Number(process.env.COLUMNS) || 80),
      rows: Math.max(12, tty.rows || 24),
    };
  };

  const [size, setSize] = useState(getTermSize);
  const [miniMode, setMiniMode] = useState(initialMini);
  const [themeName, setThemeName] = useState(initialThemeName);
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialThemeMode);
  const [mono, setMono] = useState(initialMono);
  const [agyMode, setAgyMode] = useState<AgyMode>(initialMode);
  const initialBaseModel = useMemo(
    () => splitModelIdAndEffort(initialModel).baseModelId || initialModel,
    [initialModel],
  );
  const [modelId, setModelId] = useState(initialBaseModel);
  const [effort, setEffort] = useState<AgyEffort>(initialEffort);
  const [soundEnabled, setSoundEnabled] = useState(initialSound);
  const [animations, setAnimations] = useState(initialAnimations);
  const [sidebarPref, setSidebarPref] = useState<"auto" | "show" | "hide">(initialSidebar);
  const [diffPref, setDiffPref] = useState<"auto" | DiffViewMode>(initialDiffView);
  const [showThinking, setShowThinking] = useState(initialShowThinking);
  const [rightPaneMode, setRightPaneMode] = useState<ActiveRightPane>("sidebar");
  const [shellFocused, setShellFocused] = useState(false);

  // Prompt & Autocomplete
  const [input, setInput] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [acIndex, setAcIndex] = useState(0);
  const [workspaceFiles, setWorkspaceFiles] = useState<string[]>([]);
  const [acpCommands, setAcpCommands] = useState<AcpSlashCommand[]>([]);

  // Session & Transcript
  const [isBusy, setIsBusy] = useState(false);
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [staticEpoch, setStaticEpoch] = useState(0);
  const [streamingAssistant, setStreamingAssistant] = useState("");
  const [streamingReasoning, setStreamingReasoning] = useState("");
  const [transcriptScroll, setTranscriptScroll] = useState(0);
  const [transcriptMetrics, setTranscriptMetrics] = useState({ contentHeight: 0, viewportHeight: 0 });
  const transcriptViewportRef = useRef<DOMElement | null>(null);
  const transcriptContentRef = useRef<DOMElement | null>(null);
  const maxScrollRef = useRef(0);
  const viewportHeightRef = useRef(12);
  const [sessionTitle, setSessionTitle] = useState("AGY Session");
  const [titleShimmer, setTitleShimmer] = useState(false);
  const [transportLabel, setTransportLabel] = useState(disableAcp ? "stream-json" : "acp (connecting)");
  const [contextUsed, setContextUsed] = useState(0);
  const [contextSize, setContextSize] = useState(0);
  const [activePermission, setActivePermission] = useState<AcpPermissionRequest | null>(null);
  const [permIndex, setPermIndex] = useState(0);

  // Live Control-Plane Data
  const [models, setModels] = useState<AgyModelItem[]>([
    { id: initialBaseModel, label: stripModelEffortLabel(initialBaseModel) || initialBaseModel },
  ]);
  const [thoughtLevels, setThoughtLevels] = useState<AcpThoughtLevelOption[]>([]);
  const [supportsEffort, setSupportsEffort] = useState(true);
  const [usageGroups, setUsageGroups] = useState<AgyUsageGroup[]>([]);
  const [usageHistory, setUsageHistory] = useState<number[]>([0.75, 0.72, 0.68, 0.64, 0.61, 0.58]);
  const [mcpServers, setMcpServers] = useState<AgyMcpItem[]>([]);
  const [conversations, setConversations] = useState<AgyConversationItem[]>([]);
  const [selectedConvIdx, setSelectedConvIdx] = useState(0);
  const [modifiedFiles, setModifiedFiles] = useState<ModifiedFileStat[]>([]);

  // Integrated Shell Runner state
  const [shellEntries, setShellEntries] = useState<ShellEntry[]>([]);
  const [shellInput, setShellInput] = useState("");
  const [shellScroll, setShellScroll] = useState(0);

  // Modal Picker state
  const [modal, setModal] = useState<ModalKind>("none");
  const [modalQuery, setModalQuery] = useState("");
  const [modalIndex, setModalIndex] = useState(0);
  const [modalWindowStart, setModalWindowStart] = useState<number | undefined>(undefined);

  // Mouse Hover state (Fullscreen SGR 1006)
  const [hoveredSidebarTarget, setHoveredSidebarTarget] = useState<SidebarHoverTarget | null>(null);
  const hoveredSidebarRef = useRef<SidebarHoverTarget | null>(null);
  const setHoverTarget = (next: SidebarHoverTarget | null) => {
    if (!sameSidebarHoverTarget(hoveredSidebarRef.current, next)) {
      hoveredSidebarRef.current = next;
      setHoveredSidebarTarget(next);
    }
  };

  // Toast
  const [toast, setToast] = useState<{ title?: string; message: string } | null>({
    message: `${mono ? "OK" : ICONS.connected} Theme: ${initialThemeName} (${initialThemeMode}) ${mono ? "-" : "\u00b7"} agy v1.6.4`,
  });

  const acpRef = useRef<AgyAcpClient | null>(null);
  const acpReadyRef = useRef(false);
  const acpPromptInFlightRef = useRef(false);
  const bootstrappingAcpRef = useRef(false);
  const switchingModelRef = useRef(false);
  const isBusyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const turnCancelledRef = useRef(false);
  const acpTurnHadOutputRef = useRef(false);
  const unmountedRef = useRef(false);
  const activeShellChildrenRef = useRef<Set<ChildProcess>>(new Set());
  const fallbackConvIdRef = useRef<string | undefined>(resumeConversationId);
  const streamingAssistantRef = useRef("");
  const streamingReasoningRef = useRef("");
  const soundEnabledRef = useRef(soundEnabled);
  const monoRef = useRef(mono);
  const agyModeRef = useRef(agyMode);
  const modelIdRef = useRef(modelId);
  const effortRef = useRef(effort);
  const titleShimmerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(1);

  soundEnabledRef.current = soundEnabled;
  monoRef.current = mono;
  agyModeRef.current = agyMode;
  modelIdRef.current = modelId;
  effortRef.current = effort;

  const terminateShellChildren = () => {
    for (const child of activeShellChildrenRef.current) {
      try {
        if (!child.killed && child.exitCode === null && child.signalCode === null) {
          if (process.platform === "win32" && child.pid !== undefined) {
            spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
              stdio: "ignore",
              windowsHide: true,
              timeout: 2000,
            });
          } else if (process.platform !== "win32" && child.pid !== undefined) {
            try {
              process.kill(-child.pid, "SIGTERM");
            } catch {
              // Fall back to signaling the direct child below
            }
          }
          if (!child.killed && child.exitCode === null && child.signalCode === null) {
            child.kill();
          }
        }
      } catch {
        // Ignore if child already exited
      }
    }
    activeShellChildrenRef.current.clear();
  };

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      turnCancelledRef.current = true;
      abortRef.current?.abort();
      terminateShellChildren();
    };
  }, []);

  const persist = (patch: Partial<AgyTuiConfig>) => {
    saveConfig(patch);
  };

  const showNotice = (message: string, title?: string) => {
    if (unmountedRef.current) return;
    setToast({ title, message: monoRef.current ? monoSanitize(message) : message });
  };

  const triggerTitleShimmer = (durationMs = 2400) => {
    setTitleShimmer(true);
    if (titleShimmerTimerRef.current) clearTimeout(titleShimmerTimerRef.current);
    titleShimmerTimerRef.current = setTimeout(() => {
      setTitleShimmer(false);
      titleShimmerTimerRef.current = null;
    }, durationMs);
  };

  const notifyAttention = (event: SoundEvent) => {
    dispatchAttentionNotification(
      event,
      {
        enabled: soundEnabledRef.current,
        volume: initialSoundVolume,
        customSoundPath: initialCustomSoundPath,
        mono: monoRef.current,
      },
      notificationWriter,
    );
  };

  const pushMessage = (entry: Omit<ChatEntry, "id">): string => {
    const id = String(nextId.current++);
    setMessages((prev) => [...prev, { ...entry, id }]);
    setTranscriptScroll(0);
    return id;
  };

  const flushStreamingBuffers = () => {
    if (unmountedRef.current) return;
    const reason = streamingReasoningRef.current;
    const assist = streamingAssistantRef.current;
    if (reason) {
      streamingReasoningRef.current = "";
      setStreamingReasoning("");
      pushMessage({ role: "reasoning", text: reason });
    }
    if (assist) {
      streamingAssistantRef.current = "";
      setStreamingAssistant("");
      pushMessage({ role: "assistant", text: assist });
    }
  };

  const setInputWithCursor = (next: string, nextPos = next.length) => {
    setInput(next);
    setCursorPos(Math.max(0, Math.min(next.length, nextPos)));
  };

  const recordFileDiff = (filePath: string, diffText: string) => {
    const parsed = parseUnifiedDiff(diffText, filePath);
    setModifiedFiles((prev) => {
      const existing = prev.find((f) => f.path === parsed.path);
      if (existing) {
        return prev.map((f) =>
          f.path === parsed.path
            ? { ...f, additions: f.additions + parsed.additions, deletions: f.deletions + parsed.deletions }
            : f,
        );
      }
      return [...prev, { path: parsed.path, additions: parsed.additions, deletions: parsed.deletions }];
    });
  };

  const handleMouseEventRef = useRef<(mouse: MouseEvent) => void>(() => {});

  // Intercept SGR 1006 mouse packets before Ink v8 drops non-key CSI sequences
  useEffect(() => {
    if (!isRawModeSupported || miniMode || !stdin) return;
    return attachSgrMouseInterceptor(stdin, (ev) => {
      handleMouseEventRef.current(ev);
    });
  }, [stdin, isRawModeSupported, miniMode]);

  // Terminal resize listener
  useEffect(() => {
    const onResize = () => setSize(getTermSize());
    stdout.on("resize", onResize);
    return () => {
      stdout.off("resize", onResize);
    };
  }, [stdout]);

  // SGR 1006 mouse tracking lifecycle (Fullscreen only — preserves --mini native scrollback)
  useEffect(() => {
    const tty = stdout as Partial<NodeJS.WriteStream>;
    if (!tty.isTTY) return;
    if (miniMode) {
      stdout.write(DISABLE_SGR_MOUSE);
      return;
    }
    stdout.write(ENABLE_SGR_MOUSE);
    return () => {
      stdout.write(DISABLE_SGR_MOUSE);
    };
  }, [miniMode, stdout]);

  // Toast auto-dismiss (5s)
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Scan workspace files & fetch control-plane data asynchronously on startup
  useEffect(() => {
    if (disableControlPlane) return;
    setWorkspaceFiles(scanWorkspaceFiles(process.cwd(), 250));
    let cancelled = false;

    void fetchAgyModels().then((list) => {
      if (!cancelled && list.length > 0) setModels(normalizeBaseModels(list));
    });
    void fetchAgyUsage().then((groups) => {
      if (!cancelled && groups.length > 0) {
        setUsageGroups(groups);
        const fracs = groups.flatMap((g) => g.buckets.map((b) => b.remainingFraction));
        if (fracs.length > 0) {
          setUsageHistory((prev) => [...prev.slice(-20), ...fracs]);
        }
      }
    });
    void fetchAgyMcpServers().then((list) => {
      if (!cancelled) setMcpServers(list);
    });
    void fetchAgyConversations().then((list) => {
      if (!cancelled) setConversations(list);
    });

    return () => {
      cancelled = true;
    };
  }, [disableControlPlane]);

  // Persistent ACP stdio connection lifecycle
  useEffect(() => {
    if (disableAcp) return;
    const client = new AgyAcpClient({
      sessionOptions: {
        sandbox,
        dangerouslySkipPermissions,
      },
      cwd: process.cwd(),
      ...acpClientOptions,
    });
    acpRef.current = client;

    const unsubscribe = client.onEvent((ev) => {
      if (unmountedRef.current) return;
      if (ev.type === "connected") {
        setTransportLabel(`acp v${ev.agentVersion}`);
      } else if (ev.type === "session_ready") {
        acpReadyRef.current = true;
        if (ev.models.length > 0) {
          setModels(normalizeBaseModels(ev.models.map((m) => ({ id: m.modelId, label: m.name }))));
        }
        if (ev.thoughtLevels && ev.thoughtLevels.length > 0) {
          setThoughtLevels(ev.thoughtLevels);
          setSupportsEffort(true);
        } else if (ev.hasThoughtLevel === false) {
          setThoughtLevels([]);
          setSupportsEffort(false);
        }
      } else if (ev.type === "commands_update") {
        setAcpCommands(ev.commands);
      } else if (ev.type === "usage_update") {
        setContextUsed(ev.used);
        setContextSize(ev.size);
      } else if (ev.type === "mode_update") {
        if (bootstrappingAcpRef.current || switchingModelRef.current) return;
        if (ev.modeId === "auto" || ev.modeId === "plan" || ev.modeId === "accept-edits") {
          setAgyMode(ev.modeId);
        }
      } else if (ev.type === "model_update") {
        if (bootstrappingAcpRef.current || switchingModelRef.current) return;
        const nextBase = splitModelIdAndEffort(ev.modelId).baseModelId;
        if (nextBase) setModelId(nextBase);
      } else if (ev.type === "effort_update") {
        if (bootstrappingAcpRef.current || switchingModelRef.current) return;
        if (EFFORT_LEVELS.includes(ev.effort as AgyEffort)) {
          setEffort(ev.effort as AgyEffort);
        }
      } else if (ev.type === "thought_levels_update") {
        setThoughtLevels(ev.levels);
        setSupportsEffort(ev.levels.length > 0);
        if (
          !bootstrappingAcpRef.current &&
          !switchingModelRef.current &&
          ev.currentEffort &&
          EFFORT_LEVELS.includes(ev.currentEffort as AgyEffort)
        ) {
          setEffort(ev.currentEffort as AgyEffort);
          persist({ effort: ev.currentEffort as AgyEffort });
        }
      } else if (ev.type === "title_update") {
        setSessionTitle(ev.title);
        triggerTitleShimmer(2400);
      } else if (ev.type === "text_delta") {
        acpTurnHadOutputRef.current = true;
        if (streamingReasoningRef.current) {
          const reason = streamingReasoningRef.current;
          streamingReasoningRef.current = "";
          setStreamingReasoning("");
          pushMessage({ role: "reasoning", text: reason });
        }
        streamingAssistantRef.current += ev.text;
        setStreamingAssistant(streamingAssistantRef.current);
      } else if (ev.type === "reasoning_delta") {
        acpTurnHadOutputRef.current = true;
        streamingReasoningRef.current += ev.text;
        setStreamingReasoning(streamingReasoningRef.current);
      } else if (ev.type === "tool_start") {
        acpTurnHadOutputRef.current = true;
        flushStreamingBuffers();
        pushMessage({
          role: "tool",
          toolCallId: ev.id,
          toolName: ev.tool,
          toolTarget: ev.target,
          text: ev.target ? `${ev.tool} ${ev.target}` : ev.tool,
          status: ev.status ?? "in_progress",
        });
      } else if (ev.type === "tool_update") {
        acpTurnHadOutputRef.current = true;
        setMessages((prev) => {
          let matchIdx = -1;
          for (let i = prev.length - 1; i >= 0; i--) {
            if (prev[i].role === "tool" && prev[i].toolCallId === ev.id) {
              matchIdx = i;
              break;
            }
          }
          if (matchIdx === -1) {
            const id = String(nextId.current++);
            const label = ev.title ?? "tool";
            const text = ev.target && !label.includes(ev.target) ? `${label} ${ev.target}` : label;
            return [
              ...prev,
              {
                id,
                role: "tool",
                toolCallId: ev.id,
                toolName: label,
                toolTarget: ev.target,
                text,
                status: ev.status ?? "in_progress",
              },
            ];
          }
          const entry = prev[matchIdx];
          const nextToolName = ev.title ?? entry.toolName ?? "tool";
          const nextTarget = ev.target ?? entry.toolTarget;
          const nextText =
            ev.title || ev.target
              ? nextTarget && !nextToolName.includes(nextTarget)
                ? `${nextToolName} ${nextTarget}`
                : nextToolName
              : entry.text;
          const next = [...prev];
          next[matchIdx] = {
            ...entry,
            toolName: nextToolName,
            toolTarget: nextTarget,
            text: nextText,
            status: ev.status ?? entry.status,
          };
          return next;
        });
      } else if (ev.type === "tool_diff") {
        acpTurnHadOutputRef.current = true;
        flushStreamingBuffers();
        recordFileDiff(ev.path, ev.diff);
        pushMessage({ role: "diff", path: ev.path, text: ev.diff });
      } else if (ev.type === "permission_request") {
        acpTurnHadOutputRef.current = true;
        setActivePermission(ev.request);
        setPermIndex(0);
        notifyAttention("permission");
      } else if (ev.type === "error") {
        showNotice(ev.message, "AGY ACP");
        notifyAttention("error");
      } else if (ev.type === "disconnected") {
        acpReadyRef.current = false;
        setTransportLabel("stream-json (fallback)");
      }
    });

    void (async () => {
      const initMode = agyModeRef.current;
      const initModel = modelIdRef.current;
      const initEffort = effortRef.current;
      bootstrappingAcpRef.current = true;
      try {
        await client.initialize();
        let targetResumeId = resumeConversationId;
        if (!targetResumeId && continueRecent) {
          const recent = await fetchAgyConversations();
          if (recent.length > 0) targetResumeId = recent[0].id;
        }
        if (targetResumeId) {
          await client.resumeSession(targetResumeId);
          acpReadyRef.current = true;
          showNotice(`Resumed ${targetResumeId.slice(0, 8)}`);
        } else {
          await client.newSession();
        }
        await client.setMode(initMode);
        const modelCfg = await client.setModel(initModel);
        if (modelCfg?.hasThoughtLevel === false) {
          setSupportsEffort(false);
          setThoughtLevels([]);
        } else {
          const levels = modelCfg?.thoughtLevels;
          if (levels && levels.length > 0) {
            setSupportsEffort(true);
            setThoughtLevels(levels);
          }
          if (!levels || levels.length === 0 || levels.some((l) => l.value === initEffort)) {
            await client.setEffort(initEffort);
          } else {
            const fallback =
              modelCfg?.currentEffort && EFFORT_LEVELS.includes(modelCfg.currentEffort as AgyEffort)
                ? (modelCfg.currentEffort as AgyEffort)
                : EFFORT_LEVELS.includes(levels[0].value as AgyEffort)
                  ? (levels[0].value as AgyEffort)
                  : initEffort;
            setEffort(fallback);
            persist({ effort: fallback });
          }
        }
      } catch {
        acpReadyRef.current = false;
        if (!unmountedRef.current) {
          setTransportLabel("stream-json (fallback)");
        }
      } finally {
        bootstrappingAcpRef.current = false;
      }
    })();

    return () => {
      if (titleShimmerTimerRef.current) {
        clearTimeout(titleShimmerTimerRef.current);
        titleShimmerTimerRef.current = null;
      }
      unsubscribe();
      client.close();
      acpRef.current = null;
      acpReadyRef.current = false;
    };
  }, [disableAcp, sandbox, dangerouslySkipPermissions, resumeConversationId, continueRecent]);

  // Resolved themes (35+ built-in + custom JSON)
  const theme = useMemo(
    () => resolveNamedTheme(themeName, themeMode, "root", customThemes),
    [themeName, themeMode, customThemes],
  );
  const dialogTheme = useMemo(
    () => resolveNamedTheme(themeName, themeMode, "dialog", customThemes),
    [themeName, themeMode, customThemes],
  );

  const hueKey = AGY_MODE_ACCENT[agyMode].hue;
  const accentColor: string = theme.hue[hueKey]["400"];
  const bgBase: string = theme.background.base;
  const bgRaised: string = theme.background.raised.base;
  const bgRaisedHigh: string = theme.background.raised.high;
  const textBase: string = theme.text.base;
  const textMuted: string = theme.text.muted;

  const activeModelDisplay = useMemo(() => {
    const baseId = splitModelIdAndEffort(modelId).baseModelId;
    const found = models.find(
      (m) =>
        m.id === modelId ||
        m.label === modelId ||
        splitModelIdAndEffort(m.id).baseModelId === baseId,
    );
    const rawLabel = found ? found.label : baseId;
    return stripModelEffortLabel(rawLabel) || baseId;
  }, [models, modelId]);

  const displayedEffort = supportsEffort ? effort : "";

  const diffMode = resolveDiffViewMode(size.cols, diffPref);
  const showSidebar =
    !miniMode &&
    (messages.length > 0 || sidebarPref === "show" || rightPaneMode !== "sidebar") &&
    shouldAutoShowSidebar(size.cols, 0, sidebarPref, false);
  const sidebarWidth = clampSidebarWidth(LAYOUT.SIDEBAR_DEFAULT_WIDTH, size.cols);
  const mainWidth = showSidebar ? Math.max(24, size.cols - sidebarWidth) : size.cols;

  const badge = dangerouslySkipPermissions
    ? { label: AGY_FLAG_BADGES.skipPermissions.label, color: theme.hue.red["400"] as string }
    : sandbox
      ? { label: AGY_FLAG_BADGES.sandbox.label, color: theme.hue.orange["400"] as string }
      : undefined;

  // Combined slash commands (built-in + live ACP)
  const allCommands = useMemo(() => {
    const map = new Map<string, SlashCommandEntry>();
    for (const c of BUILTIN_SLASH_COMMANDS) map.set(c.name, c);
    for (const c of acpCommands) {
      if (!map.has(c.name)) map.set(c.name, c);
    }
    return [...map.values()];
  }, [acpCommands]);

  const autocomplete = useMemo(
    () =>
      modal === "none" && !shellFocused && !activePermission
        ? computeAutocomplete(input, allCommands, workspaceFiles, 8)
        : null,
    [input, allCommands, workspaceFiles, modal, shellFocused, activePermission],
  );

  useEffect(() => {
    setAcIndex(0);
  }, [autocomplete?.trigger, autocomplete?.query]);

  // Modal options list
  const modalOptions: PickerOption[] = useMemo(() => {
    const q = modalQuery.trim().toLowerCase();
    const filter = (opts: PickerOption[]) =>
      !q
        ? opts
        : opts.filter(
            (o) =>
              o.label.toLowerCase().includes(q) ||
              (o.detail && o.detail.toLowerCase().includes(q)) ||
              o.id.toLowerCase().includes(q),
          );

    if (modal === "command") {
      return filter(
        BUILTIN_SLASH_COMMANDS.map((c) => ({
          id: c.name,
          label: c.name,
          detail: c.description,
        })),
      );
    }
    if (modal === "model") {
      return filter(
        models.map((m) => ({
          id: m.id,
          label: m.label,
          detail: m.id,
          badge: m.id === modelId ? "active" : undefined,
        })),
      );
    }
    if (modal === "effort") {
      const options =
        thoughtLevels.length > 0
          ? thoughtLevels.map((lvl) => ({
              id: lvl.value,
              label: lvl.value,
              detail: lvl.name !== lvl.value ? lvl.name : undefined,
              badge: lvl.value === effort ? "active" : undefined,
            }))
          : EFFORT_LEVELS.map((lvl) => ({
              id: lvl,
              label: lvl,
              badge: lvl === effort ? "active" : undefined,
            }));
      return filter(options);
    }
    if (modal === "theme") {
      return filter(
        listAvailableThemes(customThemes).map((name) => ({
          id: name,
          label: name,
          detail: customThemes[name] ? "custom" : "built-in",
          badge: name === themeName ? themeMode : undefined,
        })),
      );
    }
    if (modal === "sessions") {
      return filter(
        conversations.map((c) => ({
          id: c.id,
          label: c.title,
          detail: `${c.modified} · ${c.size}`,
          badge: c.status,
        })),
      );
    }
    return [];
  }, [modal, modalQuery, models, modelId, effort, thoughtLevels, customThemes, themeName, themeMode, conversations]);

  useEffect(() => {
    setModalIndex(0);
    setModalWindowStart(undefined);
  }, [modal, modalQuery]);

  const openModal = (kind: ModalKind) => {
    setModal(kind);
    setModalQuery("");
    setModalIndex(0);
    setModalWindowStart(undefined);
    if (kind === "sessions") {
      void fetchAgyConversations().then((list) => setConversations(list));
    }
  };

  const cycleMode = () => {
    setAgyMode((prev) => {
      const next = AGY_MODES[(AGY_MODES.indexOf(prev) + 1) % AGY_MODES.length];
      persist({ mode: next });
      void acpRef.current?.setMode(next);
      showNotice(`Mode switched: ${next}`);
      return next;
    });
  };

  const runShellCommand = (cmd: string) => {
    const trimmed = cmd.trim();
    if (!trimmed) return;
    const entryId = String(nextId.current++);
    setShellEntries((prev) => [
      ...prev.slice(-15),
      { id: entryId, command: trimmed, output: [], running: true },
    ]);
    setShellScroll(0);

    const shellBin = process.platform === "win32" ? "powershell.exe" : process.env.SHELL || "/bin/sh";
    const shellArgs =
      process.platform === "win32"
        ? ["-NoProfile", "-Command", trimmed]
        : ["-lc", trimmed];

    const child = spawn(shellBin, shellArgs, {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      detached: process.platform !== "win32",
    });
    activeShellChildrenRef.current.add(child);

    const append = (chunk: string) => {
      if (unmountedRef.current) return;
      const lines = chunk.replace(/\r/g, "").split("\n");
      setShellEntries((prev) =>
        prev.map((e) =>
          e.id === entryId
            ? { ...e, output: [...e.output, ...lines.filter((l, i) => l || i < lines.length - 1)].slice(-120) }
            : e,
        ),
      );
    };

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", append);
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", append);
    child.on("close", (code) => {
      activeShellChildrenRef.current.delete(child);
      if (unmountedRef.current) return;
      setShellEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, running: false, exitCode: code } : e)),
      );
    });
    child.on("error", (err) => {
      activeShellChildrenRef.current.delete(child);
      if (unmountedRef.current) return;
      append(`Error: ${err.message}`);
      setShellEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, running: false, exitCode: 1 } : e)),
      );
    });
  };

  const applyModelChange = (
    nextModel: string,
    displayLabel: string,
    explicitEffort?: AgyEffort,
  ) => {
    const targetEffort = explicitEffort ?? effortRef.current;
    setModelId(nextModel);
    if (explicitEffort && EFFORT_LEVELS.includes(explicitEffort)) {
      setEffort(explicitEffort);
      persist({ model: nextModel, effort: explicitEffort });
    } else {
      persist({ model: nextModel });
    }
    const client = acpRef.current;
    if (!client || !acpReadyRef.current) {
      showNotice(
        explicitEffort ? `Model: ${displayLabel} (effort: ${explicitEffort})` : `Model: ${displayLabel}`,
      );
      return;
    }
    switchingModelRef.current = true;
    void (async () => {
      try {
        const modelCfg = await client.setModel(nextModel);
        if (modelCfg?.hasThoughtLevel === false) {
          setSupportsEffort(false);
          setThoughtLevels([]);
          showNotice(`Model: ${displayLabel}`);
          return;
        }
        const levels = modelCfg?.thoughtLevels;
        if (levels && levels.length > 0) {
          setSupportsEffort(true);
          setThoughtLevels(levels);
        }
        if (!levels || levels.length === 0 || levels.some((l) => l.value === targetEffort)) {
          await client.setEffort(targetEffort);
          showNotice(
            explicitEffort
              ? `Model: ${displayLabel} (effort: ${targetEffort})`
              : `Model: ${displayLabel}`,
          );
        } else {
          const fallback =
            modelCfg?.currentEffort && EFFORT_LEVELS.includes(modelCfg.currentEffort as AgyEffort)
              ? (modelCfg.currentEffort as AgyEffort)
              : EFFORT_LEVELS.includes(levels[0].value as AgyEffort)
                ? (levels[0].value as AgyEffort)
                : targetEffort;
          setEffort(fallback);
          persist({ effort: fallback });
          showNotice(`Model: ${displayLabel} (effort: ${fallback})`);
        }
      } finally {
        switchingModelRef.current = false;
      }
    })();
  };

  const toggleThinking = (explicit?: boolean) => {
    setShowThinking((prev) => {
      const next = explicit !== undefined ? explicit : !prev;
      persist({ showThinking: next });
      showNotice(`Thinking sequence: ${next ? "visible" : "hidden"}`);
      setStaticEpoch((ep) => ep + 1);
      return next;
    });
  };

  const executeSlashCommand = async (raw: string): Promise<boolean> => {
    const [cmd, ...rest] = raw.trim().split(/\s+/);
    const arg = rest.join(" ").trim();

    if (cmd === "/quit" || cmd === "/exit") {
      turnCancelledRef.current = true;
      abortRef.current?.abort();
      terminateShellChildren();
      acpRef.current?.close();
      exit();
      return true;
    }
    if (cmd === "/mode") {
      if (arg === "auto" || arg === "plan" || arg === "accept-edits") {
        setAgyMode(arg);
        persist({ mode: arg });
        void acpRef.current?.setMode(arg);
        showNotice(`Mode: ${arg}`);
      } else {
        cycleMode();
      }
      return true;
    }
    if (cmd === "/model") {
      if (arg) {
        const { baseModelId, embeddedEffort } = splitModelIdAndEffort(arg);
        const nextModel = baseModelId || arg;
        const explicitEffort =
          embeddedEffort && EFFORT_LEVELS.includes(embeddedEffort) ? embeddedEffort : undefined;
        applyModelChange(nextModel, nextModel, explicitEffort);
      } else {
        openModal("model");
      }
      return true;
    }
    if (cmd === "/effort") {
      if (EFFORT_LEVELS.includes(arg as AgyEffort)) {
        setEffort(arg as AgyEffort);
        persist({ effort: arg as AgyEffort });
        void acpRef.current?.setEffort(arg);
        showNotice(`Effort: ${arg}`);
      } else {
        openModal("effort");
      }
      return true;
    }
    if (cmd === "/theme") {
      if (arg) {
        const available = listAvailableThemes(customThemes);
        if (!available.includes(arg)) {
          showNotice(`Unknown theme "${arg}" — use /theme to browse ${available.length} themes`, "Theme");
          return true;
        }
        setThemeName(arg);
        persist({ theme: arg });
        showNotice(`Theme: ${arg} (${themeMode})`);
      } else {
        openModal("theme");
      }
      return true;
    }
    if (cmd === "/dark" || cmd === "/light") {
      const next: ThemeMode = cmd === "/light" ? "light" : "dark";
      setThemeMode(next);
      persist({ themeMode: next });
      showNotice(`Theme mode: ${themeName} (${next})`);
      return true;
    }
    if (cmd === "/sessions" || cmd === "/resume") {
      if (arg && acpRef.current) {
        try {
          await acpRef.current.resumeSession(arg);
          showNotice(`Resumed session ${arg.slice(0, 8)}`);
        } catch (err) {
          showNotice(err instanceof Error ? err.message : "Failed to resume", "Resume Error");
        }
      } else {
        openModal("sessions");
      }
      return true;
    }
    if (cmd === "/pane") {
      const order: ActiveRightPane[] = ["sidebar", "agentview", "shell"];
      const next = order[(order.indexOf(rightPaneMode) + 1) % order.length];
      setRightPaneMode(next);
      setSidebarPref("show");
      setShellFocused(next === "shell");
      showNotice(`Right pane: ${next}`);
      return true;
    }
    if (cmd === "/shell") {
      setRightPaneMode("shell");
      setSidebarPref("show");
      setShellFocused(true);
      if (arg) runShellCommand(arg);
      return true;
    }
    if (cmd === "/diff") {
      const order: Array<"auto" | DiffViewMode> = ["auto", "split", "unified"];
      const next = order[(order.indexOf(diffPref) + 1) % order.length];
      setDiffPref(next);
      persist({ diffView: next });
      showNotice(`Diff view: ${next}`);
      return true;
    }
    if (cmd === "/thinking" || cmd === "/think") {
      const lower = arg.toLowerCase();
      if (lower === "hide" || lower === "off" || lower === "false") {
        toggleThinking(false);
      } else if (lower === "show" || lower === "on" || lower === "true") {
        toggleThinking(true);
      } else {
        toggleThinking();
      }
      return true;
    }
    if (cmd === "/sound") {
      const next = !soundEnabled;
      setSoundEnabled(next);
      persist({ sound: next });
      showNotice(`Attention notifications: ${next ? "ON (opt-in)" : "OFF"}`);
      return true;
    }
    if (cmd === "/animations") {
      const next = !animations;
      setAnimations(next);
      persist({ animations: next });
      showNotice(`Animations: ${next ? "ON" : "OFF (reduced motion)"}`);
      return true;
    }
    if (cmd === "/mono") {
      setMono((prev) => !prev);
      return true;
    }
    if (cmd === "/mini") {
      setMiniMode((prev) => !prev);
      return true;
    }
    if (cmd === "/clear") {
      setMessages([]);
      setModifiedFiles([]);
      setStaticEpoch((prev) => prev + 1);
      showNotice("Conversation cleared");
      return true;
    }
    if (cmd === "/help") {
      pushMessage({
        role: "system",
        text: "Commands: /model /effort /theme /dark /light /mode /sessions /pane /shell /diff /sound /animations /mini /mono /clear /exit | Keys: Tab mode/complete, Ctrl+P palette, Ctrl+B sidebar, Ctrl+] pane, Ctrl+T shell, PgUp/PgDn scroll, Ctrl+C quit",
      });
      return true;
    }
    return false;
  };

  const resumeConversation = (id: string, title?: string) => {
    const label = (title ?? id).slice(0, 32);
    if (acpRef.current && acpReadyRef.current) {
      void acpRef.current
        .resumeSession(id)
        .then(() => {
          setSessionTitle(label);
          triggerTitleShimmer(1800);
          showNotice(`Resumed: ${label}`);
        })
        .catch((e) => showNotice(e instanceof Error ? e.message : "Resume failed", "Session"));
    } else {
      fallbackConvIdRef.current = id;
      setSessionTitle(label);
      showNotice(`Session set: ${id.slice(0, 8)} (stream-json)`);
    }
  };

  const handleSubmit = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setInputWithCursor("");

    if (trimmed.startsWith("/")) {
      const handled = await executeSlashCommand(trimmed);
      if (handled) return;
    }

    if (isBusyRef.current) return;
    isBusyRef.current = true;

    pushMessage({ role: "user", text: trimmed });
    if (messages.length === 0) {
      setSessionTitle(trimmed.slice(0, 32));
      triggerTitleShimmer(1800);
    }

    turnCancelledRef.current = false;
    acpTurnHadOutputRef.current = false;
    setIsBusy(true);
    streamingAssistantRef.current = "";
    streamingReasoningRef.current = "";
    setStreamingAssistant("");
    setStreamingReasoning("");

    const finishTurn = () => {
      isBusyRef.current = false;
      if (!unmountedRef.current) setIsBusy(false);
    };

    // 1. Primary Transport: Persistent ACP stdio
    if (acpRef.current && acpReadyRef.current) {
      acpPromptInFlightRef.current = true;
      try {
        const stopReason = await acpRef.current.prompt(trimmed);
        flushStreamingBuffers();
        const normalizedStop = stopReason.trim().toLowerCase();
        const wasCancelled =
          turnCancelledRef.current ||
          normalizedStop === "cancelled" ||
          normalizedStop === "canceled";
        if (wasCancelled) {
          showNotice("Turn cancelled");
        } else {
          notifyAttention("done");
        }
        finishTurn();
        return;
      } catch (err) {
        flushStreamingBuffers();
        const msg = err instanceof Error ? err.message : String(err);
        if (turnCancelledRef.current || unmountedRef.current) {
          if (!unmountedRef.current) {
            showNotice("Turn cancelled");
          }
          finishTurn();
          return;
        }
        if (acpTurnHadOutputRef.current) {
          pushMessage({ role: "error", text: `ACP stream interrupted: ${msg}` });
          showNotice(msg.slice(0, 64), "AGY ACP");
          notifyAttention("error");
          finishTurn();
          return;
        }
        showNotice(`ACP fallback -> stream-json (${msg.slice(0, 48)})`, "Transport");
      } finally {
        acpPromptInFlightRef.current = false;
      }
    }

    if (turnCancelledRef.current || unmountedRef.current) {
      if (!unmountedRef.current) {
        showNotice("Turn cancelled");
      }
      finishTurn();
      return;
    }

    // 2. Fallback Transport: NDJSON stream-json
    const controller = new AbortController();
    abortRef.current = controller;
    let showedCancelNotice = false;

    try {
      await fallbackStreamRunner(
        trimmed,
        {
          mode: agyMode,
          model: modelId,
          effort,
          continueRecent: continueRecent && !fallbackConvIdRef.current,
          conversationId: fallbackConvIdRef.current ?? resumeConversationId,
          sandbox,
          dangerouslySkipPermissions,
        },
        (event) => {
          if (unmountedRef.current) return;
          if (event.type === "session_init") {
            fallbackConvIdRef.current = event.conversationId;
          } else if (event.type === "text_delta") {
            if (streamingReasoningRef.current) {
              const reason = streamingReasoningRef.current;
              streamingReasoningRef.current = "";
              setStreamingReasoning("");
              pushMessage({ role: "reasoning", text: reason });
            }
            streamingAssistantRef.current += event.text;
            setStreamingAssistant(streamingAssistantRef.current);
          } else if (event.type === "reasoning_delta") {
            streamingReasoningRef.current += event.text;
            setStreamingReasoning(streamingReasoningRef.current);
          } else if (event.type === "tool_start") {
            flushStreamingBuffers();
            pushMessage({
              role: "tool",
              toolName: event.tool,
              toolTarget: event.target,
              text: event.target ? `${event.tool} ${event.target}` : event.tool,
              status: "in_progress",
            });
          } else if (event.type === "tool_diff") {
            flushStreamingBuffers();
            recordFileDiff(event.path, event.diff);
            pushMessage({ role: "diff", path: event.path, text: event.diff });
          } else if (event.type === "usage_update") {
            if (typeof event.inputTokens === "number") {
              setContextUsed(event.inputTokens + (event.outputTokens ?? 0));
            }
          } else if (event.type === "error") {
            flushStreamingBuffers();
            if (turnCancelledRef.current || controller.signal.aborted) {
              if (!showedCancelNotice) {
                showedCancelNotice = true;
                showNotice("Turn cancelled");
              }
            } else {
              pushMessage({ role: "error", text: event.message });
              showNotice(event.message, "AGY Error");
              notifyAttention("error");
            }
          } else if (event.type === "turn_done") {
            flushStreamingBuffers();
            if (!turnCancelledRef.current && !controller.signal.aborted) {
              notifyAttention("done");
            }
          }
        },
        controller.signal,
      );
      if ((turnCancelledRef.current || controller.signal.aborted) && !showedCancelNotice && !unmountedRef.current) {
        showNotice("Turn cancelled");
      }
    } catch (err) {
      flushStreamingBuffers();
      if (turnCancelledRef.current || controller.signal.aborted) {
        if (!showedCancelNotice && !unmountedRef.current) {
          showNotice("Turn cancelled");
        }
      } else if (!unmountedRef.current) {
        const msg = err instanceof Error ? err.message : String(err);
        pushMessage({ role: "error", text: msg });
        showNotice(msg, "AGY Error");
        notifyAttention("error");
      }
    } finally {
      flushStreamingBuffers();
      abortRef.current = null;
      finishTurn();
    }
  };

  const handleModalSelect = (opt: PickerOption) => {
    const kind = modal;
    setModal("none");
    if (kind === "command") {
      void executeSlashCommand(opt.id);
    } else if (kind === "model") {
      const { baseModelId, embeddedEffort } = splitModelIdAndEffort(opt.id);
      const nextModel = baseModelId || opt.id;
      const cleanLabel = stripModelEffortLabel(opt.label) || nextModel;
      const explicitEffort =
        embeddedEffort && EFFORT_LEVELS.includes(embeddedEffort) ? embeddedEffort : undefined;
      applyModelChange(nextModel, cleanLabel, explicitEffort);
    } else if (kind === "effort") {
      const next = opt.id as AgyEffort;
      setEffort(next);
      persist({ effort: next });
      void acpRef.current?.setEffort(next);
      showNotice(`Effort: ${next}`);
    } else if (kind === "theme") {
      setThemeName(opt.id);
      persist({ theme: opt.id });
      showNotice(`Theme: ${opt.id} (${themeMode})`);
    } else if (kind === "sessions") {
      resumeConversation(opt.id, opt.label);
    }
  };

  const cancelActiveTurn = () => {
    turnCancelledRef.current = true;
    if (activePermission) {
      acpRef.current?.respondPermission(activePermission.requestId, null);
      setActivePermission(null);
    }
    if (acpPromptInFlightRef.current) {
      acpRef.current?.cancel();
    }
    abortRef.current?.abort();
  };

  const handleMouseEvent = (mouse: MouseEvent) => {
    if (miniMode) return;

    // 1. Modal Picker active — mouse hover, wheel, click option, click close/outside
    if (modal !== "none") {
      setHoverTarget(null);
      const modalSize = modal === "sessions" ? "large" : "medium";
      const hasSubtitle = modal === "theme";
      const { start, maxVisible } = computePickerWindow(
        modalIndex,
        modalOptions.length,
        size.rows,
        modalWindowStart,
      );
      const visibleCount = Math.min(maxVisible, Math.max(0, modalOptions.length - start));

      if (mouse.action === "wheelUp" || mouse.action === "wheelDown") {
        if (modalOptions.length > 0) {
          const delta = mouse.action === "wheelUp" ? -1 : 1;
          const nextIdx = (modalIndex + delta + modalOptions.length) % modalOptions.length;
          setModalIndex(nextIdx);
          setModalWindowStart(undefined);
        }
        return;
      }

      const hit = hitTestModalPicker(mouse.x, mouse.y, {
        terminalWidth: size.cols,
        terminalHeight: size.rows,
        size: modalSize,
        hasSubtitle,
        visibleCount,
        closeLabel: "esc",
        mono,
      });

      if (mouse.action === "move") {
        if (hit.kind === "option") {
          const realIdx = start + hit.visibleIndex;
          if (realIdx >= 0 && realIdx < modalOptions.length && realIdx !== modalIndex) {
            setModalWindowStart(start);
            setModalIndex(realIdx);
          }
        }
        return;
      }

      if (mouse.action === "down" && mouse.button === "left") {
        if (hit.kind === "option") {
          const chosen = modalOptions[start + hit.visibleIndex];
          if (chosen) handleModalSelect(chosen);
        } else if (hit.kind === "close" || hit.kind === "outside") {
          setModal("none");
        }
      }
      return;
    }

    // 2. Right-pane Sidebar hit-testing (hover, click, wheel)
    if (showSidebar) {
      const localX = mouse.x - 1 - mainWidth;
      const localY = mouse.y - 1;
      const sidebarHeight = size.rows - 1;
      const insideSidebar =
        localX >= 0 && localX < sidebarWidth && localY >= 0 && localY < sidebarHeight;

      if (insideSidebar) {
        if (mouse.action === "wheelUp" || mouse.action === "wheelDown") {
          if (rightPaneMode === "shell") {
            setShellScroll((prev) =>
              mouse.action === "wheelUp" ? prev + 3 : Math.max(0, prev - 3),
            );
          } else if (rightPaneMode === "agentview" && conversations.length > 0) {
            const delta = mouse.action === "wheelUp" ? -1 : 1;
            setSelectedConvIdx((prev) => (prev + delta + conversations.length) % conversations.length);
          }
          return;
        }

        const target = hitTestSidebar(localX, localY, {
          width: sidebarWidth,
          height: sidebarHeight,
          paneMode: rightPaneMode,
          agyMode,
          effortLabel: displayedEffort,
          diffMode,
          hasContext: contextSize > 0,
          usageGroups,
          usageHistory,
          mcpServers,
          modifiedFiles,
          conversations,
        });

        if (mouse.action === "move") {
          setHoverTarget(target);
          return;
        }

        if (mouse.action === "down" && mouse.button === "left") {
          setHoverTarget(target);
          if (!target) return;

          if (target.kind === "tab") {
            setRightPaneMode(target.pane);
            setShellFocused(target.pane === "shell");
            if (target.pane === "agentview" && !disableControlPlane) {
              void fetchAgyConversations().then((list) => setConversations(list));
            }
          } else if (target.kind === "tab_cycle") {
            const order: ActiveRightPane[] = ["sidebar", "agentview", "shell"];
            const next = order[(order.indexOf(rightPaneMode) + 1) % order.length];
            setRightPaneMode(next);
            setShellFocused(next === "shell");
          } else if (target.kind === "title") {
            triggerTitleShimmer(1200);
            openModal("sessions");
          } else if (target.kind === "mode") {
            cycleMode();
          } else if (target.kind === "effort") {
            openModal("effort");
          } else if (target.kind === "diff") {
            const order: Array<"auto" | DiffViewMode> = ["auto", "split", "unified"];
            const next = order[(order.indexOf(diffPref) + 1) % order.length];
            setDiffPref(next);
            persist({ diffView: next });
            showNotice(`Diff view: ${next}`);
          } else if (target.kind === "model") {
            openModal("model");
          } else if (target.kind === "transport") {
            showNotice(`Transport: ${transportLabel}`);
          } else if (target.kind === "thinking") {
            toggleThinking();
          } else if (target.kind === "context") {
            const pct = contextSize > 0 ? Math.min(100, Math.round((contextUsed / contextSize) * 100)) : 0;
            showNotice(`Context: ${contextUsed}/${contextSize} (${pct}%)`);
          } else if (
            target.kind === "quota_header" ||
            target.kind === "quota_bucket" ||
            target.kind === "sparkline"
          ) {
            if (!disableControlPlane) {
              showNotice("Refreshing quota...");
              void fetchAgyUsage().then((groups) => {
                if (unmountedRef.current || groups.length === 0) return;
                setUsageGroups(groups);
                const fracs = groups.flatMap((g) => g.buckets.map((b) => b.remainingFraction));
                if (fracs.length > 0) setUsageHistory((prev) => [...prev.slice(-20), ...fracs]);
                showNotice("Quota updated");
              });
            } else if (target.kind === "sparkline") {
              showNotice(`Quota sample: ${Math.round(target.value * 100)}%`);
            } else if (target.kind === "quota_bucket") {
              showNotice(`${target.label}: ${target.pct}% left`);
            }
          } else if (target.kind === "mcp_header") {
            if (!disableControlPlane) {
              showNotice("Refreshing MCP servers...");
              void fetchAgyMcpServers().then((list) => {
                if (unmountedRef.current) return;
                setMcpServers(list);
                showNotice(`MCP servers: ${list.length}`);
              });
            }
          } else if (target.kind === "mcp_item") {
            const m = mcpServers[target.index];
            if (m) {
              const detail = `${m.name} (${m.type}) · ${m.status}${m.command ? ` · ${m.command}` : ""}`;
              showNotice(detail, "MCP Server");
            }
          } else if (target.kind === "modified_item") {
            setShellFocused(false);
            const addition = `@${target.path} `;
            setInputWithCursor(input + addition);
            showNotice(`Attached @${target.path}`);
          } else if (target.kind === "conversation") {
            const conv = conversations[target.index];
            if (conv) {
              setSelectedConvIdx(target.index);
              resumeConversation(conv.id, conv.title);
            }
          } else if (target.kind === "shell_area") {
            setShellFocused(true);
          }
        }
        return;
      }
    }

    // 3. Outside sidebar (main pane): clear hover, scroll transcript, or unfocus shell on click
    setHoverTarget(null);
    if (mouse.action === "wheelUp") {
      setTranscriptScroll((prev) => Math.min(maxScrollRef.current, prev + 3));
    } else if (mouse.action === "wheelDown") {
      setTranscriptScroll((prev) => Math.max(0, Math.min(maxScrollRef.current, prev) - 3));
    } else if (mouse.action === "down" && mouse.button === "left") {
      if (mouse.y === 1 && transcriptScroll > 0) {
        setTranscriptScroll(0);
      } else if (shellFocused) {
        setShellFocused(false);
      }
    }
  };
  handleMouseEventRef.current = handleMouseEvent;

  useInput((ch, key) => {
    // Intercept SGR 1006 / X10 mouse sequences before any text input handler runs
    const mouse = parseSgrMouseInput(ch);
    if (mouse) {
      handleMouseEvent(mouse);
      return;
    }
    if (isMouseEscapeChunk(ch)) {
      return;
    }

    // Global quit / cancel
    if (key.ctrl && ch === "c") {
      if (isBusy && !turnCancelledRef.current) {
        cancelActiveTurn();
        return;
      }
      turnCancelledRef.current = true;
      abortRef.current?.abort();
      terminateShellChildren();
      acpRef.current?.close();
      exit();
      return;
    }

    // 1. Permission Dock active — highest input priority
    if (activePermission) {
      const opts = activePermission.options;
      if (key.escape) {
        acpRef.current?.respondPermission(activePermission.requestId, null);
        setActivePermission(null);
        showNotice("Permission cancelled");
        return;
      }
      if (key.leftArrow || key.upArrow) {
        setPermIndex((prev) => (prev - 1 + opts.length) % opts.length);
        return;
      }
      if (key.rightArrow || key.downArrow) {
        setPermIndex((prev) => (prev + 1) % opts.length);
        return;
      }
      if (key.return) {
        const chosen = opts[permIndex];
        acpRef.current?.respondPermission(activePermission.requestId, chosen?.optionId ?? null);
        setActivePermission(null);
        showNotice(`Permission: ${chosen?.name ?? "done"}`);
        return;
      }
      if (ch >= "1" && ch <= "9") {
        const idx = Number.parseInt(ch, 10) - 1;
        if (idx >= 0 && idx < opts.length) {
          const chosen = opts[idx];
          acpRef.current?.respondPermission(activePermission.requestId, chosen.optionId);
          setActivePermission(null);
          showNotice(`Permission: ${chosen.name}`);
        }
        return;
      }
      return;
    }

    // 2. Modal Picker active
    if (modal !== "none") {
      if (key.escape) {
        setModal("none");
        return;
      }
      if (key.upArrow) {
        setModalIndex((prev) => (modalOptions.length === 0 ? 0 : (prev - 1 + modalOptions.length) % modalOptions.length));
        return;
      }
      if (key.downArrow) {
        setModalIndex((prev) => (modalOptions.length === 0 ? 0 : (prev + 1) % modalOptions.length));
        return;
      }
      if (key.return) {
        const chosen = modalOptions[modalIndex];
        if (chosen) handleModalSelect(chosen);
        return;
      }
      if (key.backspace || key.delete) {
        setModalQuery((prev) => prev.slice(0, -1));
        return;
      }
      if (!key.ctrl && !key.meta && ch) {
        setModalQuery((prev) => prev + ch);
      }
      return;
    }

    // Global shortcuts
    if (key.ctrl && ch === "p") {
      openModal("command");
      return;
    }
    if (key.ctrl && ch === "b") {
      setSidebarPref((prev) => {
        const next = prev === "hide" ? "show" : prev === "show" ? "hide" : showSidebar ? "hide" : "show";
        persist({ sidebar: next });
        return next;
      });
      return;
    }
    if (key.ctrl && ch === "]") {
      const order: ActiveRightPane[] = ["sidebar", "agentview", "shell"];
      const next = order[(order.indexOf(rightPaneMode) + 1) % order.length];
      setRightPaneMode(next);
      setSidebarPref("show");
      setShellFocused(next === "shell");
      return;
    }
    if (key.ctrl && ch === "t") {
      if (rightPaneMode !== "shell" || !showSidebar) {
        setRightPaneMode("shell");
        setSidebarPref("show");
        setShellFocused(true);
      } else {
        setShellFocused((prev) => !prev);
      }
      return;
    }
    if (key.ctrl && ch === "o") {
      toggleThinking();
      return;
    }
    if (key.escape) {
      if (shellFocused) {
        setShellFocused(false);
      } else if (isBusy) {
        cancelActiveTurn();
      }
      return;
    }

    // 3. Integrated Shell Runner focus
    if (shellFocused && rightPaneMode === "shell") {
      if (key.pageUp) {
        setShellScroll((prev) => prev + 5);
        return;
      }
      if (key.pageDown) {
        setShellScroll((prev) => Math.max(0, prev - 5));
        return;
      }
      if (key.return) {
        const cmd = shellInput;
        setShellInput("");
        runShellCommand(cmd);
        return;
      }
      if (key.backspace || key.delete) {
        setShellInput((prev) => prev.slice(0, -1));
        return;
      }
      if (!key.ctrl && !key.meta && ch) {
        setShellInput((prev) => prev + ch);
      }
      return;
    }

    // 4. Autocomplete Popover navigation
    if (autocomplete && autocomplete.items.length > 0) {
      if (key.upArrow) {
        setAcIndex((prev) => (prev - 1 + autocomplete.items.length) % autocomplete.items.length);
        return;
      }
      if (key.downArrow) {
        setAcIndex((prev) => (prev + 1) % autocomplete.items.length);
        return;
      }
      if (key.tab) {
        const item = autocomplete.items[acIndex] ?? autocomplete.items[0];
        if (item) {
          const next = applyAutocompleteItem(input, autocomplete, item);
          setInputWithCursor(next);
        }
        return;
      }
      if (key.return && autocomplete.trigger === "@" && input.endsWith(`@${autocomplete.query}`)) {
        const item = autocomplete.items[acIndex] ?? autocomplete.items[0];
        if (item) {
          const next = applyAutocompleteItem(input, autocomplete, item);
          setInputWithCursor(next);
          return;
        }
      }
      if (key.return && autocomplete.trigger === "/") {
        const exactMatch = allCommands.some((c) => c.name === input.trim());
        const item = autocomplete.items[acIndex] ?? autocomplete.items[0];
        if (!exactMatch && item) {
          const completed = applyAutocompleteItem(input, autocomplete, item);
          if (!isBusy) void handleSubmit(completed);
          return;
        }
      }
    }

    // 5. Transcript scrolling (PgUp/PgDn — exact line-based clamp)
    if (key.pageUp) {
      const step = Math.max(4, Math.floor(viewportHeightRef.current * 0.75));
      setTranscriptScroll((prev) => Math.min(maxScrollRef.current, prev + step));
      return;
    }
    if (key.pageDown) {
      const step = Math.max(4, Math.floor(viewportHeightRef.current * 0.75));
      setTranscriptScroll((prev) => Math.max(0, Math.min(maxScrollRef.current, prev) - step));
      return;
    }

    // 6. AgentView selection & Enter-to-resume when rightPaneMode === "agentview"
    if (rightPaneMode === "agentview" && showSidebar && input.length === 0) {
      if (key.upArrow && conversations.length > 0) {
        setSelectedConvIdx((prev) => (prev - 1 + conversations.length) % conversations.length);
        return;
      }
      if (key.downArrow && conversations.length > 0) {
        setSelectedConvIdx((prev) => (prev + 1) % conversations.length);
        return;
      }
      if (key.return && conversations[selectedConvIdx]) {
        const conv = conversations[selectedConvIdx];
        resumeConversation(conv.id, conv.title);
        return;
      }
    }

    // 7. Standard PromptBox input with inline cursor navigation
    if (key.tab) {
      cycleMode();
      return;
    }
    if (key.leftArrow) {
      setCursorPos((prev) => Math.max(0, prev - 1));
      return;
    }
    if (key.rightArrow) {
      setCursorPos((prev) => Math.min([...input].length, prev + 1));
      return;
    }
    if (key.home || (key.ctrl && ch === "a")) {
      setCursorPos(0);
      return;
    }
    if (key.end || (key.ctrl && ch === "e")) {
      setCursorPos([...input].length);
      return;
    }
    if (key.return) {
      if (!isBusy) void handleSubmit(input);
      return;
    }
    if (key.backspace || key.delete) {
      const chars = [...input];
      const pos = Math.max(0, Math.min(chars.length, cursorPos));
      if (pos > 0) {
        chars.splice(pos - 1, 1);
        setInput(chars.join(""));
        setCursorPos(pos - 1);
      }
      return;
    }
    if (!key.ctrl && !key.meta && ch) {
      const chars = [...input];
      const pos = Math.max(0, Math.min(chars.length, cursorPos));
      const inserted = [...ch];
      chars.splice(pos, 0, ...inserted);
      setInput(chars.join(""));
      setCursorPos(pos + inserted.length);
    }
  }, { isActive: isRawModeSupported });

  // Slot context for all 9 UI Plugin Slots
  const slotCtx: SlotContext = {
    terminalWidth: size.cols,
    terminalHeight: size.rows,
    mode: agyMode,
    model: activeModelDisplay,
    effort,
    themeName,
    mono,
  };
  const renderSlot = (name: Parameters<SlotRegistry["get"]>[0]) => {
    const items = registry.get(name);
    if (items.length === 0) return null;
    return (
      <>
        {items.map((item) => (
          <React.Fragment key={item.id}>{item.render(slotCtx)}</React.Fragment>
        ))}
      </>
    );
  };

  const renderMessage = (entry: ChatEntry, contentWidth: number) => {
    const safeW = Math.max(20, contentWidth);
    if (entry.role === "user") {
      const content = mono ? monoSanitize(entry.text) : entry.text;
      return (
        <Box
          key={entry.id}
          borderStyle={
            mono
              ? { topLeft: "", topRight: "", bottomLeft: "", bottomRight: "", top: "", bottom: "", left: "|", right: "" }
              : { topLeft: "", topRight: "", bottomLeft: "", bottomRight: "", top: "", bottom: "", left: "\u2503", right: "" }
          }
          borderLeft
          borderRight={false}
          borderTop={false}
          borderBottom={false}
          borderLeftColor={mono ? undefined : accentColor}
          backgroundColor={mono ? undefined : bgRaised}
          paddingX={2}
          marginBottom={1}
        >
          <Text color={mono ? undefined : textBase} wrap="wrap">
            {content}
          </Text>
        </Box>
      );
    }
    if (entry.role === "reasoning") {
      const snippet = formatReasoningPreview(entry.text, 320);
      return (
        <Box key={entry.id} marginBottom={1} paddingLeft={1}>
          <Text color={mono ? undefined : textMuted} italic={!mono} wrap="wrap">
            {`${mono ? "[think]" : "\u25ab"} ${mono ? monoSanitize(snippet) : snippet}`}
          </Text>
        </Box>
      );
    }
    if (entry.role === "tool") {
      const { icon, color } = resolveToolStatusVisual(entry.status, theme, mono);
      return (
        <Box key={entry.id} marginBottom={0} paddingLeft={1}>
          <Text color={mono ? undefined : color}>
            {`${icon} ${mono ? monoSanitize(entry.text) : entry.text}`}
          </Text>
        </Box>
      );
    }
    if (entry.role === "diff") {
      return (
        <Box key={entry.id} marginBottom={1}>
          <DiffViewer
            path={entry.path ?? "file"}
            diffText={entry.text}
            width={safeW}
            mode={diffMode}
            theme={theme}
            mono={mono}
          />
        </Box>
      );
    }
    if (entry.role === "error") {
      return (
        <Box key={entry.id} marginBottom={1} paddingLeft={1}>
          <Text color={mono ? undefined : theme.text.feedback.error.base} wrap="wrap">
            {`${mono ? "!" : ICONS.failed} ${mono ? monoSanitize(entry.text) : entry.text}`}
          </Text>
        </Box>
      );
    }
    if (entry.role === "system") {
      return (
        <Box key={entry.id} marginBottom={1} paddingLeft={1}>
          <Text color={mono ? undefined : textMuted} wrap="wrap">
            {mono ? monoSanitize(entry.text) : entry.text}
          </Text>
        </Box>
      );
    }
    return (
      <Box key={entry.id} marginBottom={1} paddingLeft={1} flexDirection="column">
        {entry.text ? (
          <MarkdownView content={entry.text} maxWidth={safeW - 2} theme={theme} mono={mono} />
        ) : (
          <Text color={mono ? undefined : textMuted}>{mono ? "..." : "\u25aa ..."}</Text>
        )}
      </Box>
    );
  };

  const renderLiveStreaming = (contentWidth: number) => {
    const safeW = Math.max(20, contentWidth);
    if (!isBusy && !streamingAssistant && !(showThinking && streamingReasoning)) return null;
    const reasoningPreview = streamingReasoning ? formatReasoningPreview(streamingReasoning, 320) : "";
    return (
      <Box flexDirection="column" marginBottom={1}>
        {showThinking && reasoningPreview ? (
          <Box paddingLeft={1} marginBottom={streamingAssistant ? 1 : 0}>
            <Text color={mono ? undefined : textMuted} italic={!mono} wrap="wrap">
              {`${mono ? "[think]" : "\u25ab"} ${mono ? monoSanitize(reasoningPreview) : reasoningPreview}`}
            </Text>
          </Box>
        ) : null}
        {streamingAssistant ? (
          <Box paddingLeft={1} flexDirection="column">
            <MarkdownView content={streamingAssistant} maxWidth={safeW - 2} theme={theme} mono={mono} />
          </Box>
        ) : isBusy ? (
          <Box paddingLeft={1}>
            <Text color={mono ? undefined : textMuted}>
              {!showThinking && streamingReasoning
                ? mono
                  ? "... Thinking"
                  : "\u25ab Thinking..."
                : mono
                  ? "..."
                  : "\u25aa ..."}
            </Text>
          </Box>
        ) : null}
      </Box>
    );
  };

  // Filter reasoning non-destructively at render time so toggling /thinking restores history
  const visibleTranscriptMessages = useMemo(
    () => (showThinking ? messages : messages.filter((m) => m.role !== "reasoning")),
    [messages, showThinking],
  );

  // Measure transcript viewport & content height for exact line-based scrolling
  useEffect(() => {
    if (miniMode) return;
    const vp = transcriptViewportRef.current;
    const ct = transcriptContentRef.current;
    if (!vp || !ct) return;
    const viewportHeight = measureElement(vp).height;
    const contentHeight = measureElement(ct).height;
    setTranscriptMetrics((prev) =>
      prev.contentHeight === contentHeight && prev.viewportHeight === viewportHeight
        ? prev
        : { contentHeight, viewportHeight },
    );
  });

  const maxScroll = Math.max(0, transcriptMetrics.contentHeight - transcriptMetrics.viewportHeight);
  maxScrollRef.current = maxScroll;
  viewportHeightRef.current = Math.max(4, transcriptMetrics.viewportHeight || size.rows - 8);
  const clampedScroll = Math.max(0, Math.min(maxScroll, transcriptScroll));
  const scrollTop = Math.max(0, maxScroll - clampedScroll);

  useEffect(() => {
    if (transcriptScroll > maxScroll) {
      setTranscriptScroll(maxScroll);
    }
  }, [maxScroll, transcriptScroll]);

  const renderModalPicker = (inline: boolean) => {
    if (modal === "none") return null;
    return (
      <ModalPicker
        inline={inline}
        title={
          modal === "command"
            ? "Command Palette"
            : modal === "model"
              ? "Select Model (agy models)"
              : modal === "effort"
                ? "Reasoning Effort"
                : modal === "theme"
                  ? `Themes (${listAvailableThemes(customThemes).length})`
                  : "Session History (agy conversations)"
        }
        subtitle={
          modal === "theme"
            ? `Current: ${themeName} (${themeMode}) — use /dark or /light to toggle tone`
            : undefined
        }
        size={modal === "sessions" ? "large" : "medium"}
        query={modalQuery}
        options={modalOptions}
        selectedIndex={modalIndex}
        windowStart={modalWindowStart}
        terminalWidth={size.cols}
        terminalHeight={size.rows}
        dialogTheme={dialogTheme}
        accentColor={accentColor}
        mono={mono}
      />
    );
  };

  // Mini Split-Footer Mode: Ink <Static> menjaga native terminal scrollback 100% utuh
  if (miniMode) {
    const hdr = formatMiniHeader({
      width: size.cols,
      brand: "agy mini",
      version: "1.6.4",
      detail: process.cwd(),
      mono,
    });
    const isPendingTool = (entry: ChatEntry) => {
      if (entry.role !== "tool") return false;
      const norm = (entry.status ?? "in_progress").trim().toLowerCase();
      return norm === "in_progress" || norm === "pending" || norm === "running";
    };
    const firstPendingIdx = isBusy ? visibleTranscriptMessages.findIndex(isPendingTool) : -1;
    const staticMessages = firstPendingIdx >= 0 ? visibleTranscriptMessages.slice(0, firstPendingIdx) : visibleTranscriptMessages;
    const liveMessages = firstPendingIdx >= 0 ? visibleTranscriptMessages.slice(firstPendingIdx) : [];
    return (
      <Box flexDirection="column" width={size.cols}>
        <Box marginBottom={1}>
          <Text color={mono ? undefined : textBase} bold>
            {hdr.label}
          </Text>
          <Text color={mono ? undefined : textMuted}>{hdr.metadata}</Text>
        </Box>
        <Static key={staticEpoch} items={staticMessages}>
          {(item) => renderMessage(item, size.cols - 2)}
        </Static>
        {liveMessages.map((item) => renderMessage(item, size.cols - 2))}
        {renderLiveStreaming(size.cols - 2)}
        {toast ? (
          <Box justifyContent="flex-end" marginBottom={1}>
            <ToastNotification
              title={toast.title}
              message={toast.message}
              terminalWidth={size.cols}
              accentColor={theme.text.feedback.success.base}
              surfaceBg={bgRaisedHigh}
              textBase={textBase}
              textMuted={textMuted}
              mono={mono}
            />
          </Box>
        ) : null}
        {renderModalPicker(true)}
        {activePermission ? (
          <PermissionDock
            request={activePermission}
            selectedIndex={permIndex}
            width={size.cols}
            theme={theme}
            mono={mono}
          />
        ) : null}
        {autocomplete ? (
          <AutocompletePopover
            state={autocomplete}
            selectedIndex={acIndex}
            maxWidth={Math.min(LAYOUT.POPOVER_WIDTH, size.cols - 2)}
            accentColor={accentColor}
            surfaceBg={bgRaised}
            selectedBg={bgRaisedHigh}
            textBase={textBase}
            textMuted={textMuted}
            mono={mono}
          />
        ) : null}
        <PromptBox
          value={input}
          cursorPos={cursorPos}
          terminalWidth={size.cols}
          containerWidth={size.cols}
          accentColor={accentColor}
          bgBase={bgBase}
          surfaceColor={bgRaised}
          textColor={textBase}
          mutedColor={textMuted}
          modeLabel={agyMode}
          modelLabel={activeModelDisplay}
          effortLabel={displayedEffort}
          spinnerPreset={initialSpinnerPreset}
          isBusy={isBusy}
          animations={animations}
          mono={mono}
          statusBadge={badge?.label}
          statusBadgeColor={badge?.color}
          footerStatusSlot={renderSlot("prompt.footer.status")}
          footerFileSlot={renderSlot("prompt.footer.file")}
          footerExtraSlot={renderSlot("prompt.footer")}
        />
      </Box>
    );
  }

  // Fullscreen Alt-Screen TUI
  const isHome = messages.length === 0 && !isBusy && !streamingAssistant && !streamingReasoning && !showSidebar;
  const padX = size.cols < 44 ? 1 : 2;
  const composerWidth = Math.max(20, mainWidth - padX * 2);

  return (
    <Box
      flexDirection="column"
      width={size.cols}
      height={size.rows}
      overflow="hidden"
      backgroundColor={mono ? undefined : bgBase}
    >
      {renderSlot("app")}

      {isHome ? (
        <Box flexGrow={1} flexDirection="column" alignItems="center" justifyContent="center" gap={1}>
          <AgyLogo
            terminalWidth={size.cols}
            bgBase={bgBase}
            bgRaised={bgRaised}
            textBase={textBase}
            textMuted={textMuted}
            mono={mono}
          />
          {autocomplete ? (
            <AutocompletePopover
              state={autocomplete}
              selectedIndex={acIndex}
              maxWidth={Math.min(LAYOUT.HOME_PROMPT_MAX_WIDTH, size.cols - 4)}
              accentColor={accentColor}
              surfaceBg={bgRaised}
              selectedBg={bgRaisedHigh}
              textBase={textBase}
              textMuted={textMuted}
              mono={mono}
            />
          ) : null}
          <Box marginTop={1}>
            <PromptBox
              value={input}
              cursorPos={cursorPos}
              terminalWidth={size.cols}
              accentColor={accentColor}
              bgBase={bgBase}
              surfaceColor={bgRaised}
              textColor={textBase}
              mutedColor={textMuted}
              modeLabel={agyMode}
              modelLabel={activeModelDisplay}
              effortLabel={displayedEffort}
              spinnerPreset={initialSpinnerPreset}
              isBusy={isBusy}
              animations={animations}
              mono={mono}
              statusBadge={badge?.label}
              statusBadgeColor={badge?.color}
              footerStatusSlot={renderSlot("prompt.footer.status")}
              footerFileSlot={renderSlot("prompt.footer.file")}
              footerExtraSlot={renderSlot("prompt.footer")}
            />
          </Box>
        </Box>
      ) : (
        <Box flexGrow={1} flexDirection="row" width={size.cols}>
          <Box flexDirection="column" width={mainWidth} paddingX={padX}>
            {clampedScroll > 0 ? (
              <Box justifyContent="flex-end">
                <Text color={mono ? undefined : accentColor}>
                  {`[scrolled -${clampedScroll}L ${mono ? "-" : "\u00b7"} PgDn or click to bottom]`}
                </Text>
              </Box>
            ) : null}
            <Box
              ref={transcriptViewportRef}
              flexGrow={1}
              flexDirection="column"
              overflow="hidden"
            >
              <Box
                ref={transcriptContentRef}
                flexDirection="column"
                flexShrink={0}
                paddingTop={1}
                marginTop={-scrollTop}
              >
                {visibleTranscriptMessages.map((m) => renderMessage(m, composerWidth))}
                {renderLiveStreaming(composerWidth)}
              </Box>
            </Box>
            {renderSlot("session.composer.top")}
            {activePermission ? (
              <PermissionDock
                request={activePermission}
                selectedIndex={permIndex}
                width={composerWidth}
                theme={theme}
                mono={mono}
              />
            ) : null}
            {autocomplete ? (
              <AutocompletePopover
                state={autocomplete}
                selectedIndex={acIndex}
                maxWidth={Math.min(LAYOUT.POPOVER_WIDTH + 12, composerWidth)}
                accentColor={accentColor}
                surfaceBg={bgRaised}
                selectedBg={bgRaisedHigh}
                textBase={textBase}
                textMuted={textMuted}
                mono={mono}
              />
            ) : null}
            <Box marginBottom={1}>
              <PromptBox
                value={input}
                cursorPos={cursorPos}
                terminalWidth={size.cols}
                containerWidth={composerWidth}
                accentColor={accentColor}
                bgBase={bgBase}
                surfaceColor={bgRaised}
                textColor={textBase}
                mutedColor={textMuted}
                modeLabel={agyMode}
                modelLabel={activeModelDisplay}
                effortLabel={displayedEffort}
                spinnerPreset={initialSpinnerPreset}
                isBusy={isBusy}
                animations={animations}
                mono={mono}
                showCursor={!shellFocused}
                statusBadge={badge?.label}
                statusBadgeColor={badge?.color}
                footerStatusSlot={renderSlot("prompt.footer.status")}
                footerFileSlot={renderSlot("prompt.footer.file")}
                footerExtraSlot={renderSlot("prompt.footer")}
              />
            </Box>
          </Box>

          {showSidebar ? (
            <>
              {renderSlot("session.panel")}
              <Sidebar
                width={sidebarWidth}
                height={size.rows - 1}
                paneMode={rightPaneMode}
                sessionTitle={sessionTitle}
                titleShimmerActive={titleShimmer}
                agyMode={agyMode}
                modelLabel={activeModelDisplay}
                effortLabel={displayedEffort}
                diffMode={diffMode}
                transportLabel={transportLabel}
                showThinking={showThinking}
                contextUsed={contextUsed}
                contextSize={contextSize}
                usageGroups={usageGroups}
                usageHistory={usageHistory}
                mcpServers={mcpServers}
                modifiedFiles={modifiedFiles}
                conversations={conversations}
                selectedConversationIdx={selectedConvIdx}
                shellEntries={shellEntries}
                shellInput={shellInput}
                shellFocused={shellFocused}
                shellScrollOffset={shellScroll}
                theme={theme}
                accentColor={accentColor}
                animations={animations}
                mono={mono}
                hoveredTarget={hoveredSidebarTarget}
                sidebarContentSlot={renderSlot("sidebar.content")}
                sidebarFooterSlot={renderSlot("sidebar.footer")}
              />
            </>
          ) : null}
        </Box>
      )}

      {/* home.footer slot */}
      {(() => {
        const footerBudget = Math.max(12, size.cols - padX * 2);
        const sep = mono ? "-" : "\u00b7";
        const rightMetaRaw = `${themeName} ${sep} ${transportLabel} ${sep} ${diffMode} diff`;
        const rightMeta = mono ? monoSanitize(rightMetaRaw) : rightMetaRaw;
        const cwdRaw = mono ? monoSanitize(process.cwd()) : process.cwd();
        const maxLeft = Math.max(0, footerBudget - rightMeta.length - 2);
        const clipFooter = (s: string, max: number) => {
          if (max <= 0) return "";
          if (s.length <= max) return s;
          if (max <= 3) return s.slice(0, max);
          return s.slice(0, max - 3) + "...";
        };
        const leftText = clipFooter(cwdRaw, maxLeft);
        const rightText = clipFooter(rightMeta, footerBudget);
        return (
          <Box
            width={size.cols}
            flexDirection="row"
            justifyContent="space-between"
            paddingX={padX}
          >
            {leftText ? <Text color={mono ? undefined : textMuted}>{leftText}</Text> : <Text>{""}</Text>}
            <Box flexDirection="row" gap={1}>
              {renderSlot("home.footer")}
              <Text color={mono ? undefined : textMuted}>{rightText}</Text>
            </Box>
          </Box>
        );
      })()}

      {/* Floating Toast overlay (does not shift Sidebar Y coordinates or cover tabs) */}
      {toast ? (
        <Box
          position="absolute"
          top={1}
          left={0}
          width={size.cols}
          flexDirection="row"
          justifyContent="flex-end"
          paddingRight={showSidebar ? sidebarWidth + 2 : 2}
        >
          <ToastNotification
            title={toast.title}
            message={toast.message}
            terminalWidth={Math.max(24, showSidebar ? mainWidth : size.cols)}
            accentColor={theme.text.feedback.success.base}
            surfaceBg={bgRaisedHigh}
            textBase={textBase}
            textMuted={textMuted}
            mono={mono}
          />
        </Box>
      ) : null}

      {/* Interactive Modal Pickers */}
      {renderModalPicker(false)}
    </Box>
  );
}
