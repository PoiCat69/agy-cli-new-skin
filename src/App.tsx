import React, { useEffect, useMemo, useRef, useState } from "react";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import {
  Box,
  Static,
  Text,
  measureElement,
  useApp,
  useInput,
  usePaste,
  useStdin,
  useStdout,
  type DOMElement,
} from "ink";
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
  checkAgyBinaryAvailable,
  fetchAgyConversations,
  fetchAgyMcpServers,
  fetchAgyModels,
  fetchAgyUsage,
  formatElapsedDuration,
  formatRelativeToolPath,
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
import {
  copyToClipboard,
  extractLastAssistantText,
  extractLastCodeBlock,
  type ClipboardResult,
} from "./core/clipboard.ts";
import {
  clearCurrentLine,
  deleteBackwardChar,
  deleteWordBackward,
  expandPasteBlocks,
  insertTextAtCursor,
  moveCursorVertical,
  moveWordLeft,
  moveWordRight,
  processPastedText,
  type PasteBlock,
} from "./core/composer.ts";
import { DEFAULT_CONFIG, saveConfig, type AgyTuiConfig } from "./core/config.ts";
import { parseUnifiedDiff } from "./core/diff-parser.ts";
import { formatMiniHeader, monoSanitize } from "./core/frontend-modes.ts";
import { appendPromptHistory, loadPromptHistory } from "./core/history.ts";
import {
  LAYOUT,
  clampSidebarWidth,
  computeScrollbarMetrics,
  resolveDiffViewMode,
  shouldAutoShowSidebar,
  type DiffViewMode,
} from "./core/layout.ts";
import { ICONS, type SoundEvent } from "./core/motion.ts";
import {
  DISABLE_SGR_MOUSE,
  ENABLE_SGR_MOUSE,
  attachSgrMouseInterceptor,
  hitTestAutocomplete,
  hitTestModalPicker,
  hitTestPermissionDock,
  hitTestPromptFooter,
  hitTestSidebar,
  hitTestTranscriptScrollbar,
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
import {
  PromptBox,
  computePromptFooterLayout,
  type PromptFooterTarget,
} from "./components/PromptBox.tsx";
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
  initialMouseEnabled?: boolean;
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
  historyDir?: string;
  clipboardWriter?: (text: string) => ClipboardResult;
  preflightCheck?: () => Promise<{ available: boolean; version?: string; error?: string }>;
}

type ModalKind = "none" | "command" | "model" | "effort" | "theme" | "sessions";

interface ChatEntry {
  id: string;
  role: "user" | "assistant" | "reasoning" | "tool" | "diff" | "system" | "error" | "divider";
  text: string;
  path?: string;
  toolCallId?: string;
  toolName?: string;
  toolTarget?: string;
  status?: string;
  startedAt?: number;
  finishedAt?: number;
}

function isToolActiveStatus(status: string | undefined): boolean {
  const norm = (status ?? "in_progress").trim().toLowerCase();
  return norm === "in_progress" || norm === "pending" || norm === "running";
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
  { name: "/new", description: "Start a fresh session & clear transcript" },
  { name: "/reconnect", description: "Reconnect persistent ACP stdio transport" },
  { name: "/model", description: "Switch active AGY model (live list)" },
  { name: "/effort", description: "Select reasoning effort (none..max)" },
  { name: "/theme", description: "Open 35+ theme switcher & custom JSON themes" },
  { name: "/dark", description: "Switch theme mode to dark" },
  { name: "/light", description: "Switch theme mode to light" },
  { name: "/mode", description: "Cycle mode (auto | plan | accept-edits)" },
  { name: "/sessions", description: "Browse & resume saved AGY conversations" },
  { name: "/resume", description: "Alias for /sessions" },
  { name: "/copy", description: "Copy last reply (or /copy code for last code block)" },
  { name: "/expand", description: "Toggle expand/collapse on diff previews (/expand all|collapse)" },
  { name: "/pane", description: "Cycle right pane (info | agents | shell)" },
  { name: "/shell", description: "Open & focus integrated shell runner" },
  { name: "/diff", description: "Cycle diff view (auto | split | unified)" },
  { name: "/thinking", description: "Toggle agent thinking sequence visibility" },
  { name: "/mouse", description: "Toggle mouse tracking for native drag-selection" },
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
  initialMouseEnabled = DEFAULT_CONFIG.mouseEnabled,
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
  historyDir,
  clipboardWriter = copyToClipboard,
  preflightCheck,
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
  const [mouseEnabled, setMouseEnabled] = useState(initialMouseEnabled);
  const [rightPaneMode, setRightPaneMode] = useState<ActiveRightPane>("sidebar");
  const [shellFocused, setShellFocused] = useState(false);

  // Preflight onboarding banner (when `agy` binary is missing)
  const [preflightMissing, setPreflightMissing] = useState<string | null>(null);

  // Prompt, Smart Paste & Persistent History
  const shouldPersistHistory = !disableControlPlane || Boolean(historyDir);
  const [input, setInput] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [acIndex, setAcIndex] = useState(0);
  const [promptHistory, setPromptHistory] = useState<string[]>(() =>
    shouldPersistHistory ? loadPromptHistory(historyDir) : [],
  );
  const pasteBlocksRef = useRef<PasteBlock[]>([]);
  const historyCursorRef = useRef<number | null>(null);
  const historyDraftRef = useRef("");
  const [workspaceFiles, setWorkspaceFiles] = useState<string[]>([]);
  const [acpCommands, setAcpCommands] = useState<AcpSlashCommand[]>([]);

  // Session, Transcript & Sticky Scroll
  const [isBusy, setIsBusy] = useState(false);
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [expandedDiffIds, setExpandedDiffIds] = useState<Set<string>>(() => new Set());
  const [staticEpoch, setStaticEpoch] = useState(0);
  const [streamingAssistant, setStreamingAssistant] = useState("");
  const [streamingReasoning, setStreamingReasoning] = useState("");
  const [transcriptScroll, setTranscriptScroll] = useState(0);
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);
  const [transcriptMetrics, setTranscriptMetrics] = useState({ contentHeight: 0, viewportHeight: 0 });
  const [toolTimerTick, setToolTimerTick] = useState(0);
  const transcriptViewportRef = useRef<DOMElement | null>(null);
  const transcriptContentRef = useRef<DOMElement | null>(null);
  const promptBoxRef = useRef<DOMElement | null>(null);
  const permDockRef = useRef<DOMElement | null>(null);
  const autocompleteRef = useRef<DOMElement | null>(null);
  const preflightBannerRef = useRef<DOMElement | null>(null);
  const messageRefs = useRef<Map<string, DOMElement>>(new Map());
  const layoutMetricsRef = useRef<{
    promptHeight: number;
    permHeight: number;
    acHeight: number;
    preflightHeight: number;
    entryBounds: Array<{ id: string; role: ChatEntry["role"]; top: number; height: number }>;
  }>({
    promptHeight: 4,
    permHeight: 6,
    acHeight: 0,
    preflightHeight: 0,
    entryBounds: [],
  });
  const transcriptScrollRef = useRef(0);
  const prevContentHeightRef = useRef(0);
  const maxScrollRef = useRef(0);
  const viewportHeightRef = useRef(12);
  transcriptScrollRef.current = transcriptScroll;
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
  const [hoveredFooterTarget, setHoveredFooterTarget] = useState<PromptFooterTarget | null>(null);
  const hoveredFooterRef = useRef<PromptFooterTarget | null>(null);
  const [hoveredPermIdx, setHoveredPermIdx] = useState<number | null>(null);
  const [hoveredAcIdx, setHoveredAcIdx] = useState<number | null>(null);
  const [hoveredDiffId, setHoveredDiffId] = useState<string | null>(null);
  const setHoverTarget = (next: SidebarHoverTarget | null) => {
    if (!sameSidebarHoverTarget(hoveredSidebarRef.current, next)) {
      hoveredSidebarRef.current = next;
      setHoveredSidebarTarget(next);
    }
  };
  const setFooterHoverTarget = (next: PromptFooterTarget | null) => {
    if (hoveredFooterRef.current?.kind !== next?.kind) {
      hoveredFooterRef.current = next;
      setHoveredFooterTarget(next);
    }
  };

  // Toast
  const [toast, setToast] = useState<{ title?: string; message: string } | null>({
    message: `${mono ? "OK" : ICONS.connected} Theme: ${initialThemeName} (${initialThemeMode}) ${mono ? "-" : "\u00b7"} agy v1.6.4`,
  });

  const acpRef = useRef<AgyAcpClient | null>(null);
  const acpReadyRef = useRef(false);
  const acpPromptInFlightRef = useRef(false);
  const acpGenerationRef = useRef(0);
  const autoReconnectAttemptedRef = useRef(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intentionalCloseRef = useRef(false);
  const activeAcpSessionIdRef = useRef<string | undefined>(resumeConversationId);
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
      intentionalCloseRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      turnCancelledRef.current = true;
      abortRef.current?.abort();
      terminateShellChildren();
    };
  }, []);

  // Tick every 1s only while at least one tool call is actively running
  const hasActiveTool = useMemo(
    () => messages.some((m) => m.role === "tool" && isToolActiveStatus(m.status)),
    [messages],
  );
  useEffect(() => {
    if (!hasActiveTool) return;
    const t = setInterval(() => setToolTimerTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [hasActiveTool]);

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
    if (entry.role === "user") {
      setTranscriptScroll(0);
      setHasUnreadBelow(false);
    } else if (transcriptScrollRef.current > 0) {
      setHasUnreadBelow(true);
    }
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
    setCursorPos(Math.max(0, Math.min([...next].length, nextPos)));
    if (next.length === 0) {
      pasteBlocksRef.current = [];
    }
  };

  const resetTranscriptScrollToBottom = () => {
    setTranscriptScroll(0);
    setHasUnreadBelow(false);
  };

  const toggleDiffExpanded = (id: string) => {
    setExpandedDiffIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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
    if (!isRawModeSupported || miniMode || !mouseEnabled || !stdin) return;
    return attachSgrMouseInterceptor(stdin, (ev) => {
      handleMouseEventRef.current(ev);
    });
  }, [stdin, isRawModeSupported, miniMode, mouseEnabled]);

  // Terminal resize listener
  useEffect(() => {
    const onResize = () => setSize(getTermSize());
    stdout.on("resize", onResize);
    return () => {
      stdout.off("resize", onResize);
    };
  }, [stdout]);

  // SGR 1006 mouse tracking lifecycle (Fullscreen only — preserves --mini native scrollback & /mouse off)
  useEffect(() => {
    const tty = stdout as Partial<NodeJS.WriteStream>;
    if (!tty.isTTY) return;
    if (miniMode || !mouseEnabled) {
      stdout.write(DISABLE_SGR_MOUSE);
      return;
    }
    stdout.write(ENABLE_SGR_MOUSE);
    return () => {
      stdout.write(DISABLE_SGR_MOUSE);
    };
  }, [miniMode, mouseEnabled, stdout]);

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

  // Preflight check: verify `agy` binary is available on PATH
  useEffect(() => {
    if (disableControlPlane && !preflightCheck) return;
    let cancelled = false;
    const checkFn = preflightCheck ?? (() => checkAgyBinaryAvailable(acpClientOptions?.command ?? "agy"));
    void checkFn().then((res) => {
      if (cancelled || unmountedRef.current) return;
      if (!res.available) {
        setPreflightMissing(res.error ?? 'Antigravity CLI ("agy") was not found on PATH');
      } else {
        setPreflightMissing(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [disableControlPlane, preflightCheck, acpClientOptions?.command]);

  // Persistent ACP stdio connection lifecycle (with 1-time automatic reconnect on unexpected drop)
  const connectAcpSessionRef = useRef<
    (opts?: { resumeId?: string; isAutoReconnect?: boolean; forceNew?: boolean }) => void
  >(() => {});

  const applySessionSettingsToAcp = async (client: AgyAcpClient) => {
    const initMode = agyModeRef.current;
    const initModel = modelIdRef.current;
    const initEffort = effortRef.current;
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
  };

  const formatToolEntry = (toolName: string, target?: string) => {
    const cleanTarget = target ? formatRelativeToolPath(target, process.cwd()) : undefined;
    const cleanName = formatRelativeToolPath(toolName, process.cwd());
    const text =
      cleanTarget && !cleanName.includes(cleanTarget) ? `${cleanName} ${cleanTarget}` : cleanName;
    return { toolName: cleanName, toolTarget: cleanTarget, text };
  };

  const connectAcpSession = (opts: {
    resumeId?: string;
    isAutoReconnect?: boolean;
    forceNew?: boolean;
  } = {}) => {
    if (disableAcp || unmountedRef.current) return;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    const gen = ++acpGenerationRef.current;
    intentionalCloseRef.current = true;
    const prevClient = acpRef.current;
    acpRef.current = null;
    acpReadyRef.current = false;
    prevClient?.close();
    intentionalCloseRef.current = false;

    if (opts.isAutoReconnect) {
      setTransportLabel("acp (reconnecting)");
    } else {
      setTransportLabel("acp (connecting)");
    }

    const client = new AgyAcpClient({
      sessionOptions: {
        sandbox,
        dangerouslySkipPermissions,
      },
      cwd: process.cwd(),
      ...acpClientOptions,
    });
    acpRef.current = client;

    client.onEvent((ev) => {
      if (unmountedRef.current || gen !== acpGenerationRef.current) return;
      if (ev.type === "connected") {
        autoReconnectAttemptedRef.current = false;
        setTransportLabel(`acp v${ev.agentVersion}`);
      } else if (ev.type === "session_ready") {
        acpReadyRef.current = true;
        if (ev.sessionId) {
          activeAcpSessionIdRef.current = ev.sessionId;
        }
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
        const formatted = formatToolEntry(ev.tool, ev.target);
        const now = Date.now();
        pushMessage({
          role: "tool",
          toolCallId: ev.id,
          toolName: formatted.toolName,
          toolTarget: formatted.toolTarget,
          text: formatted.text,
          status: ev.status ?? "in_progress",
          startedAt: now,
          finishedAt: isToolActiveStatus(ev.status ?? "in_progress") ? undefined : now,
        });
      } else if (ev.type === "tool_update") {
        acpTurnHadOutputRef.current = true;
        const now = Date.now();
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
            const formatted = formatToolEntry(ev.title ?? "tool", ev.target);
            const status = ev.status ?? "in_progress";
            return [
              ...prev,
              {
                id,
                role: "tool",
                toolCallId: ev.id,
                toolName: formatted.toolName,
                toolTarget: formatted.toolTarget,
                text: formatted.text,
                status,
                startedAt: now,
                finishedAt: isToolActiveStatus(status) ? undefined : now,
              },
            ];
          }
          const entry = prev[matchIdx];
          const rawToolName = ev.title ?? entry.toolName ?? "tool";
          const rawTarget = ev.target ?? entry.toolTarget;
          const formatted = formatToolEntry(rawToolName, rawTarget);
          const nextStatus = ev.status ?? entry.status;
          const nextFinished = isToolActiveStatus(nextStatus)
            ? undefined
            : entry.finishedAt ?? now;
          const next = [...prev];
          next[matchIdx] = {
            ...entry,
            toolName: formatted.toolName,
            toolTarget: formatted.toolTarget,
            text: ev.title || ev.target ? formatted.text : entry.text,
            status: nextStatus,
            startedAt: entry.startedAt ?? now,
            finishedAt: nextFinished,
          };
          return next;
        });
      } else if (ev.type === "tool_diff") {
        acpTurnHadOutputRef.current = true;
        flushStreamingBuffers();
        const relPath = formatRelativeToolPath(ev.path, process.cwd());
        recordFileDiff(relPath, ev.diff);
        pushMessage({ role: "diff", path: relPath, text: ev.diff });
      } else if (ev.type === "permission_request") {
        acpTurnHadOutputRef.current = true;
        setActivePermission(ev.request);
        setPermIndex(0);
        setHoveredPermIdx(null);
        notifyAttention("permission");
      } else if (ev.type === "error") {
        showNotice(ev.message, "AGY ACP");
        notifyAttention("error");
      } else if (ev.type === "disconnected") {
        acpReadyRef.current = false;
        if (!intentionalCloseRef.current && !unmountedRef.current && !autoReconnectAttemptedRef.current) {
          autoReconnectAttemptedRef.current = true;
          const savedSession = activeAcpSessionIdRef.current;
          setTransportLabel("acp (reconnecting)");
          showNotice("ACP connection dropped — reconnecting once...", "Transport");
          reconnectTimerRef.current = setTimeout(() => {
            reconnectTimerRef.current = null;
            if (!unmountedRef.current && gen === acpGenerationRef.current) {
              connectAcpSessionRef.current({
                resumeId: savedSession,
                isAutoReconnect: true,
              });
            }
          }, 250);
          return;
        }
        setTransportLabel("stream-json (fallback)");
      }
    });

    void (async () => {
      bootstrappingAcpRef.current = true;
      try {
        await client.initialize();
        if (unmountedRef.current || gen !== acpGenerationRef.current) return;
        let targetResumeId = opts.forceNew ? undefined : (opts.resumeId ?? resumeConversationId);
        if (!opts.forceNew && !targetResumeId && !opts.isAutoReconnect && continueRecent) {
          const recent = await fetchAgyConversations();
          if (recent.length > 0) targetResumeId = recent[0].id;
        }
        if (targetResumeId) {
          await client.resumeSession(targetResumeId);
          if (unmountedRef.current || gen !== acpGenerationRef.current) return;
          acpReadyRef.current = true;
          activeAcpSessionIdRef.current = targetResumeId;
          if (opts.isAutoReconnect) {
            showNotice(`Reconnected (${targetResumeId.slice(0, 8)})`, "Transport");
          } else {
            pushMessage({ role: "divider", text: `Resumed session: ${targetResumeId.slice(0, 8)}` });
            showNotice(`Resumed ${targetResumeId.slice(0, 8)}`);
          }
        } else {
          const sess = await client.newSession();
          if (unmountedRef.current || gen !== acpGenerationRef.current) return;
          if (sess.sessionId) activeAcpSessionIdRef.current = sess.sessionId;
          if (opts.isAutoReconnect) {
            showNotice("ACP reconnected", "Transport");
          }
        }
        await applySessionSettingsToAcp(client);
      } catch {
        acpReadyRef.current = false;
        if (!unmountedRef.current && gen === acpGenerationRef.current) {
          setTransportLabel("stream-json (fallback)");
          if (opts.isAutoReconnect) {
            showNotice("ACP reconnect failed — using stream-json fallback", "Transport");
          }
        }
      } finally {
        if (gen === acpGenerationRef.current) {
          bootstrappingAcpRef.current = false;
        }
      }
    })();
  };
  connectAcpSessionRef.current = connectAcpSession;

  useEffect(() => {
    if (disableAcp) return;
    connectAcpSession();
    return () => {
      intentionalCloseRef.current = true;
      acpGenerationRef.current += 1;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (titleShimmerTimerRef.current) {
        clearTimeout(titleShimmerTimerRef.current);
        titleShimmerTimerRef.current = null;
      }
      acpRef.current?.close();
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
          activeAcpSessionIdRef.current = arg;
          pushMessage({ role: "divider", text: `Resumed session: ${arg.slice(0, 8)}` });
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
    if (cmd === "/new") {
      turnCancelledRef.current = true;
      abortRef.current?.abort();
      if (acpPromptInFlightRef.current) {
        acpRef.current?.cancel();
      }
      setMessages([]);
      setModifiedFiles([]);
      setExpandedDiffIds(new Set());
      setContextUsed(0);
      setContextSize(0);
      setStreamingAssistant("");
      setStreamingReasoning("");
      streamingAssistantRef.current = "";
      streamingReasoningRef.current = "";
      setActivePermission(null);
      setSessionTitle("AGY Session");
      setTranscriptScroll(0);
      setHasUnreadBelow(false);
      prevContentHeightRef.current = 0;
      setStaticEpoch((prev) => prev + 1);
      fallbackConvIdRef.current = undefined;
      activeAcpSessionIdRef.current = undefined;
      if (!disableAcp && acpRef.current && acpReadyRef.current) {
        try {
          const sess = await acpRef.current.newSession();
          if (sess.sessionId) activeAcpSessionIdRef.current = sess.sessionId;
          await applySessionSettingsToAcp(acpRef.current);
          showNotice("Started new ACP session");
        } catch (err) {
          showNotice(
            err instanceof Error ? `New session error: ${err.message}` : "Failed to start new session",
            "Session",
          );
        }
      } else {
        showNotice("Started new session");
      }
      return true;
    }
    if (cmd === "/reconnect") {
      if (disableAcp) {
        showNotice("ACP disabled via --no-acp (using stream-json)");
        return true;
      }
      autoReconnectAttemptedRef.current = false;
      showNotice("Reconnecting ACP stdio...", "Transport");
      connectAcpSession({ resumeId: activeAcpSessionIdRef.current });
      return true;
    }
    if (cmd === "/copy") {
      const lower = arg.toLowerCase();
      if (lower === "code") {
        const block = extractLastCodeBlock(messages);
        if (!block) {
          showNotice("No fenced code block found to copy", "Copy");
          return true;
        }
        const res = clipboardWriter(block.code);
        if (res.ok) {
          const tag = block.lang ? ` (${block.lang})` : "";
          showNotice(`Copied ${block.lineCount} code lines${tag}`, "Copy");
        } else {
          showNotice(res.error ?? "Clipboard copy failed", "Copy");
        }
        return true;
      }
      const reply = extractLastAssistantText(messages);
      if (!reply) {
        showNotice("No assistant reply found to copy", "Copy");
        return true;
      }
      const res = clipboardWriter(reply);
      if (res.ok) {
        showNotice(`Copied last reply (${reply.length} chars)`, "Copy");
      } else {
        showNotice(res.error ?? "Clipboard copy failed", "Copy");
      }
      return true;
    }
    if (cmd === "/expand") {
      const lower = arg.toLowerCase();
      const diffIds = messages.filter((m) => m.role === "diff").map((m) => m.id);
      if (diffIds.length === 0) {
        showNotice("No diffs in transcript");
        return true;
      }
      if (lower === "collapse" || lower === "none" || lower === "off") {
        setExpandedDiffIds(new Set());
        showNotice("Collapsed all diffs");
        return true;
      }
      if (lower === "all" || lower === "on") {
        setExpandedDiffIds(new Set(diffIds));
        showNotice(`Expanded all ${diffIds.length} diffs`);
        return true;
      }
      const latestId = diffIds[diffIds.length - 1];
      setExpandedDiffIds((prev) => {
        const next = new Set(prev);
        const nowExpanded = !next.has(latestId);
        if (nowExpanded) next.add(latestId);
        else next.delete(latestId);
        showNotice(nowExpanded ? "Expanded latest diff" : "Collapsed latest diff");
        return next;
      });
      return true;
    }
    if (cmd === "/mouse") {
      const lower = arg.toLowerCase();
      const next =
        lower === "on" || lower === "true" || lower === "enable"
          ? true
          : lower === "off" || lower === "false" || lower === "disable"
            ? false
            : !mouseEnabled;
      setMouseEnabled(next);
      persist({ mouseEnabled: next });
      if (!next) {
        setHoverTarget(null);
        setFooterHoverTarget(null);
        setHoveredPermIdx(null);
        setHoveredAcIdx(null);
        setHoveredDiffId(null);
      }
      showNotice(
        next
          ? "Mouse tracking: ON (hover/click/wheel)"
          : "Mouse tracking: OFF (native drag-selection enabled)",
      );
      return true;
    }
    if (cmd === "/clear") {
      setMessages([]);
      setModifiedFiles([]);
      setExpandedDiffIds(new Set());
      setTranscriptScroll(0);
      setHasUnreadBelow(false);
      prevContentHeightRef.current = 0;
      setStaticEpoch((prev) => prev + 1);
      showNotice("Conversation cleared");
      return true;
    }
    if (cmd === "/help") {
      pushMessage({
        role: "system",
        text: "Commands: /new /reconnect /model /effort /theme /dark /light /mode /sessions /copy [code] /expand [all|collapse] /pane /shell /diff /thinking /mouse /sound /animations /mini /mono /clear /exit | Keys: Shift+Enter/Ctrl+J newline, Up/Down history, Ctrl+W/U edit, Ctrl+O thinking, Ctrl+P palette, Ctrl+B sidebar, Ctrl+] pane, Ctrl+T shell, PgUp/PgDn scroll, Ctrl+C quit",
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
          activeAcpSessionIdRef.current = id;
          setSessionTitle(label);
          triggerTitleShimmer(1800);
          pushMessage({ role: "divider", text: `Resumed session: ${label}` });
          showNotice(`Resumed: ${label}`);
        })
        .catch((e) => showNotice(e instanceof Error ? e.message : "Resume failed", "Session"));
    } else {
      fallbackConvIdRef.current = id;
      activeAcpSessionIdRef.current = id;
      setSessionTitle(label);
      pushMessage({ role: "divider", text: `Resumed session: ${label}` });
      showNotice(`Session set: ${id.slice(0, 8)} (stream-json)`);
    }
  };

  const handleSubmit = async (raw: string) => {
    const expanded = expandPasteBlocks(raw, pasteBlocksRef.current);
    const trimmed = expanded.trim();
    if (!trimmed) return;
    pasteBlocksRef.current = [];
    historyCursorRef.current = null;
    historyDraftRef.current = "";
    setInputWithCursor("");

    setPromptHistory((prev) =>
      appendPromptHistory(trimmed, prev, historyDir, shouldPersistHistory),
    );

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
            const formatted = formatToolEntry(event.tool, event.target);
            pushMessage({
              role: "tool",
              toolName: formatted.toolName,
              toolTarget: formatted.toolTarget,
              text: formatted.text,
              status: "in_progress",
              startedAt: Date.now(),
            });
          } else if (event.type === "tool_diff") {
            flushStreamingBuffers();
            const relPath = formatRelativeToolPath(event.path, process.cwd());
            recordFileDiff(relPath, event.diff);
            pushMessage({ role: "diff", path: relPath, text: event.diff });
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
    if (miniMode || !mouseEnabled) return;

    const isHomeNow =
      messages.length === 0 && !isBusy && !streamingAssistant && !streamingReasoning && !showSidebar;
    const padXNow = size.cols < 44 ? 1 : 2;
    const composerWidthNow = Math.max(20, mainWidth - padXNow * 2);
    const homePromptWidth = Math.max(
      18,
      Math.min(LAYOUT.HOME_PROMPT_MAX_WIDTH, size.cols - (size.cols < 44 ? 2 : 6)),
    );
    const footerAreaRows = 1; // home.footer line at bottom
    const bodyHeight = Math.max(1, size.rows - footerAreaRows);

    // 1. Modal Picker active — mouse hover, wheel, click option, click close/outside
    if (modal !== "none") {
      setHoverTarget(null);
      setFooterHoverTarget(null);
      setHoveredPermIdx(null);
      setHoveredAcIdx(null);
      setHoveredDiffId(null);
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

    // 1b. Preflight missing banner click to dismiss
    if (preflightMissing && layoutMetricsRef.current.preflightHeight > 0) {
      const pfH = layoutMetricsRef.current.preflightHeight;
      if (mouse.action === "down" && mouse.button === "left" && mouse.y >= 1 && mouse.y <= pfH) {
        if (mouse.x >= size.cols - 20) {
          setPreflightMissing(null);
          return;
        }
      }
    }

    // 2. Right-pane Sidebar hit-testing (hover, click, wheel)
    if (showSidebar) {
      const localX = mouse.x - 1 - mainWidth;
      const localY = mouse.y - 1;
      const sidebarHeight = size.rows - 1;
      const insideSidebar =
        localX >= 0 && localX < sidebarWidth && localY >= 0 && localY < sidebarHeight;

      if (insideSidebar) {
        setFooterHoverTarget(null);
        setHoveredPermIdx(null);
        setHoveredAcIdx(null);
        setHoveredDiffId(null);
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

    // 3. Outside sidebar (main pane / Home)
    setHoverTarget(null);

    const promptH = layoutMetricsRef.current.promptHeight;
    const acH = autocomplete ? layoutMetricsRef.current.acHeight : 0;
    const permH = activePermission ? layoutMetricsRef.current.permHeight : 0;
    const pfOffset = preflightMissing ? layoutMetricsRef.current.preflightHeight : 0;

    // 3a. PromptBox footer hit-test (works on both Home and Session screens)
    const activePromptWidth = isHomeNow ? homePromptWidth : Math.max(18, Math.min(LAYOUT.HOME_PROMPT_MAX_WIDTH, composerWidthNow));
    const promptLeftX = isHomeNow ? Math.floor((size.cols - activePromptWidth) / 2) : padXNow;
    let promptBottomRow = bodyHeight - 1; // 1-based bottom row of PromptBox
    if (!isHomeNow) {
      promptBottomRow = bodyHeight - 1; // marginBottom={1} leaves 1 row above home.footer
    } else {
      const logoH = size.cols < 29 || mono ? 1 : 5;
      const centerContentH = logoH + 1 + (acH > 0 ? acH + 1 : 0) + 1 + promptH;
      const contentStartY = Math.max(0, Math.floor((bodyHeight - centerContentH) / 2));
      promptBottomRow = pfOffset + contentStartY + centerContentH;
    }

    const footerRow1Based = promptBottomRow;
    const footerLayout = computePromptFooterLayout({
      effectiveWidth: activePromptWidth,
      modeLabel: agyMode,
      modelLabel: activeModelDisplay,
      effortLabel: displayedEffort,
      statusBadge: badge?.label,
      isBusy,
      animations,
      mono,
    });

    if (mouse.y === footerRow1Based) {
      const hitTarget = hitTestPromptFooter(mouse.x - 1 - promptLeftX, footerLayout);
      if (mouse.action === "move") {
        setFooterHoverTarget(hitTarget);
        setHoveredPermIdx(null);
        setHoveredAcIdx(null);
        setHoveredDiffId(null);
        return;
      }
      if (mouse.action === "down" && mouse.button === "left" && hitTarget) {
        if (hitTarget.kind === "mode") cycleMode();
        else if (hitTarget.kind === "model") openModal("model");
        else if (hitTarget.kind === "effort") openModal("effort");
        else if (hitTarget.kind === "commands") openModal("command");
        return;
      }
    } else {
      setFooterHoverTarget(null);
    }

    // 3b. AutocompletePopover mouse hit-test (above PromptBox)
    if (autocomplete && acH > 0) {
      const acWidth = isHomeNow
        ? Math.max(24, Math.min(LAYOUT.HOME_PROMPT_MAX_WIDTH, size.cols - 4, 64))
        : Math.max(24, Math.min(LAYOUT.POPOVER_WIDTH + 12, composerWidthNow, 64));
      const acLeftX = isHomeNow ? Math.floor((size.cols - acWidth) / 2) : padXNow;
      const acTop1Based = isHomeNow
        ? promptBottomRow - promptH - acH - 1
        : promptBottomRow - promptH - acH + 1;
      const acLocalX = mouse.x - 1 - acLeftX;
      const acLocalY = mouse.y - acTop1Based;
      const acHit = hitTestAutocomplete(acLocalX, acLocalY, {
        width: acWidth,
        itemCount: autocomplete.items.length,
        mono,
      });
      if (mouse.action === "move") {
        setHoveredAcIdx(acHit);
        if (acHit !== null) setAcIndex(acHit);
      } else if (mouse.action === "down" && mouse.button === "left" && acHit !== null) {
        const item = autocomplete.items[acHit];
        if (item) {
          if (item.kind === "command") {
            setInputWithCursor("");
            if (!isBusy) void handleSubmit(item.insertText);
          } else {
            const next = applyAutocompleteItem(input, autocomplete, item);
            setInputWithCursor(next);
          }
        }
        return;
      }
    } else {
      setHoveredAcIdx(null);
    }

    // 3c. PermissionDock mouse hit-test (Session screen, above Autocomplete/PromptBox)
    if (!isHomeNow && activePermission && permH > 0) {
      const permBottom1Based = promptBottomRow - promptH - acH;
      const permTop1Based = permBottom1Based - permH + 1;
      const permLocalX = mouse.x - 1 - padXNow;
      const permLocalY = mouse.y - permTop1Based;
      const permHit = hitTestPermissionDock(permLocalX, permLocalY, {
        width: Math.max(24, composerWidthNow),
        options: activePermission.options,
        hasSummary: activePermission.summary !== activePermission.title,
        dockHeight: permH,
      });
      if (mouse.action === "move") {
        setHoveredPermIdx(permHit);
      } else if (mouse.action === "down" && mouse.button === "left" && permHit !== null) {
        const chosen = activePermission.options[permHit];
        if (chosen) {
          acpRef.current?.respondPermission(activePermission.requestId, chosen.optionId);
          setActivePermission(null);
          setHoveredPermIdx(null);
          showNotice(`Permission: ${chosen.name}`);
        }
        return;
      }
    } else {
      setHoveredPermIdx(null);
    }

    // 3d. Transcript wheel, scrollbar click, jump-to-bottom pill, diff expand & thinking chip clicks
    if (mouse.action === "wheelUp") {
      setTranscriptScroll((prev) => Math.min(maxScrollRef.current, prev + 3));
      return;
    }
    if (mouse.action === "wheelDown") {
      setTranscriptScroll((prev) => {
        const next = Math.max(0, Math.min(maxScrollRef.current, prev) - 3);
        if (next === 0) setHasUnreadBelow(false);
        return next;
      });
      return;
    }

    if (!isHomeNow) {
      const vpTop1Based = 1 + pfOffset;
      const vpHeight = transcriptMetrics.viewportHeight || viewportHeightRef.current;
      const vpBottom1Based = vpTop1Based + vpHeight - 1;
      const scrollbarCol1Based = mainWidth - padXNow;

      // Click scrolled banner / `↓ New messages` pill (directly below transcript viewport) to jump to bottom
      if (
        mouse.action === "down" &&
        mouse.button === "left" &&
        transcriptScrollRef.current > 0 &&
        mouse.y === vpBottom1Based + 1
      ) {
        resetTranscriptScrollToBottom();
        return;
      }

      // Click vertical scrollbar track to jump
      if (
        mouse.action === "down" &&
        mouse.button === "left" &&
        maxScrollRef.current > 0 &&
        mouse.x === scrollbarCol1Based &&
        mouse.y >= vpTop1Based &&
        mouse.y <= vpBottom1Based
      ) {
        const target = hitTestTranscriptScrollbar(
          mouse.y - vpTop1Based,
          vpHeight,
          maxScrollRef.current,
        );
        setTranscriptScroll(target);
        if (target === 0) setHasUnreadBelow(false);
        return;
      }

      // Hit-test clickable diff expand/collapse footers and `▸ Thinking · Ctrl+O` chips
      if (mouse.y >= vpTop1Based && mouse.y <= vpBottom1Based) {
        const contentY = (mouse.y - vpTop1Based) + Math.max(0, maxScrollRef.current - transcriptScrollRef.current);
        const bounds = layoutMetricsRef.current.entryBounds;
        let hitDiff: string | null = null;
        let hitThinking = false;
        for (const b of bounds) {
          if (contentY >= b.top && contentY < b.top + b.height) {
            if (b.role === "diff") {
              hitDiff = b.id;
            } else if (b.role === "reasoning" && !showThinking) {
              hitThinking = true;
            }
            break;
          }
        }
        if (mouse.action === "move") {
          setHoveredDiffId(hitDiff);
        } else if (mouse.action === "down" && mouse.button === "left") {
          if (hitDiff) {
            toggleDiffExpanded(hitDiff);
            return;
          }
          if (hitThinking) {
            toggleThinking(true);
            return;
          }
        }
      } else if (mouse.action === "move") {
        setHoveredDiffId(null);
      }
    }

    if (mouse.action === "down" && mouse.button === "left" && shellFocused) {
      setShellFocused(false);
    }
  };
  handleMouseEventRef.current = handleMouseEvent;

  // Smart bracketed paste (`usePaste`): <=3 lines inline, >=4 lines collapsed chip
  usePaste(
    (raw) => {
      if (!raw) return;
      if (modal !== "none") {
        const single = raw.replace(/\r?\n/g, " ");
        setModalQuery((prev) => prev + single);
        return;
      }
      if (shellFocused && rightPaneMode === "shell") {
        const single = raw.replace(/\r?\n/g, " ");
        setShellInput((prev) => prev + single);
        return;
      }
      if (activePermission) return;

      const { insertText, block } = processPastedText(raw, pasteBlocksRef.current);
      if (!insertText) return;
      if (block) {
        pasteBlocksRef.current = [...pasteBlocksRef.current, block];
        showNotice(`Collapsed ${block.lineCount} pasted lines (expanded on send)`);
      }
      const next = insertTextAtCursor(input, cursorPos, insertText);
      setInput(next.value);
      setCursorPos(next.cursor);
      historyCursorRef.current = null;
    },
    { isActive: isRawModeSupported },
  );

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
      setTranscriptScroll((prev) => {
        const next = Math.max(0, Math.min(maxScrollRef.current, prev) - step);
        if (next === 0) setHasUnreadBelow(false);
        return next;
      });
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

    // 7. Multi-line PromptBox composer, history & word-level editing
    if (key.tab) {
      cycleMode();
      return;
    }
    // Insert newline on Shift+Enter, Alt+Enter, Ctrl+J, or Kitty Shift+Enter
    if (
      (key.return && (key.shift || key.meta)) ||
      (key.ctrl && ch === "j") ||
      ch === "\n" ||
      ch === "[27;2;13~"
    ) {
      const next = insertTextAtCursor(input, cursorPos, "\n");
      setInput(next.value);
      setCursorPos(next.cursor);
      historyCursorRef.current = null;
      return;
    }
    // Word navigation: Ctrl+Left / Alt+Left & Ctrl+Right / Alt+Right
    if (key.leftArrow && (key.ctrl || key.meta)) {
      setCursorPos(moveWordLeft(input, cursorPos));
      return;
    }
    if (key.rightArrow && (key.ctrl || key.meta)) {
      setCursorPos(moveWordRight(input, cursorPos));
      return;
    }
    // Word delete: Ctrl+W, Ctrl+Backspace, Alt+Backspace
    if ((key.ctrl && ch === "w") || ((key.backspace || key.delete) && (key.ctrl || key.meta))) {
      const next = deleteWordBackward(input, cursorPos);
      setInput(next.value);
      setCursorPos(next.cursor);
      historyCursorRef.current = null;
      return;
    }
    // Clear current line up to cursor: Ctrl+U
    if (key.ctrl && ch === "u") {
      const next = clearCurrentLine(input, cursorPos);
      setInput(next.value);
      setCursorPos(next.cursor);
      if (next.value.length === 0) pasteBlocksRef.current = [];
      historyCursorRef.current = null;
      return;
    }
    // Up/Down: move vertically inside multi-line prompt first; at top/bottom edge recall history
    if (key.upArrow) {
      const moved = moveCursorVertical(input, cursorPos, -1);
      if (moved !== null) {
        setCursorPos(moved);
        return;
      }
      if (promptHistory.length > 0) {
        if (historyCursorRef.current === null) {
          historyDraftRef.current = input;
          historyCursorRef.current = promptHistory.length - 1;
        } else if (historyCursorRef.current > 0) {
          historyCursorRef.current -= 1;
        }
        const entry = promptHistory[historyCursorRef.current];
        if (entry !== undefined) {
          pasteBlocksRef.current = [];
          setInput(entry);
          setCursorPos([...entry].length);
        }
      }
      return;
    }
    if (key.downArrow) {
      const moved = moveCursorVertical(input, cursorPos, 1);
      if (moved !== null) {
        setCursorPos(moved);
        return;
      }
      if (historyCursorRef.current !== null) {
        if (historyCursorRef.current < promptHistory.length - 1) {
          historyCursorRef.current += 1;
          const entry = promptHistory[historyCursorRef.current];
          pasteBlocksRef.current = [];
          setInput(entry);
          setCursorPos([...entry].length);
        } else {
          historyCursorRef.current = null;
          pasteBlocksRef.current = [];
          setInput(historyDraftRef.current);
          setCursorPos([...historyDraftRef.current].length);
        }
      }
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
      const next = deleteBackwardChar(input, cursorPos, pasteBlocksRef.current);
      setInput(next.value);
      setCursorPos(next.cursor);
      if (next.value.length === 0) pasteBlocksRef.current = [];
      historyCursorRef.current = null;
      return;
    }
    if (!key.ctrl && !key.meta && ch) {
      const next = insertTextAtCursor(input, cursorPos, ch);
      setInput(next.value);
      setCursorPos(next.cursor);
      historyCursorRef.current = null;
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

  const bindMessageRef = (id: string) => (el: DOMElement | null) => {
    if (el) messageRefs.current.set(id, el);
    else messageRefs.current.delete(id);
  };

  const renderMessage = (entry: ChatEntry, contentWidth: number) => {
    const safeW = Math.max(20, contentWidth);
    if (entry.role === "divider") {
      const labelText = ` ${mono ? monoSanitize(entry.text) : entry.text} `;
      const fillChar = mono ? "-" : "\u2500";
      const side = Math.max(2, Math.floor((safeW - [...labelText].length) / 2));
      const line = `${fillChar.repeat(side)}${labelText}${fillChar.repeat(side)}`;
      return (
        <Box key={entry.id} ref={bindMessageRef(entry.id)} marginY={1} justifyContent="center">
          <Text color={mono ? undefined : textMuted} wrap="truncate-end">
            {line}
          </Text>
        </Box>
      );
    }
    if (entry.role === "user") {
      const content = mono ? monoSanitize(entry.text) : entry.text;
      return (
        <Box
          key={entry.id}
          ref={bindMessageRef(entry.id)}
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
      if (!showThinking) {
        const chip = mono ? "[>] Thinking - Ctrl+O" : "\u25b8 Thinking \u00b7 Ctrl+O";
        return (
          <Box key={entry.id} ref={bindMessageRef(entry.id)} marginBottom={1} paddingLeft={1}>
            <Text color={mono ? undefined : textMuted}>{chip}</Text>
          </Box>
        );
      }
      const snippet = formatReasoningPreview(entry.text, 320);
      const header = mono ? "[v] Thinking" : "\u25be Thinking";
      return (
        <Box
          key={entry.id}
          ref={bindMessageRef(entry.id)}
          flexDirection="column"
          marginBottom={1}
          paddingLeft={1}
        >
          <Text color={mono ? undefined : textMuted}>{header}</Text>
          <Text color={mono ? undefined : textMuted} italic={!mono} wrap="wrap">
            {`${mono ? "[think]" : "\u25ab"} ${mono ? monoSanitize(snippet) : snippet}`}
          </Text>
        </Box>
      );
    }
    if (entry.role === "tool") {
      const { icon, color } = resolveToolStatusVisual(entry.status, theme, mono);
      const isActive = isToolActiveStatus(entry.status);
      const elapsedMs =
        entry.startedAt !== undefined
          ? (entry.finishedAt ?? Date.now()) - entry.startedAt
          : undefined;
      const elapsedSuffix =
        elapsedMs !== undefined && (isActive || elapsedMs >= 200)
          ? ` (${formatElapsedDuration(elapsedMs)})`
          : "";
      void toolTimerTick;
      const activePrefix = isActive ? (mono ? "* " : "\u25cf ") : "";
      const displayText = formatRelativeToolPath(entry.text, process.cwd());
      return (
        <Box key={entry.id} ref={bindMessageRef(entry.id)} marginBottom={0} paddingLeft={1}>
          <Text color={mono ? undefined : color}>
            {`${activePrefix}${icon} ${mono ? monoSanitize(displayText) : displayText}`}
          </Text>
          {elapsedSuffix ? (
            <Text color={mono ? undefined : textMuted}>{elapsedSuffix}</Text>
          ) : null}
        </Box>
      );
    }
    if (entry.role === "diff") {
      return (
        <Box key={entry.id} ref={bindMessageRef(entry.id)} marginBottom={1}>
          <DiffViewer
            path={entry.path ?? "file"}
            diffText={entry.text}
            width={safeW}
            mode={diffMode}
            theme={theme}
            mono={mono}
            expanded={expandedDiffIds.has(entry.id)}
            hoveredExpand={hoveredDiffId === entry.id}
          />
        </Box>
      );
    }
    if (entry.role === "error") {
      return (
        <Box key={entry.id} ref={bindMessageRef(entry.id)} marginBottom={1} paddingLeft={1}>
          <Text color={mono ? undefined : theme.text.feedback.error.base} wrap="wrap">
            {`${mono ? "!" : ICONS.failed} ${mono ? monoSanitize(entry.text) : entry.text}`}
          </Text>
        </Box>
      );
    }
    if (entry.role === "system") {
      return (
        <Box key={entry.id} ref={bindMessageRef(entry.id)} marginBottom={1} paddingLeft={1}>
          <Text color={mono ? undefined : textMuted} wrap="wrap">
            {mono ? monoSanitize(entry.text) : entry.text}
          </Text>
        </Box>
      );
    }
    return (
      <Box
        key={entry.id}
        ref={bindMessageRef(entry.id)}
        marginBottom={1}
        paddingLeft={1}
        flexDirection="column"
      >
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
    if (!isBusy && !streamingAssistant && !streamingReasoning) return null;
    const reasoningPreview = streamingReasoning ? formatReasoningPreview(streamingReasoning, 320) : "";
    return (
      <Box flexDirection="column" marginBottom={1}>
        {streamingReasoning ? (
          showThinking && reasoningPreview ? (
            <Box flexDirection="column" paddingLeft={1} marginBottom={streamingAssistant ? 1 : 0}>
              <Text color={mono ? undefined : textMuted}>
                {mono ? "[v] Thinking" : "\u25be Thinking"}
              </Text>
              <Text color={mono ? undefined : textMuted} italic={!mono} wrap="wrap">
                {`${mono ? "[think]" : "\u25ab"} ${mono ? monoSanitize(reasoningPreview) : reasoningPreview}`}
              </Text>
            </Box>
          ) : (
            <Box paddingLeft={1} marginBottom={streamingAssistant ? 1 : 0}>
              <Text color={mono ? undefined : textMuted}>
                {mono ? "[>] Thinking - Ctrl+O" : "\u25b8 Thinking \u00b7 Ctrl+O"}
              </Text>
            </Box>
          )
        ) : null}
        {streamingAssistant ? (
          <Box paddingLeft={1} flexDirection="column">
            <MarkdownView content={streamingAssistant} maxWidth={safeW - 2} theme={theme} mono={mono} />
          </Box>
        ) : isBusy ? (
          <Box paddingLeft={1}>
            <Text color={mono ? undefined : textMuted}>
              {mono ? "..." : "\u25aa ..."}
            </Text>
          </Box>
        ) : null}
      </Box>
    );
  };

  // Keep reasoning entries in transcript so Editorial Balanced renders `▸ Thinking · Ctrl+O` chip when hidden
  const visibleTranscriptMessages = messages;

  // Measure transcript viewport, content height, composer/overlay heights, and clickable entry bounds
  useEffect(() => {
    if (miniMode) return;
    const vp = transcriptViewportRef.current;
    const ct = transcriptContentRef.current;
    if (vp && ct) {
      const viewportHeight = measureElement(vp).height;
      const contentHeight = measureElement(ct).height;
      const prevContentHeight = prevContentHeightRef.current;
      prevContentHeightRef.current = contentHeight;

      // Non-yanking sticky scroll: preserve user reading position while streaming grows content
      if (
        prevContentHeight > 0 &&
        contentHeight > prevContentHeight &&
        transcriptScrollRef.current > 0
      ) {
        const delta = contentHeight - prevContentHeight;
        const newMax = Math.max(0, contentHeight - viewportHeight);
        setTranscriptScroll((prev) => Math.min(newMax, prev + delta));
        setHasUnreadBelow(true);
      }

      setTranscriptMetrics((prev) =>
        prev.contentHeight === contentHeight && prev.viewportHeight === viewportHeight
          ? prev
          : { contentHeight, viewportHeight },
      );

      // Measure per-entry vertical bounds (paddingTop={1} inside content box)
      const bounds: Array<{ id: string; role: ChatEntry["role"]; top: number; height: number }> = [];
      let yCursor = 1;
      for (const m of visibleTranscriptMessages) {
        const el = messageRefs.current.get(m.id);
        if (!el) continue;
        const h = measureElement(el).height;
        const marginBottom = m.role === "tool" ? 0 : m.role === "divider" ? 2 : 1;
        const top = m.role === "divider" ? yCursor + 1 : yCursor;
        bounds.push({ id: m.id, role: m.role, top, height: h });
        yCursor += h + marginBottom;
      }
      layoutMetricsRef.current.entryBounds = bounds;
    } else {
      prevContentHeightRef.current = 0;
      layoutMetricsRef.current.entryBounds = [];
    }

    if (promptBoxRef.current) {
      layoutMetricsRef.current.promptHeight = measureElement(promptBoxRef.current).height;
    }
    layoutMetricsRef.current.permHeight = permDockRef.current
      ? measureElement(permDockRef.current).height + 1 // marginBottom={1}
      : 0;
    layoutMetricsRef.current.acHeight = autocompleteRef.current
      ? measureElement(autocompleteRef.current).height
      : 0;
    layoutMetricsRef.current.preflightHeight = preflightBannerRef.current
      ? measureElement(preflightBannerRef.current).height
      : 0;
  });

  const maxScroll = Math.max(0, transcriptMetrics.contentHeight - transcriptMetrics.viewportHeight);
  maxScrollRef.current = maxScroll;
  viewportHeightRef.current = Math.max(4, transcriptMetrics.viewportHeight || size.rows - 8);
  const clampedScroll = Math.max(0, Math.min(maxScroll, transcriptScroll));
  const scrollTop = Math.max(0, maxScroll - clampedScroll);
  const scrollbar = computeScrollbarMetrics(
    transcriptMetrics.contentHeight,
    transcriptMetrics.viewportHeight,
    scrollTop,
  );

  useEffect(() => {
    if (transcriptScroll > maxScroll) {
      setTranscriptScroll(maxScroll);
    }
    if (transcriptScroll === 0 && hasUnreadBelow) {
      setHasUnreadBelow(false);
    }
  }, [maxScroll, transcriptScroll, hasUnreadBelow]);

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
  const transcriptContentWidth = scrollbar.visible ? Math.max(20, composerWidth - 1) : composerWidth;

  const renderPreflightBanner = () => {
    if (!preflightMissing) return null;
    const msg = mono
      ? `! agy CLI not found on PATH (${monoSanitize(preflightMissing)}) - install agy & run /reconnect [dismiss]`
      : `! agy CLI not found on PATH (${preflightMissing}) \u00b7 install agy & run /reconnect  [dismiss]`;
    return (
      <Box
        ref={preflightBannerRef}
        flexShrink={0}
        width={size.cols}
        paddingX={padX}
        backgroundColor={mono ? undefined : bgRaisedHigh}
      >
        <Text color={mono ? undefined : theme.hue.orange["400"]} wrap="truncate-end">
          {msg}
        </Text>
      </Box>
    );
  };

  const renderScrollbar = () => {
    if (!scrollbar.visible) return null;
    const thumbChar = mono ? "#" : "\u2588";
    const trackChar = mono ? "|" : "\u2502";
    return (
      <Box flexDirection="column" width={1} flexShrink={0}>
        {Array.from({ length: scrollbar.trackHeight }, (_, idx) => {
          const isThumb =
            idx >= scrollbar.thumbStart && idx < scrollbar.thumbStart + scrollbar.thumbSize;
          return (
            <Text
              key={idx}
              color={mono ? undefined : isThumb ? accentColor : bgRaisedHigh}
            >
              {isThumb ? thumbChar : trackChar}
            </Text>
          );
        })}
      </Box>
    );
  };

  return (
    <Box
      flexDirection="column"
      width={size.cols}
      height={size.rows}
      overflow="hidden"
      backgroundColor={mono ? undefined : bgBase}
    >
      {renderSlot("app")}
      {renderPreflightBanner()}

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
            <Box ref={autocompleteRef} flexShrink={0}>
              <AutocompletePopover
                state={autocomplete}
                selectedIndex={acIndex}
                hoveredIndex={hoveredAcIdx}
                maxWidth={Math.min(LAYOUT.HOME_PROMPT_MAX_WIDTH, size.cols - 4)}
                accentColor={accentColor}
                surfaceBg={bgRaised}
                selectedBg={bgRaisedHigh}
                textBase={textBase}
                textMuted={textMuted}
                mono={mono}
              />
            </Box>
          ) : null}
          <Box ref={promptBoxRef} marginTop={1} flexShrink={0}>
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
              hoveredFooterTarget={hoveredFooterTarget}
              footerStatusSlot={renderSlot("prompt.footer.status")}
              footerFileSlot={renderSlot("prompt.footer.file")}
              footerExtraSlot={renderSlot("prompt.footer")}
            />
          </Box>
        </Box>
      ) : (
        <Box flexGrow={1} flexDirection="row" width={size.cols}>
          <Box flexDirection="column" width={mainWidth} paddingX={padX}>
            <Box flexGrow={1} flexDirection="row" overflow="hidden">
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
                  {visibleTranscriptMessages.map((m) => renderMessage(m, transcriptContentWidth))}
                  {renderLiveStreaming(transcriptContentWidth)}
                </Box>
              </Box>
              {renderScrollbar()}
            </Box>
            {clampedScroll > 0 ? (
              <Box justifyContent="flex-end" flexShrink={0}>
                <Text color={mono ? undefined : accentColor} bold={hasUnreadBelow}>
                  {hasUnreadBelow
                    ? mono
                      ? `v New messages (-${clampedScroll}L)`
                      : `\u2193 New messages (-${clampedScroll}L)`
                    : `[scrolled -${clampedScroll}L ${mono ? "-" : "\u00b7"} PgDn or click to bottom]`}
                </Text>
              </Box>
            ) : null}
            {renderSlot("session.composer.top")}
            {activePermission ? (
              <Box ref={permDockRef} flexShrink={0}>
                <PermissionDock
                  request={activePermission}
                  selectedIndex={permIndex}
                  hoveredIndex={hoveredPermIdx}
                  width={composerWidth}
                  theme={theme}
                  mono={mono}
                />
              </Box>
            ) : null}
            {autocomplete ? (
              <Box ref={autocompleteRef} flexShrink={0}>
                <AutocompletePopover
                  state={autocomplete}
                  selectedIndex={acIndex}
                  hoveredIndex={hoveredAcIdx}
                  maxWidth={Math.min(LAYOUT.POPOVER_WIDTH + 12, composerWidth)}
                  accentColor={accentColor}
                  surfaceBg={bgRaised}
                  selectedBg={bgRaisedHigh}
                  textBase={textBase}
                  textMuted={textMuted}
                  mono={mono}
                />
              </Box>
            ) : null}
            <Box ref={promptBoxRef} marginBottom={1} flexShrink={0}>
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
                hoveredFooterTarget={hoveredFooterTarget}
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
            flexShrink={0}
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

      {/* Floating Toast overlay (does not shift Sidebar Y coordinates or cover preflight banner) */}
      {toast ? (
        <Box
          position="absolute"
          top={preflightMissing ? 2 : 1}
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
