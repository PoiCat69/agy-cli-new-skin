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
  formatAgyModeLabel,
  parseAgyModeInput,
  runAgyTurnStream,
  splitModelIdAndEffort,
  stripModelEffortLabel,
  togglePlanBuildMode,
  type AgyEffort,
  type AgyMode,
  type AgySessionOptions,
} from "./core/agy-bridge.ts";
import {
  checkAgyBinaryAvailable,
  fetchAgyAgents,
  fetchAgyConversations,
  fetchAgyMcpServers,
  fetchAgyModels,
  fetchAgyPlugins,
  fetchAgyServerStatus,
  fetchAgyUsage,
  formatElapsedDuration,
  formatRelativeToolPath,
  normalizeBaseModels,
  scanWorkspaceFiles,
  toggleAgyMcpServer,
  type AgyAgentItem,
  type AgyConversationItem,
  type AgyMcpItem,
  type AgyModelItem,
  type AgyPluginItem,
  type AgyServerStatus,
  type AgyUsageGroup,
} from "./core/agy-control.ts";
import {
  applyAutocompleteItem,
  computeAutocomplete,
  type SlashArgProviderMap,
  type SlashCommandEntry,
} from "./core/autocomplete.ts";
import {
  copyToClipboard,
  extractAllCodeBlocks,
  extractCodeBlockByIndex,
  extractLastAssistantText,
  extractLastCodeBlock,
  type ClipboardResult,
} from "./core/clipboard.ts";
import {
  clearCurrentLine,
  computePromptLines,
  createUndoStack,
  deleteBackwardChar,
  deleteWordBackward,
  expandPasteBlocks,
  expandSinglePasteBlock,
  findPasteBlockAtCursor,
  findPasteBlockAtVisualPos,
  insertTextAtCursor,
  moveCursorVertical,
  moveWordLeft,
  moveWordRight,
  openInExternalEditor,
  processPastedText,
  pushUndoSnapshot,
  redoComposer,
  resolveCursorPosAtVisualPos,
  undoComposer,
  type ComposerUndoStack,
  type ExternalEditorResult,
  type PasteBlock,
} from "./core/composer.ts";
import { DEFAULT_CONFIG, saveConfig, type AgyTuiConfig } from "./core/config.ts";
import {
  checkForUpdateCached,
  fetchGitFileDiff,
  fetchGitStatus,
  formatDoctorReport,
  type GitStatusInfo,
  type UpdateCheckResult,
} from "./core/diagnostics.ts";
import { parseUnifiedDiff } from "./core/diff-parser.ts";
import { formatMiniHeader, monoSanitize } from "./core/frontend-modes.ts";
import { appendPromptHistory, loadPromptHistory } from "./core/history.ts";
import {
  LAYOUT,
  clampSidebarWidth,
  computeScrollbarMetrics,
  getPromptHorizontalPadding,
  resolveDiffViewMode,
  shouldAutoShowSidebar,
  shouldRenderRightPaneFullscreen,
  type DiffViewMode,
} from "./core/layout.ts";
import { parseMarkdown } from "./core/markdown-parser.ts";
import { ICONS, type SoundEvent } from "./core/motion.ts";
import {
  DISABLE_SGR_MOUSE,
  ENABLE_SGR_MOUSE,
  attachStdinInterceptor,
  computeBottomBarLayout,
  computeFindBarLayout,
  computePlanBarLayout,
  computeSessionTabBarLayout,
  hitTestAutocomplete,
  hitTestBottomBar,
  hitTestFindBar,
  hitTestModalPicker,
  hitTestModalRect,
  hitTestPermissionDock,
  hitTestPlanBar,
  hitTestPromptFooter,
  hitTestSessionTabBar,
  hitTestSidebar,
  hitTestTranscriptScrollbar,
  isMouseEscapeChunk,
  parseSgrMouseInput,
  sameSessionTabTarget,
  sameSidebarHoverTarget,
  type BottomBarTargetKind,
  type ElementRect,
  type FindBarTargetKind,
  type MouseEvent,
  type PlanBarTargetKind,
  type SessionTabBarTarget,
  type SessionTabItem,
  type SidebarHoverTarget,
} from "./core/mouse.ts";
import { dispatchAttentionNotification } from "./core/notifications.ts";
import { createSlotRegistry, type SlotContext, type SlotRegistry } from "./core/slots.ts";
import {
  expandSnippetTemplate,
  loadCustomSnippets,
  type CustomSnippet,
} from "./core/snippets.ts";
import {
  listAvailableThemes,
  resolveNamedTheme,
  type CustomThemeDefinition,
} from "./core/themes.ts";
import type { ThemeMode } from "./core/tokens.ts";
import {
  findAdjacentUserTurn,
  formatDefaultExportFilename,
  formatSessionMarkdown,
  searchTranscript,
} from "./core/transcript-tools.ts";
import fs from "node:fs";
import path from "node:path";
import { AgyLogo } from "./components/AgyLogo.tsx";
import { AutocompletePopover } from "./components/AutocompletePopover.tsx";
import { DiffViewer } from "./components/DiffViewer.tsx";
import {
  PreviewModal,
  ShortcutsModal,
  computePreviewExpandSpan,
  computePreviewMaxVisible,
  computeShortcutsMaxScroll,
} from "./components/InfoModals.tsx";
import { MarkdownView, renderHighlightedSegments } from "./components/MarkdownView.tsx";
import { ToastNotification } from "./components/Overlays.tsx";
import { PermissionDock } from "./components/PermissionDock.tsx";
import {
  PromptBox,
  computePromptFooterLayout,
  type PromptFooterTarget,
} from "./components/PromptBox.tsx";
import { ModalPicker, computePickerWindow, type PickerOption } from "./components/Selectors.tsx";
import { SessionTabBar } from "./components/SessionTabBar.tsx";
import { APP_VERSION } from "./core/version.ts";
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
  initialScrollStep?: number;
  initialDiffMaxLines?: number;
  initialSpinnerPreset?: string;
  resumeConversationId?: string;
  continueRecent?: boolean;
  agent?: string;
  addDirs?: string[];
  project?: string;
  serverMode?: AgySessionOptions["serverMode"];
  disableAcp?: boolean;
  disableControlPlane?: boolean;
  sandbox?: boolean;
  dangerouslySkipPermissions?: boolean;
  onAltScreenChange?: (active: boolean) => void;
  onRegisterCleanup?: (cleanup: () => void) => void;
  customThemes?: Record<string, CustomThemeDefinition>;
  customSnippets?: CustomSnippet[];
  slotRegistry?: SlotRegistry;
  acpClientOptions?: AcpClientOptions;
  fallbackStreamRunner?: typeof runAgyTurnStream;
  notificationWriter?: (chunk: string) => void;
  historyDir?: string;
  clipboardWriter?: (text: string) => ClipboardResult;
  preflightCheck?: () => Promise<{ available: boolean; version?: string; error?: string }>;
  externalEditorRunner?: (initialText: string) => ExternalEditorResult;
  gitStatusProvider?: () => Promise<GitStatusInfo | null>;
  gitDiffProvider?: (filePath: string) => Promise<{ title: string; diffText: string; isDiff: boolean }>;
  updateCheckProvider?: () => Promise<UpdateCheckResult>;
  mcpListProvider?: () => Promise<AgyMcpItem[]>;
  mcpToggleProvider?: (name: string, enable: boolean) => Promise<{ ok: boolean; error?: string }>;
  conversationsProvider?: () => Promise<AgyConversationItem[]>;
  agentsProvider?: () => Promise<AgyAgentItem[]>;
  pluginsProvider?: () => Promise<AgyPluginItem[]>;
  serverStatusProvider?: () => Promise<AgyServerStatus>;
}

type ModalKind =
  | "none"
  | "command"
  | "model"
  | "effort"
  | "theme"
  | "sessions"
  | "history"
  | "mcp"
  | "keys"
  | "preview";

interface PreviewModalState {
  title: string;
  subtitle?: string;
  lines: string[];
  isDiff?: boolean;
  scrollOffset: number;
  pasteBlock?: PasteBlock;
}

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
  mode?: AgyMode;
  model?: string;
  durationMs?: number;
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

const EFFORT_LEVELS: readonly AgyEffort[] = ["none", "low", "medium", "high", "xhigh", "max"];

const BUILTIN_SLASH_COMMANDS: SlashCommandEntry[] = [
  { name: "/new", description: "Start a fresh session & clear transcript" },
  { name: "/reconnect", description: "Reconnect persistent ACP stdio transport" },
  { name: "/model", description: "Switch active AGY model (live list)" },
  { name: "/effort", description: "Select reasoning effort (none..max)" },
  { name: "/theme", description: "Open 35+ theme switcher & custom JSON themes" },
  { name: "/dark", description: "Switch theme mode to dark" },
  { name: "/light", description: "Switch theme mode to light" },
  { name: "/plan", description: "Switch to Plan mode (read-only) or /plan <prompt>" },
  { name: "/build", description: "Switch to Build mode & execute plan or /build <prompt>" },
  { name: "/mode", description: "Switch mode (build | plan | accept-edits)" },
  { name: "/sessions", description: "Browse & resume saved AGY conversations" },
  { name: "/resume", description: "Alias for /sessions" },
  { name: "/copy", description: "Copy last reply (/copy code [N] for code block)" },
  { name: "/find", description: "Search transcript in-place (Ctrl+F, n/N jump)" },
  { name: "/export", description: "Export transcript to Markdown (/export [file.md])" },
  { name: "/edit", description: "Compose prompt in external $EDITOR (Ctrl+G)" },
  { name: "/paste", description: "Preview or expand [Pasted N lines] chip (/paste expand)" },
  { name: "/expand", description: "Toggle expand/collapse on diff previews (/expand all|collapse)" },
  { name: "/pane", description: "Cycle right pane (info | agents | shell)" },
  { name: "/shell", description: "Open & focus integrated shell runner" },
  { name: "/diff", description: "Cycle diff view (auto | split | unified)" },
  { name: "/thinking", description: "Toggle agent thinking sequence visibility" },
  { name: "/mouse", description: "Toggle mouse tracking for native drag-selection" },
  { name: "/sound", description: "Toggle opt-in attention notifications" },
  { name: "/animations", description: "Toggle animations / reduced motion" },
  { name: "/git", description: "Refresh Git branch & dirty status" },
  { name: "/mcp", description: "View & connect/disconnect MCP servers" },
  { name: "/agents", description: "List available AGY agents" },
  { name: "/plugins", description: "List installed AGY plugins & status" },
  { name: "/server", description: "Check shared local AGY CLI server status" },
  { name: "/doctor", description: "Run environment, ACP, MCP & terminal diagnostics" },
  { name: "/keys", description: "Open categorized keyboard & mouse shortcuts (F1)" },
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
  initialScrollStep = DEFAULT_CONFIG.scrollStep,
  initialDiffMaxLines = DEFAULT_CONFIG.diffMaxLines,
  initialSpinnerPreset = DEFAULT_CONFIG.spinnerPreset,
  resumeConversationId,
  continueRecent = false,
  agent,
  addDirs,
  project,
  serverMode,
  disableAcp = false,
  disableControlPlane = false,
  sandbox = false,
  dangerouslySkipPermissions = false,
  onAltScreenChange,
  onRegisterCleanup,
  customThemes = {},
  customSnippets,
  slotRegistry,
  acpClientOptions,
  fallbackStreamRunner = runAgyTurnStream,
  notificationWriter,
  historyDir,
  clipboardWriter = copyToClipboard,
  preflightCheck,
  externalEditorRunner,
  gitStatusProvider,
  gitDiffProvider,
  updateCheckProvider,
  mcpListProvider,
  mcpToggleProvider,
  conversationsProvider,
  agentsProvider,
  pluginsProvider,
  serverStatusProvider,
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
  const modeDisplayLabel = formatAgyModeLabel(agyMode);
  const [planReady, setPlanReady] = useState(false);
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
  const scrollStep = Math.max(1, Math.min(12, Math.round(initialScrollStep)));
  const diffMaxLines = Math.max(5, Math.min(200, Math.round(initialDiffMaxLines)));
  const [rightPaneMode, setRightPaneMode] = useState<ActiveRightPane>("sidebar");
  const [shellFocused, setShellFocused] = useState(false);

  // Preflight onboarding banner (when `agy` binary is missing)
  const [preflightMissing, setPreflightMissing] = useState<string | null>(null);
  const [gitStatus, setGitStatus] = useState<GitStatusInfo | null>(null);
  const [updateHint, setUpdateHint] = useState<string | null>(null);
  const acpLatencyMsRef = useRef<number | null>(null);

  // Custom slash snippets (.agyui/commands/*.md + ~/.config/agyui/commands/*.md)
  const loadedSnippets = useMemo<CustomSnippet[]>(
    () => customSnippets ?? (disableControlPlane ? [] : loadCustomSnippets()),
    [customSnippets, disableControlPlane],
  );

  // Prompt, Smart Paste, Undo/Redo, Message Queue & Persistent History
  const shouldPersistHistory = !disableControlPlane || Boolean(historyDir);
  const [input, setInput] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [acIndex, setAcIndex] = useState(0);
  const [promptHistory, setPromptHistory] = useState<string[]>(() =>
    shouldPersistHistory ? loadPromptHistory(historyDir) : [],
  );
  const [queuedPrompts, setQueuedPrompts] = useState<string[]>([]);
  const queuedPromptsRef = useRef<string[]>([]);
  queuedPromptsRef.current = queuedPrompts;
  const undoStackRef = useRef<ComposerUndoStack>(createUndoStack());
  const pasteBlocksRef = useRef<PasteBlock[]>([]);
  const historyCursorRef = useRef<number | null>(null);
  const historyDraftRef = useRef("");
  const historyOptionMapRef = useRef<Map<string, string>>(new Map());
  const [workspaceFiles, setWorkspaceFiles] = useState<string[]>([]);
  const [acpCommands, setAcpCommands] = useState<AcpSlashCommand[]>([]);

  // Inline Transcript Search (Ctrl+F / /find)
  const [findActive, setFindActive] = useState(false);
  const [findInputFocused, setFindInputFocused] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [findMatchIndex, setFindMatchIndex] = useState(0);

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
  const liveThinkingRef = useRef<DOMElement | null>(null);
  const promptBoxRef = useRef<DOMElement | null>(null);
  const permDockRef = useRef<DOMElement | null>(null);
  const autocompleteRef = useRef<DOMElement | null>(null);
  const queueChipRef = useRef<DOMElement | null>(null);
  const planBarRef = useRef<DOMElement | null>(null);
  const findBarRef = useRef<DOMElement | null>(null);
  const preflightBannerRef = useRef<DOMElement | null>(null);
  const modalDialogRef = useRef<DOMElement | null>(null);
  const toastRef = useRef<DOMElement | null>(null);
  const sessionTabBarRef = useRef<DOMElement | null>(null);
  const sidebarRef = useRef<DOMElement | null>(null);
  const jumpBottomRef = useRef<DOMElement | null>(null);
  const scrollbarRef = useRef<DOMElement | null>(null);
  const bottomBarRef = useRef<DOMElement | null>(null);
  const scrollbarDraggingRef = useRef(false);
  const messageRefs = useRef<Map<string, DOMElement>>(new Map());
  const blockRefs = useRef<Map<string, DOMElement>>(new Map());
  const codeHeaderBoundsRef = useRef<
    Array<{ codeIndex: number; top: number; badgeStartCol: number; badgeEndCol: number }>
  >([]);
  const layoutMetricsRef = useRef<{
    promptHeight: number;
    promptRect: ElementRect | null;
    sidebarRect: ElementRect | null;
    permRect: ElementRect | null;
    acRect: ElementRect | null;
    queueRect: ElementRect | null;
    planBarRect: ElementRect | null;
    findRect: ElementRect | null;
    preflightRect: ElementRect | null;
    sessionTabBarRect: ElementRect | null;
    jumpBottomRect: ElementRect | null;
    scrollbarRect: ElementRect | null;
    bottomBarRect: ElementRect | null;
    toastRect: ElementRect | null;
    modalRect: ElementRect | null;
    transcriptVpRect: ElementRect | null;
    permHeight: number;
    acHeight: number;
    queueHeight: number;
    planBarHeight: number;
    findHeight: number;
    preflightHeight: number;
    entryBounds: Array<{ id: string; role: ChatEntry["role"]; top: number; height: number }>;
  }>({
    promptHeight: 4,
    promptRect: null,
    sidebarRect: null,
    permRect: null,
    acRect: null,
    queueRect: null,
    planBarRect: null,
    findRect: null,
    preflightRect: null,
    sessionTabBarRect: null,
    jumpBottomRect: null,
    scrollbarRect: null,
    bottomBarRect: null,
    toastRect: null,
    modalRect: null,
    transcriptVpRect: null,
    permHeight: 6,
    acHeight: 0,
    queueHeight: 0,
    planBarHeight: 0,
    findHeight: 0,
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
  const [agentsList, setAgentsList] = useState<AgyAgentItem[]>([]);
  const [pluginsList, setPluginsList] = useState<AgyPluginItem[]>([]);
  const [serverStatus, setServerStatus] = useState<AgyServerStatus | null>(null);
  const [mcpTogglingName, setMcpTogglingName] = useState<string | null>(null);
  const mcpTogglingRef = useRef<string | null>(null);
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
  const [keysModalScroll, setKeysModalScroll] = useState(0);
  const [previewModalState, setPreviewModalState] = useState<PreviewModalState | null>(null);
  const themeBeforeModalRef = useRef<string | null>(null);

  // Mouse Hover state (Fullscreen SGR 1006)
  const [hoveredSidebarTarget, setHoveredSidebarTarget] = useState<SidebarHoverTarget | null>(null);
  const hoveredSidebarRef = useRef<SidebarHoverTarget | null>(null);
  const [hoveredFooterTarget, setHoveredFooterTarget] = useState<PromptFooterTarget | null>(null);
  const hoveredFooterRef = useRef<PromptFooterTarget | null>(null);
  const [hoveredPromptInput, setHoveredPromptInput] = useState(false);
  const hoveredPromptInputRef = useRef(false);
  const [hoveredPermIdx, setHoveredPermIdx] = useState<number | null>(null);
  const [hoveredAcIdx, setHoveredAcIdx] = useState<number | null>(null);
  const [hoveredDiffId, setHoveredDiffId] = useState<string | null>(null);
  const [hoveredCodeIndex, setHoveredCodeIndex] = useState<number | null>(null);
  const [hoveredModalClose, setHoveredModalClose] = useState(false);
  const hoveredModalCloseRef = useRef(false);
  const [hoveredModalExpand, setHoveredModalExpand] = useState(false);
  const hoveredModalExpandRef = useRef(false);
  const [hoveredModalFooter, setHoveredModalFooter] = useState(false);
  const hoveredModalFooterRef = useRef(false);
  const [hoveredToast, setHoveredToast] = useState(false);
  const hoveredToastRef = useRef(false);
  const [hoveredPreflightDismiss, setHoveredPreflightDismiss] = useState(false);
  const hoveredPreflightDismissRef = useRef(false);
  const [hoveredQueueChip, setHoveredQueueChip] = useState(false);
  const hoveredQueueChipRef = useRef(false);
  const [hoveredPlanBarTarget, setHoveredPlanBarTarget] = useState<PlanBarTargetKind | null>(null);
  const hoveredPlanBarTargetRef = useRef<PlanBarTargetKind | null>(null);
  const [hoveredJumpBottom, setHoveredJumpBottom] = useState(false);
  const hoveredJumpBottomRef = useRef(false);
  const [hoveredScrollbar, setHoveredScrollbar] = useState(false);
  const hoveredScrollbarRef = useRef(false);
  const [hoveredThinkingId, setHoveredThinkingId] = useState<string | null>(null);
  const hoveredThinkingIdRef = useRef<string | null>(null);
  const [hoveredFindTarget, setHoveredFindTarget] = useState<FindBarTargetKind | null>(null);
  const hoveredFindTargetRef = useRef<FindBarTargetKind | null>(null);
  const [hoveredBottomTarget, setHoveredBottomTarget] = useState<BottomBarTargetKind | null>(null);
  const hoveredBottomTargetRef = useRef<BottomBarTargetKind | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(resumeConversationId ?? null);
  const [sessionTabScroll, setSessionTabScroll] = useState(0);
  const [hoveredSessionTab, setHoveredSessionTab] = useState<SessionTabBarTarget | null>(null);
  const hoveredSessionTabRef = useRef<SessionTabBarTarget | null>(null);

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
  const setPromptInputHovered = (next: boolean) => {
    if (hoveredPromptInputRef.current !== next) {
      hoveredPromptInputRef.current = next;
      setHoveredPromptInput(next);
    }
  };
  const setModalCloseHovered = (next: boolean) => {
    if (hoveredModalCloseRef.current !== next) {
      hoveredModalCloseRef.current = next;
      setHoveredModalClose(next);
    }
  };
  const setModalExpandHovered = (next: boolean) => {
    if (hoveredModalExpandRef.current !== next) {
      hoveredModalExpandRef.current = next;
      setHoveredModalExpand(next);
    }
  };
  const setModalFooterHovered = (next: boolean) => {
    if (hoveredModalFooterRef.current !== next) {
      hoveredModalFooterRef.current = next;
      setHoveredModalFooter(next);
    }
  };
  const setToastHovered = (next: boolean) => {
    if (hoveredToastRef.current !== next) {
      hoveredToastRef.current = next;
      setHoveredToast(next);
    }
  };
  const setPreflightDismissHovered = (next: boolean) => {
    if (hoveredPreflightDismissRef.current !== next) {
      hoveredPreflightDismissRef.current = next;
      setHoveredPreflightDismiss(next);
    }
  };
  const setQueueChipHovered = (next: boolean) => {
    if (hoveredQueueChipRef.current !== next) {
      hoveredQueueChipRef.current = next;
      setHoveredQueueChip(next);
    }
  };
  const setPlanBarTargetHovered = (next: PlanBarTargetKind | null) => {
    if (hoveredPlanBarTargetRef.current !== next) {
      hoveredPlanBarTargetRef.current = next;
      setHoveredPlanBarTarget(next);
    }
  };
  const setJumpBottomHovered = (next: boolean) => {
    if (hoveredJumpBottomRef.current !== next) {
      hoveredJumpBottomRef.current = next;
      setHoveredJumpBottom(next);
    }
  };
  const setScrollbarHovered = (next: boolean) => {
    if (hoveredScrollbarRef.current !== next) {
      hoveredScrollbarRef.current = next;
      setHoveredScrollbar(next);
    }
  };
  const setThinkingIdHovered = (next: string | null) => {
    if (hoveredThinkingIdRef.current !== next) {
      hoveredThinkingIdRef.current = next;
      setHoveredThinkingId(next);
    }
  };
  const setFindTargetHovered = (next: FindBarTargetKind | null) => {
    if (hoveredFindTargetRef.current !== next) {
      hoveredFindTargetRef.current = next;
      setHoveredFindTarget(next);
    }
  };
  const setBottomTargetHovered = (next: BottomBarTargetKind | null) => {
    if (hoveredBottomTargetRef.current !== next) {
      hoveredBottomTargetRef.current = next;
      setHoveredBottomTarget(next);
    }
  };
  const setSessionTabHovered = (next: SessionTabBarTarget | null) => {
    if (!sameSessionTabTarget(hoveredSessionTabRef.current, next)) {
      hoveredSessionTabRef.current = next;
      setHoveredSessionTab(next);
    }
  };
  const clearAllHoverStates = () => {
    setHoverTarget(null);
    setFooterHoverTarget(null);
    setPromptInputHovered(false);
    setHoveredPermIdx(null);
    setHoveredAcIdx(null);
    setHoveredDiffId(null);
    setHoveredCodeIndex(null);
    setModalCloseHovered(false);
    setModalExpandHovered(false);
    setModalFooterHovered(false);
    setToastHovered(false);
    setPreflightDismissHovered(false);
    setQueueChipHovered(false);
    setPlanBarTargetHovered(null);
    setJumpBottomHovered(false);
    setScrollbarHovered(false);
    setThinkingIdHovered(null);
    setFindTargetHovered(null);
    setBottomTargetHovered(null);
    setSessionTabHovered(null);
  };

  // Toast (+ hover-paused queue for pendingCount per PRD FR-05)
  const [toast, setToast] = useState<{ title?: string; message: string } | null>({
    message: `${mono ? "OK" : ICONS.connected} Theme: ${initialThemeName} (${initialThemeMode}) ${mono ? "-" : "\u00b7"} agy v1.6.4`,
  });
  const activeToastRef = useRef<{ title?: string; message: string } | null>(null);
  activeToastRef.current = toast;
  const [toastQueue, setToastQueue] = useState<Array<{ title?: string; message: string }>>([]);
  const toastQueueRef = useRef<Array<{ title?: string; message: string }>>([]);
  toastQueueRef.current = toastQueue;
  const sessionEpochRef = useRef(0);
  const prevMiniModeRef = useRef(initialMini);
  const appEnteredAltScreenRef = useRef(false);
  const onAltScreenChangeRef = useRef(onAltScreenChange);
  onAltScreenChangeRef.current = onAltScreenChange;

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
  const showThinkingRef = useRef(showThinking);
  showThinkingRef.current = showThinking;
  const reasoningChipShownRef = useRef(false);
  const reasoningFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const assistantFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnStartMsRef = useRef(0);
  const turnModeRef = useRef<AgyMode>(initialMode);
  const turnModelRef = useRef(initialBaseModel);
  const turnHadAssistantRef = useRef(false);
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

  const cleanupRuntime = () => {
    unmountedRef.current = true;
    intentionalCloseRef.current = true;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (reasoningFlushTimerRef.current) {
      clearTimeout(reasoningFlushTimerRef.current);
      reasoningFlushTimerRef.current = null;
    }
    if (assistantFlushTimerRef.current) {
      clearTimeout(assistantFlushTimerRef.current);
      assistantFlushTimerRef.current = null;
    }
    if (titleShimmerTimerRef.current) {
      clearTimeout(titleShimmerTimerRef.current);
      titleShimmerTimerRef.current = null;
    }
    turnCancelledRef.current = true;
    abortRef.current?.abort();
    terminateShellChildren();
    acpRef.current?.close();
    acpRef.current = null;
    acpReadyRef.current = false;
    if (appEnteredAltScreenRef.current && (stdout as Partial<NodeJS.WriteStream>).isTTY) {
      stdout.write("\x1b[?1049l");
      appEnteredAltScreenRef.current = false;
      onAltScreenChangeRef.current?.(false);
    }
  };
  const cleanupRuntimeRef = useRef(cleanupRuntime);
  cleanupRuntimeRef.current = cleanupRuntime;

  useEffect(() => {
    onRegisterCleanup?.(() => cleanupRuntimeRef.current());
  }, [onRegisterCleanup]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      cleanupRuntimeRef.current();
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
    const nextItem = { title, message: monoRef.current ? monoSanitize(message) : message };
    if (hoveredToastRef.current && activeToastRef.current) {
      const nextQueue = [...toastQueueRef.current.slice(-4), nextItem];
      toastQueueRef.current = nextQueue;
      setToastQueue(nextQueue);
      return;
    }
    setToast(nextItem);
  };

  const dismissActiveToast = () => {
    setToastHovered(false);
    if (toastQueueRef.current.length > 0) {
      const [next, ...rest] = toastQueueRef.current;
      toastQueueRef.current = rest;
      setToastQueue(rest);
      setToast(next);
    } else {
      setToast(null);
    }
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

  const clearStreamingTimers = () => {
    if (reasoningFlushTimerRef.current) {
      clearTimeout(reasoningFlushTimerRef.current);
      reasoningFlushTimerRef.current = null;
    }
    if (assistantFlushTimerRef.current) {
      clearTimeout(assistantFlushTimerRef.current);
      assistantFlushTimerRef.current = null;
    }
  };

  const appendStreamingReasoning = (delta: string) => {
    if (!delta) return;
    streamingReasoningRef.current += delta;
    if (!showThinkingRef.current) {
      // Hidden thinking only renders the static `▸ Thinking · Ctrl+O` chip — avoid redrawing per token
      if (!reasoningChipShownRef.current) {
        reasoningChipShownRef.current = true;
        setStreamingReasoning(streamingReasoningRef.current);
      }
      return;
    }
    if (!reasoningChipShownRef.current) {
      reasoningChipShownRef.current = true;
      setStreamingReasoning(streamingReasoningRef.current);
      return;
    }
    if (!reasoningFlushTimerRef.current) {
      reasoningFlushTimerRef.current = setTimeout(() => {
        reasoningFlushTimerRef.current = null;
        if (!unmountedRef.current && showThinkingRef.current && streamingReasoningRef.current) {
          setStreamingReasoning(streamingReasoningRef.current);
        }
      }, 90);
    }
  };

  const appendStreamingAssistant = (delta: string) => {
    if (!delta) return;
    if (streamingReasoningRef.current) {
      if (reasoningFlushTimerRef.current) {
        clearTimeout(reasoningFlushTimerRef.current);
        reasoningFlushTimerRef.current = null;
      }
      const reason = streamingReasoningRef.current;
      streamingReasoningRef.current = "";
      reasoningChipShownRef.current = false;
      setStreamingReasoning("");
      pushMessage({ role: "reasoning", text: reason });
    }
    const wasEmpty = streamingAssistantRef.current.length === 0;
    streamingAssistantRef.current += delta;
    if (wasEmpty) {
      setStreamingAssistant(streamingAssistantRef.current);
      return;
    }
    if (!assistantFlushTimerRef.current) {
      assistantFlushTimerRef.current = setTimeout(() => {
        assistantFlushTimerRef.current = null;
        if (!unmountedRef.current && streamingAssistantRef.current) {
          setStreamingAssistant(streamingAssistantRef.current);
        }
      }, 45);
    }
  };

  const flushStreamingBuffers = () => {
    clearStreamingTimers();
    reasoningChipShownRef.current = false;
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
      turnHadAssistantRef.current = true;
      pushMessage({
        role: "assistant",
        text: assist,
        mode: turnModeRef.current,
        model: turnModelRef.current,
        durationMs: turnStartMsRef.current > 0 ? Math.max(0, Date.now() - turnStartMsRef.current) : undefined,
      });
    }
  };

  const setInputWithCursor = (next: string, nextPos = next.length) => {
    setInput(next);
    setCursorPos(Math.max(0, Math.min([...next].length, nextPos)));
    if (next.length === 0) {
      pasteBlocksRef.current = [];
    }
  };

  const applyComposerEdit = (nextValue: string, nextCursor: number) => {
    undoStackRef.current = pushUndoSnapshot(undoStackRef.current, {
      value: input,
      cursor: cursorPos,
    });
    setInput(nextValue);
    setCursorPos(Math.max(0, Math.min([...nextValue].length, nextCursor)));
    if (nextValue.length === 0) {
      pasteBlocksRef.current = [];
    }
    historyCursorRef.current = null;
  };

  const popLatestQueuedPrompt = () => {
    const current = queuedPromptsRef.current;
    if (current.length === 0) return;
    const popped = current[current.length - 1];
    const nextQueue = current.slice(0, -1);
    queuedPromptsRef.current = nextQueue;
    setQueuedPrompts(nextQueue);
    applyComposerEdit(popped, [...popped].length);
    showNotice("Popped queued prompt back into composer");
  };

  const resetTranscriptScrollToBottom = () => {
    setTranscriptScroll(0);
    setHasUnreadBelow(false);
  };

  const scrollToMessageId = (msgId: string) => {
    const bound = layoutMetricsRef.current.entryBounds.find((b) => b.id === msgId);
    if (!bound) return;
    const targetTop = Math.max(0, Math.min(maxScrollRef.current, bound.top - 1));
    const nextScroll = Math.max(0, maxScrollRef.current - targetTop);
    setTranscriptScroll(nextScroll);
    if (nextScroll === 0) setHasUnreadBelow(false);
  };

  const openPastePreviewModal = (block: PasteBlock) => {
    setPreviewModalState({
      title: `Paste Preview ${block.token}`,
      subtitle: `${block.lineCount} lines · ${block.content.length} chars`,
      lines: block.content.split("\n"),
      isDiff: false,
      scrollOffset: 0,
      pasteBlock: block,
    });
    setModal("preview");
  };

  const refreshMcpServers = () => {
    if (disableControlPlane && !mcpListProvider) return Promise.resolve<AgyMcpItem[]>([]);
    const fn = mcpListProvider ?? fetchAgyMcpServers;
    return fn().then((list) => {
      if (!unmountedRef.current) setMcpServers(list);
      return list;
    });
  };

  const handleToggleMcpServer = async (name: string, explicitEnable?: boolean) => {
    if (!name || mcpTogglingRef.current === name) return;
    const existing = mcpServers.find((m) => m.name === name);
    const nextEnable = explicitEnable !== undefined ? explicitEnable : existing?.status !== "enabled";
    mcpTogglingRef.current = name;
    setMcpTogglingName(name);
    try {
      const res = mcpToggleProvider
        ? await mcpToggleProvider(name, nextEnable)
        : await toggleAgyMcpServer(name, nextEnable);
      if (unmountedRef.current) return;
      if (res.ok) {
        setMcpServers((prev) =>
          prev.map((m) =>
            m.name === name ? { ...m, status: nextEnable ? "enabled" : "disabled" } : m,
          ),
        );
        if (!disableControlPlane || mcpListProvider) {
          void refreshMcpServers();
        }
        showNotice(nextEnable ? `Connected MCP: ${name}` : `Disconnected MCP: ${name}`, "MCP");
      } else {
        showNotice(`Failed to update MCP ${name}: ${res.error ?? "error"}`, "MCP Error");
      }
    } finally {
      if (mcpTogglingRef.current === name) mcpTogglingRef.current = null;
      if (!unmountedRef.current) setMcpTogglingName(null);
    }
  };

  const refreshGitStatus = () => {
    if (disableControlPlane && !gitStatusProvider) return;
    const fn = gitStatusProvider ?? (() => fetchGitStatus(process.cwd()));
    void fn().then((status) => {
      if (!unmountedRef.current) setGitStatus(status);
    });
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
  const handleF1ToggleRef = useRef<() => void>(() => {});

  // Intercept SGR 1006 mouse packets & F1 escape sequences before Ink v8 strips/drops them
  useEffect(() => {
    if (!isRawModeSupported || !stdin) return;
    const trackMouse = !miniMode && mouseEnabled;
    return attachStdinInterceptor(stdin, {
      onMouse: trackMouse
        ? (ev) => {
            handleMouseEventRef.current(ev);
          }
        : undefined,
      onF1: () => {
        handleF1ToggleRef.current();
      },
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

  // Runtime `/mini` alt-screen transition so toggling to Mini restores native scrollback in a real TTY
  useEffect(() => {
    if (prevMiniModeRef.current === miniMode) return;
    prevMiniModeRef.current = miniMode;
    const tty = stdout as Partial<NodeJS.WriteStream>;
    if (!tty.isTTY) return;
    if (miniMode) {
      stdout.write("\x1b[?1049l");
      appEnteredAltScreenRef.current = false;
      onAltScreenChangeRef.current?.(false);
    } else {
      stdout.write("\x1b[?1049h\x1b[H");
      appEnteredAltScreenRef.current = true;
      onAltScreenChangeRef.current?.(true);
    }
  }, [miniMode, stdout]);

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

  // Toast auto-dismiss (5s, hover-to-pause; drains queued toasts when active dismisses)
  useEffect(() => {
    if (!toast) {
      setToastHovered(false);
      return;
    }
    if (hoveredToast) return;
    const t = setTimeout(() => {
      if (toastQueueRef.current.length > 0) {
        const [next, ...rest] = toastQueueRef.current;
        toastQueueRef.current = rest;
        setToastQueue(rest);
        setToast(next);
      } else {
        setToast(null);
      }
    }, 5000);
    return () => clearTimeout(t);
  }, [toast, hoveredToast]);

  // Scan workspace files & fetch control-plane data asynchronously on startup
  useEffect(() => {
    let cancelled = false;
    if (mcpListProvider) {
      void mcpListProvider().then((list) => {
        if (!cancelled && !unmountedRef.current) setMcpServers(list);
      });
    }
    if (conversationsProvider) {
      void conversationsProvider().then((list) => {
        if (!cancelled && !unmountedRef.current) setConversations(list);
      });
    }
    if (agentsProvider) {
      void agentsProvider().then((list) => {
        if (!cancelled && !unmountedRef.current) setAgentsList(list);
      });
    }
    if (pluginsProvider) {
      void pluginsProvider().then((list) => {
        if (!cancelled && !unmountedRef.current) setPluginsList(list);
      });
    }
    if (serverStatusProvider) {
      void serverStatusProvider().then((status) => {
        if (!cancelled && !unmountedRef.current) setServerStatus(status);
      });
    }
    if (disableControlPlane) {
      return () => {
        cancelled = true;
      };
    }
    setWorkspaceFiles(scanWorkspaceFiles(process.cwd(), 250));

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
    if (!mcpListProvider) {
      void fetchAgyMcpServers().then((list) => {
        if (!cancelled) setMcpServers(list);
      });
    }
    if (!agentsProvider) {
      void fetchAgyAgents().then((list) => {
        if (!cancelled) setAgentsList(list);
      });
    }
    if (!pluginsProvider) {
      void fetchAgyPlugins().then((list) => {
        if (!cancelled) setPluginsList(list);
      });
    }
    if (!serverStatusProvider) {
      void fetchAgyServerStatus().then((status) => {
        if (!cancelled) setServerStatus(status);
      });
    }
    if (!conversationsProvider) {
      void fetchAgyConversations().then((list) => {
        if (!cancelled) setConversations(list);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [disableControlPlane, mcpListProvider, conversationsProvider, agentsProvider, pluginsProvider, serverStatusProvider]);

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

  // Git branch/dirty status pill on startup
  useEffect(() => {
    refreshGitStatus();
  }, [disableControlPlane, gitStatusProvider]);

  // Subtle 24h-cached npm update check (non-blocking, skipped in tests / disableControlPlane)
  useEffect(() => {
    if (disableControlPlane && !updateCheckProvider) return;
    let cancelled = false;
    const fn = updateCheckProvider ?? (() => checkForUpdateCached(APP_VERSION));
    void fn().then((res) => {
      if (cancelled || unmountedRef.current) return;
      if (res.updateAvailable && res.latestVersion) {
        setUpdateHint(`v${res.latestVersion} avail`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [disableControlPlane, updateCheckProvider]);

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

    const acpSessionOptions: AgySessionOptions = {
      agent,
      addDirs,
      project,
      serverMode,
      sandbox,
      dangerouslySkipPermissions,
      ...acpClientOptions?.sessionOptions,
    };
    const client = new AgyAcpClient({
      cwd: process.cwd(),
      ...acpClientOptions,
      sessionOptions: acpSessionOptions,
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
        appendStreamingAssistant(ev.text);
      } else if (ev.type === "reasoning_delta") {
        acpTurnHadOutputRef.current = true;
        appendStreamingReasoning(ev.text);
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
        const initStartedAt = Date.now();
        await client.initialize();
        acpLatencyMsRef.current = Math.max(0, Date.now() - initStartedAt);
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

  const addDirsKey = (addDirs ?? []).join("\0");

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
  }, [
    disableAcp,
    agent,
    addDirsKey,
    project,
    serverMode,
    sandbox,
    dangerouslySkipPermissions,
    resumeConversationId,
    continueRecent,
  ]);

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
  const rawShowSidebar =
    !miniMode &&
    (messages.length > 0 || sidebarPref === "show" || rightPaneMode !== "sidebar") &&
    shouldAutoShowSidebar(size.cols, 0, sidebarPref, false);
  // Yield fullscreen right pane when an interactive permission prompt needs user input below 108 cols
  const showSidebar =
    rawShowSidebar && !(activePermission && size.cols < LAYOUT.PANEL_INLINE_THRESHOLD);
  const rightPaneFullscreen = shouldRenderRightPaneFullscreen(size.cols, showSidebar);
  const rawSidebarWidth = rightPaneFullscreen
    ? size.cols
    : clampSidebarWidth(LAYOUT.SIDEBAR_DEFAULT_WIDTH, size.cols);
  const sidebarWidth = rightPaneFullscreen
    ? size.cols
    : Math.min(rawSidebarWidth, Math.max(1, size.cols - 1));
  const mainWidth = rightPaneFullscreen
    ? 0
    : showSidebar
      ? Math.max(1, size.cols - sidebarWidth)
      : size.cols;

  const sessionTabs = useMemo<SessionTabItem[]>(() => {
    const out: SessionTabItem[] = [];
    const seen = new Set<string>(["__current__"]);
    out.push({
      id: "__current__",
      title:
        !activeSessionId && messages.length > 0 && sessionTitle !== "AGY Session"
          ? sessionTitle
          : "New session",
      active: !activeSessionId,
    });
    if (activeSessionId && !conversations.some((c) => c.id === activeSessionId)) {
      seen.add(activeSessionId);
      out.push({
        id: activeSessionId,
        title: sessionTitle !== "AGY Session" ? sessionTitle : activeSessionId.slice(0, 8),
        active: true,
      });
    }
    for (const conv of conversations) {
      if (seen.has(conv.id)) continue;
      seen.add(conv.id);
      out.push({
        id: conv.id,
        title: conv.title || conv.id.slice(0, 8),
        active: conv.id === activeSessionId,
      });
    }
    return out;
  }, [activeSessionId, conversations, messages.length, sessionTitle]);

  const sessionTabBarLayout = useMemo(
    () =>
      computeSessionTabBarLayout({
        cols: size.cols,
        padX: size.cols < 44 ? 1 : 2,
        tabs: sessionTabs,
        scrollOffset: sessionTabScroll,
        mono,
      }),
    [size.cols, sessionTabs, sessionTabScroll, mono],
  );

  const badge = dangerouslySkipPermissions
    ? { label: AGY_FLAG_BADGES.skipPermissions.label, color: theme.hue.red["400"] as string }
    : sandbox
      ? { label: AGY_FLAG_BADGES.sandbox.label, color: theme.hue.orange["400"] as string }
      : undefined;

  // Combined slash commands (built-in + custom snippets + live ACP)
  const allCommands = useMemo(() => {
    const map = new Map<string, SlashCommandEntry>();
    for (const c of BUILTIN_SLASH_COMMANDS) map.set(c.name, c);
    for (const s of loadedSnippets) {
      map.set(s.name, { name: s.name, description: s.description });
    }
    for (const c of acpCommands) {
      if (!map.has(c.name)) map.set(c.name, c);
    }
    return [...map.values()];
  }, [acpCommands, loadedSnippets]);

  const argProviders = useMemo<SlashArgProviderMap>(
    () => ({
      "/theme": () =>
        listAvailableThemes(customThemes).map((name) => ({
          value: name,
          description: customThemes[name] ? "custom" : "built-in",
        })),
      "/model": () =>
        models.map((m) => ({
          value: m.id,
          description: m.label,
        })),
      "/effort": () =>
        (thoughtLevels.length > 0
          ? thoughtLevels.map((lvl) => ({ value: lvl.value, description: lvl.name }))
          : EFFORT_LEVELS.map((lvl) => ({ value: lvl }))),
      "/diff": () => [
        { value: "auto", description: "Wide split, narrow unified" },
        { value: "split", description: "Side-by-side diff" },
        { value: "unified", description: "Full-width unified diff" },
      ],
      "/mode": () => [
        { value: "build", description: "Default Build mode (auto)" },
        { value: "plan", description: "Plan-first read-only mode" },
        { value: "accept-edits", description: "Auto-accept file edits" },
        { value: "auto", description: "Alias for build" },
      ],
      "/mouse": () => [
        { value: "on", description: "Enable hover/click/wheel" },
        { value: "off", description: "Native drag-selection" },
      ],
      "/copy": () => [
        { value: "reply", description: "Copy last assistant reply" },
        { value: "code", description: "Copy last code block (or code N)" },
      ],
      "/expand": () => [
        { value: "all", description: "Expand all diff previews" },
        { value: "collapse", description: "Collapse all diff previews" },
      ],
      "/thinking": () => [
        { value: "show", description: "Show thinking sequence" },
        { value: "hide", description: "Hide thinking sequence" },
      ],
      "/paste": () => [
        { value: "expand", description: "Expand paste chip inline" },
      ],
      "/mcp": () => [
        { value: "enable", description: "Enable/connect an MCP server" },
        { value: "disable", description: "Disable/disconnect an MCP server" },
        ...mcpServers.map((m) => ({
          value: m.name,
          description: `${m.status} (${m.type})`,
        })),
      ],
    }),
    [customThemes, models, thoughtLevels, mcpServers],
  );

  const autocomplete = useMemo(
    () =>
      modal === "none" && !shellFocused && !activePermission && !findInputFocused
        ? computeAutocomplete(input, allCommands, workspaceFiles, 8, argProviders)
        : null,
    [input, allCommands, workspaceFiles, argProviders, modal, shellFocused, activePermission, findInputFocused],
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
        allCommands.map((c) => ({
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
    if (modal === "history") {
      const seen = new Set<string>();
      const opts: PickerOption[] = [];
      const map = new Map<string, string>();
      for (let i = promptHistory.length - 1; i >= 0; i--) {
        const raw = promptHistory[i];
        if (seen.has(raw)) continue;
        seen.add(raw);
        const id = `hist:${opts.length}`;
        map.set(id, raw);
        const lineCount = raw.split("\n").length;
        const singleLine = raw.replace(/\n/g, mono ? " / " : " \u21b5 ");
        if (!q || raw.toLowerCase().includes(q) || singleLine.toLowerCase().includes(q)) {
          opts.push({
            id,
            label: singleLine,
            detail: lineCount > 1 ? `${lineCount} lines` : undefined,
          });
        }
      }
      historyOptionMapRef.current = map;
      return opts;
    }
    if (modal === "mcp") {
      return filter(
        mcpServers.map((m) => {
          const ok = m.status === "enabled";
          const detail =
            mcpTogglingName === m.name
              ? "updating..."
              : ok
                ? mono
                  ? "Connected [ok]"
                  : "Connected \u2713"
                : mono
                  ? "Disabled [x]"
                  : "Disabled \u00d7";
          return {
            id: m.name,
            label: m.name,
            detail,
            detailColor: ok
              ? (theme.text.feedback.success.base as string)
              : (dialogTheme.text.muted as string),
          };
        }),
      );
    }
    return [];
  }, [modal, modalQuery, allCommands, models, modelId, effort, thoughtLevels, customThemes, themeName, themeMode, conversations, promptHistory, mcpServers, mcpTogglingName, theme, dialogTheme, mono]);

  const prevModalQueryRef = useRef(modalQuery);
  useEffect(() => {
    if (prevModalQueryRef.current !== modalQuery) {
      prevModalQueryRef.current = modalQuery;
      setModalIndex(0);
      setModalWindowStart(undefined);
    }
  }, [modalQuery]);

  // Live /theme preview while arrowing or hovering inside the theme picker
  useEffect(() => {
    if (modal !== "theme") return;
    const activeOpt = modalOptions[modalIndex];
    if (activeOpt && activeOpt.id !== themeName) {
      setThemeName(activeOpt.id);
    }
  }, [modal, modalIndex, modalOptions, themeName]);

  const findMatches = useMemo(
    () => (findActive && findQuery.trim() ? searchTranscript(messages, findQuery) : []),
    [findActive, findQuery, messages],
  );

  const openModal = (kind: ModalKind, initialIdx?: number) => {
    if (kind === "theme") {
      themeBeforeModalRef.current = themeName;
      const available = listAvailableThemes(customThemes);
      const currentIdx = available.indexOf(themeName);
      setModalIndex(initialIdx !== undefined ? initialIdx : currentIdx >= 0 ? currentIdx : 0);
    } else {
      setModalIndex(initialIdx !== undefined ? initialIdx : 0);
    }
    if (kind === "keys") {
      setKeysModalScroll(0);
    }
    setModal(kind);
    setModalQuery("");
    prevModalQueryRef.current = "";
    setModalWindowStart(undefined);
    setModalCloseHovered(false);
    setModalExpandHovered(false);
    setModalFooterHovered(false);
    if (kind === "sessions") {
      void fetchAgyConversations().then((list) => setConversations(list));
    } else if (kind === "mcp" && (!disableControlPlane || mcpListProvider)) {
      void refreshMcpServers();
    }
  };

  const closeModal = () => {
    if (modal === "theme" && themeBeforeModalRef.current !== null) {
      setThemeName(themeBeforeModalRef.current);
      themeBeforeModalRef.current = null;
    }
    setModalCloseHovered(false);
    setModalExpandHovered(false);
    setModalFooterHovered(false);
    setModal("none");
    setPreviewModalState(null);
  };

  const jumpFindMatch = (delta: -1 | 1) => {
    if (findMatches.length === 0) return;
    const nextIdx = (findMatchIndex + delta + findMatches.length) % findMatches.length;
    setFindMatchIndex(nextIdx);
    scrollToMessageId(findMatches[nextIdx].messageId);
  };

  const closeFindBar = () => {
    setFindActive(false);
    setFindInputFocused(false);
    setFindQuery("");
    setFindMatchIndex(0);
    setFindTargetHovered(null);
  };

  const expandPreviewPasteBlock = () => {
    if (!previewModalState?.pasteBlock) return;
    const targetBlock = previewModalState.pasteBlock;
    const expandedEdit = expandSinglePasteBlock(input, targetBlock);
    pasteBlocksRef.current = pasteBlocksRef.current.filter((b) => b.token !== targetBlock.token);
    applyComposerEdit(expandedEdit.value, expandedEdit.cursor);
    closeModal();
    showNotice(`Expanded ${targetBlock.token}`);
  };

  handleF1ToggleRef.current = () => {
    if (modal === "keys") {
      closeModal();
    } else if (modal === "none") {
      openModal("keys");
    }
  };

  const switchAgyMode = (next: AgyMode, notice?: string) => {
    setAgyMode(next);
    agyModeRef.current = next;
    persist({ mode: next });
    if (next !== "plan") {
      setPlanReady(false);
      setPlanBarTargetHovered(null);
    }
    void acpRef.current?.setMode(next);
    showNotice(notice ?? `Mode switched: ${formatAgyModeLabel(next)}`);
  };

  const executeBuildFromPlan = async (customInstructions?: string) => {
    setAgyMode("auto");
    agyModeRef.current = "auto";
    persist({ mode: "auto" });
    setPlanReady(false);
    setPlanBarTargetHovered(null);
    if (acpRef.current && acpReadyRef.current) {
      try {
        await acpRef.current.setMode("auto");
      } catch {
        // Ignore mode sync error and proceed with fallback/current session
      }
    }
    void submitPromptText(customInstructions?.trim() || "Proceed to implement the plan above.");
  };

  const cycleMode = () => {
    const next = togglePlanBuildMode(agyModeRef.current);
    switchAgyMode(
      next,
      next === "plan" ? "Mode switched: Plan (read-only)" : "Mode switched: Build",
    );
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
      showThinkingRef.current = next;
      persist({ showThinking: next });
      showNotice(`Thinking sequence: ${next ? "visible" : "hidden"}`);
      if (next && streamingReasoningRef.current) {
        reasoningChipShownRef.current = true;
        setStreamingReasoning(streamingReasoningRef.current);
      }
      setStaticEpoch((ep) => ep + 1);
      return next;
    });
  };

  const launchExternalEditor = (seedText = input) => {
    const res = externalEditorRunner
      ? externalEditorRunner(seedText)
      : openInExternalEditor(seedText, {
          stdout: stdout as Partial<NodeJS.WriteStream>,
          stdin: stdin as NodeJS.ReadStream & { setRawMode?: (mode: boolean) => void },
          useAltScreen: !miniMode,
          mouseEnabled,
        });
    if (res.ok) {
      applyComposerEdit(res.text, [...res.text].length);
      pasteBlocksRef.current = [];
      showNotice(`Loaded ${res.text.length} chars from ${res.editor}`, "Editor");
    } else {
      showNotice(res.error ?? `Failed to open ${res.editor}`, "Editor");
    }
  };

  const submitPromptTextRef = useRef<(rawText: string) => Promise<void>>(async () => {});

  const executeSlashCommand = async (raw: string): Promise<boolean> => {
    const [cmd, ...rest] = raw.trim().split(/\s+/);
    const arg = rest.join(" ").trim();
    const cmdLower = cmd.toLowerCase();

    if (cmd === "/quit" || cmd === "/exit") {
      cleanupRuntimeRef.current();
      exit();
      return true;
    }
    if (cmd === "/plan") {
      setAgyMode("plan");
      agyModeRef.current = "plan";
      persist({ mode: "plan" });
      setPlanReady(false);
      setPlanBarTargetHovered(null);
      if (arg) {
        if (acpRef.current && acpReadyRef.current) {
          try {
            await acpRef.current.setMode("plan");
          } catch {
            // Proceed with prompt even if mode sync fails
          }
        }
        void submitPromptText(arg);
      } else {
        void acpRef.current?.setMode("plan");
        showNotice("Mode switched: Plan (read-only)");
      }
      return true;
    }
    if (cmd === "/build") {
      if (arg) {
        void executeBuildFromPlan(arg);
      } else if (planReady) {
        void executeBuildFromPlan();
      } else {
        switchAgyMode("auto", "Mode switched: Build");
      }
      return true;
    }
    if (cmd === "/mode") {
      const parsed = arg ? parseAgyModeInput(arg) : null;
      if (parsed) {
        switchAgyMode(parsed, `Mode: ${formatAgyModeLabel(parsed)}`);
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
      const lower = arg.toLowerCase();
      let next: "auto" | DiffViewMode;
      if (lower === "auto" || lower === "split" || lower === "unified") {
        next = lower;
      } else {
        const order: Array<"auto" | DiffViewMode> = ["auto", "split", "unified"];
        next = order[(order.indexOf(diffPref) + 1) % order.length];
      }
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
      await startNewSession();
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
      const codeIndexMatch = /^code\s+(\d+)$/.exec(lower);
      if (codeIndexMatch) {
        const idx = Number.parseInt(codeIndexMatch[1], 10);
        const block = extractCodeBlockByIndex(messages, idx);
        if (!block) {
          const total = extractAllCodeBlocks(messages).length;
          showNotice(`Code block #${idx} not found (${total} available)`, "Copy");
          return true;
        }
        const res = clipboardWriter(block.code);
        if (res.ok) {
          const tag = block.lang ? ` (${block.lang})` : "";
          showNotice(`Copied code block #${block.index} (${block.lineCount} lines${tag})`, "Copy");
        } else {
          showNotice(res.error ?? "Clipboard copy failed", "Copy");
        }
        return true;
      }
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
    if (cmd === "/find") {
      if (messages.length === 0 && !showSidebar) {
        showNotice("No messages to search yet", "Find");
        return true;
      }
      if (arg) {
        setFindActive(true);
        setFindQuery(arg);
        setFindInputFocused(false);
        setFindMatchIndex(0);
        const matches = searchTranscript(messages, arg);
        if (matches.length > 0) {
          scrollToMessageId(matches[0].messageId);
          showNotice(`Found ${matches.length} matching message(s)`);
        } else {
          showNotice(`No matches for "${arg}"`, "Find");
        }
      } else {
        setFindActive(true);
        setFindInputFocused(true);
      }
      return true;
    }
    if (cmd === "/export") {
      const targetName = arg || formatDefaultExportFilename();
      const absTarget = path.resolve(process.cwd(), targetName);
      const relTarget = path.relative(process.cwd(), absTarget) || path.basename(absTarget);
      try {
        const md = formatSessionMarkdown({
          title: sessionTitle,
          cwd: process.cwd(),
          model: activeModelDisplay,
          mode: agyMode,
          effort: displayedEffort || undefined,
          messages,
        });
        fs.writeFileSync(absTarget, md, "utf8");
        showNotice(`Exported ${messages.length} items -> ${relTarget}`, "Export");
      } catch (err) {
        showNotice(err instanceof Error ? err.message : "Export failed", "Export");
      }
      return true;
    }
    if (cmd === "/edit") {
      launchExternalEditor(arg || input);
      return true;
    }
    if (cmd === "/paste") {
      const blocks = pasteBlocksRef.current;
      if (blocks.length === 0) {
        showNotice("No collapsed paste chips in composer", "Paste");
        return true;
      }
      const targetBlock =
        findPasteBlockAtCursor(input, cursorPos, blocks) ?? blocks[blocks.length - 1];
      if (arg.toLowerCase() === "expand") {
        const expandedEdit = expandSinglePasteBlock(input, targetBlock);
        pasteBlocksRef.current = blocks.filter((b) => b.token !== targetBlock.token);
        applyComposerEdit(expandedEdit.value, expandedEdit.cursor);
        showNotice(`Expanded ${targetBlock.token}`);
      } else {
        openPastePreviewModal(targetBlock);
      }
      return true;
    }
    if (cmd === "/git") {
      if (disableControlPlane && !gitStatusProvider) {
        showNotice("Git status disabled in test mode");
        return true;
      }
      const fn = gitStatusProvider ?? (() => fetchGitStatus(process.cwd()));
      const status = await fn();
      setGitStatus(status);
      if (status) {
        showNotice(
          `Branch ${status.branch}${status.dirtyCount > 0 ? ` (${status.dirtyCount} dirty)` : " (clean)"}`,
          "Git",
        );
      } else {
        showNotice("Not inside a Git repository", "Git");
      }
      return true;
    }
    if (cmd === "/mcp") {
      if (!arg) {
        openModal("mcp");
        return true;
      }
      const [sub, ...nameParts] = arg.split(/\s+/);
      const subLower = sub.toLowerCase();
      const targetName = nameParts.join(" ").trim();
      if ((subLower === "enable" || subLower === "connect") && targetName) {
        void handleToggleMcpServer(targetName, true);
        return true;
      }
      if ((subLower === "disable" || subLower === "disconnect") && targetName) {
        void handleToggleMcpServer(targetName, false);
        return true;
      }
      const matched = mcpServers.find((m) => m.name.toLowerCase() === arg.toLowerCase());
      if (matched) {
        void handleToggleMcpServer(matched.name);
        return true;
      }
      openModal("mcp");
      return true;
    }
    if (cmd === "/agents") {
      let list = agentsList;
      if (!disableControlPlane || agentsProvider) {
        const fn = agentsProvider ?? fetchAgyAgents;
        list = await fn();
        if (!unmountedRef.current) setAgentsList(list);
      }
      const header = `AGY Agents (${list.length})${agent ? ` | active: ${agent}` : ""}`;
      const body =
        list.length === 0
          ? "  No custom agents found (run `agy agents` to verify)"
          : list
              .slice(0, 20)
              .map((a) => `  - ${a.name}${a.source ? ` [${a.source}]` : ""}${a.description ? `: ${a.description}` : ""}`)
              .join("\n");
      pushMessage({ role: "system", text: `${header}\n${body}` });
      return true;
    }
    if (cmd === "/plugins") {
      let list = pluginsList;
      if (!disableControlPlane || pluginsProvider) {
        const fn = pluginsProvider ?? fetchAgyPlugins;
        list = await fn();
        if (!unmountedRef.current) setPluginsList(list);
      }
      const enabledCount = list.filter((p) => p.enabled).length;
      const header = `AGY Plugins (${enabledCount}/${list.length} enabled)`;
      const body =
        list.length === 0
          ? "  No plugins installed"
          : list
              .slice(0, 25)
              .map(
                (p) =>
                  `  - ${p.name} (${p.enabled ? "enabled" : "disabled"}${p.version ? `, ${p.version}` : ""})${p.components ? ` — ${p.components}` : ""}`,
              )
              .join("\n");
      pushMessage({ role: "system", text: `${header}\n${body}` });
      return true;
    }
    if (cmd === "/server") {
      let status = serverStatus;
      if (!disableControlPlane || serverStatusProvider) {
        const fn = serverStatusProvider ?? fetchAgyServerStatus;
        status = await fn();
        if (!unmountedRef.current) setServerStatus(status);
      }
      const parts = [status ? status.rawStatus || status.status : "unknown"];
      if (status?.pid !== undefined) parts.push(`pid ${status.pid}`);
      if (status?.activeTurns !== undefined) parts.push(`${status.activeTurns} active turns`);
      if (status?.skew) parts.push(`skew: ${status.skew}`);
      if (serverMode) parts.push(`session flag: ${serverMode === "attach" ? "--server" : serverMode === "embedded" ? "--no-server" : serverMode}`);
      pushMessage({ role: "system", text: `AGY Shared Server: ${parts.join(" | ")}` });
      return true;
    }
    if (cmd === "/doctor") {
      const checkFn = preflightCheck ?? (() => checkAgyBinaryAvailable(acpClientOptions?.command ?? "agy"));
      const shouldFetchAgents = !disableControlPlane || Boolean(agentsProvider);
      const shouldFetchPlugins = !disableControlPlane || Boolean(pluginsProvider);
      const shouldFetchServer = !disableControlPlane || Boolean(serverStatusProvider);
      const [agyRes, freshAgents, freshPlugins, freshServer] = await Promise.all([
        checkFn(),
        shouldFetchAgents ? (agentsProvider ?? fetchAgyAgents)() : Promise.resolve(agentsList),
        shouldFetchPlugins ? (pluginsProvider ?? fetchAgyPlugins)() : Promise.resolve(pluginsList),
        shouldFetchServer ? (serverStatusProvider ?? fetchAgyServerStatus)() : Promise.resolve(serverStatus),
      ]);
      if (!unmountedRef.current) {
        if (shouldFetchAgents) setAgentsList(freshAgents);
        if (shouldFetchPlugins) setPluginsList(freshPlugins);
        if (shouldFetchServer) setServerStatus(freshServer);
      }
      const enabledMcp = mcpServers.filter((m) => m.status === "enabled").length;
      const enabledPlugins = freshPlugins.filter((p) => p.enabled).length;
      const report = formatDoctorReport({
        appVersion: APP_VERSION,
        agyAvailable: agyRes.available,
        agyVersion: agyRes.version,
        agyError: agyRes.error,
        transportLabel,
        acpLatencyMs: acpLatencyMsRef.current,
        mcpEnabledCount: enabledMcp,
        mcpTotalCount: mcpServers.length,
        pluginsEnabledCount: shouldFetchPlugins || freshPlugins.length > 0 ? enabledPlugins : undefined,
        pluginsTotalCount: shouldFetchPlugins || freshPlugins.length > 0 ? freshPlugins.length : undefined,
        agentsCount: shouldFetchAgents || freshAgents.length > 0 ? freshAgents.length : undefined,
        activeAgent: agent,
        serverStatus: freshServer,
        terminalCols: size.cols,
        terminalRows: size.rows,
        mouseEnabled,
        mono,
        snippetCount: loadedSnippets.length,
        gitStatus,
      });
      pushMessage({ role: "system", text: report });
      return true;
    }
    if (cmd === "/keys") {
      openModal("keys");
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
        clearAllHoverStates();
        scrollbarDraggingRef.current = false;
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
      closeFindBar();
      setPlanReady(false);
      setPlanBarTargetHovered(null);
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
        text: "Commands: /new /reconnect /plan /build /mcp /agents /plugins /server /model /effort /theme /dark /light /mode /sessions /copy [code [N]] /find /export /edit /paste /expand [all|collapse] /pane /shell /diff /thinking /mouse /sound /animations /git /doctor /keys /mini /mono /clear /exit | Keys: Tab Plan/Build, F1 shortcuts, Ctrl+F find, Ctrl+R history, Ctrl+G editor, Ctrl+Z/Y undo/redo, Ctrl+Up/Down turns, Alt+Up pop queue, Ctrl+O thinking, Ctrl+P palette, Ctrl+C quit",
      });
      return true;
    }
    // Custom Markdown slash command snippets (.agyui/commands/*.md + ~/.config/agyui/commands/*.md)
    const snippet = loadedSnippets.find((s) => s.name === cmdLower);
    if (snippet) {
      const expandedPrompt = expandSnippetTemplate(snippet.template, arg);
      if (expandedPrompt) {
        void submitPromptTextRef.current(expandedPrompt);
      } else {
        showNotice(`Snippet ${snippet.name} expanded to empty prompt`, "Snippet");
      }
      return true;
    }
    return false;
  };

  const startNewSession = async () => {
    sessionEpochRef.current += 1;
    turnCancelledRef.current = true;
    isBusyRef.current = false;
    setIsBusy(false);
    abortRef.current?.abort();
    if (acpPromptInFlightRef.current) {
      acpRef.current?.cancel();
    }
    setMessages([]);
    setModifiedFiles([]);
    setExpandedDiffIds(new Set());
    queuedPromptsRef.current = [];
    setQueuedPrompts([]);
    closeFindBar();
    setPlanReady(false);
    setPlanBarTargetHovered(null);
    setContextUsed(0);
    setContextSize(0);
    clearStreamingTimers();
    reasoningChipShownRef.current = false;
    setStreamingAssistant("");
    setStreamingReasoning("");
    streamingAssistantRef.current = "";
    streamingReasoningRef.current = "";
    setActivePermission(null);
    setSessionTitle("AGY Session");
    setActiveSessionId(null);
    setSessionTabScroll(0);
    if (rightPaneFullscreen) {
      setShellFocused(false);
      setSidebarPref("hide");
    }
    setTranscriptScroll(0);
    setHasUnreadBelow(false);
    prevContentHeightRef.current = 0;
    setStaticEpoch((prev) => prev + 1);
    fallbackConvIdRef.current = undefined;
    activeAcpSessionIdRef.current = undefined;
    if (conversationsProvider) {
      void conversationsProvider().then((list) => {
        if (!unmountedRef.current) setConversations(list);
      });
    } else if (!disableControlPlane) {
      void fetchAgyConversations().then((list) => {
        if (!unmountedRef.current) setConversations(list);
      });
    }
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
  };

  const resumeConversation = (id: string, title?: string) => {
    const label = (title ?? id).slice(0, 32);
    if (rightPaneFullscreen) {
      setShellFocused(false);
      setSidebarPref("hide");
    }
    if (acpRef.current && acpReadyRef.current) {
      void acpRef.current
        .resumeSession(id)
        .then(() => {
          activeAcpSessionIdRef.current = id;
          setActiveSessionId(id);
          setSessionTitle(label);
          triggerTitleShimmer(1800);
          pushMessage({ role: "divider", text: `Resumed session: ${label}` });
          showNotice(`Resumed: ${label}`);
        })
        .catch((e) => showNotice(e instanceof Error ? e.message : "Resume failed", "Session"));
    } else {
      fallbackConvIdRef.current = id;
      activeAcpSessionIdRef.current = id;
      setActiveSessionId(id);
      setSessionTitle(label);
      pushMessage({ role: "divider", text: `Resumed session: ${label}` });
      showNotice(`Session set: ${id.slice(0, 8)} (stream-json)`);
    }
  };

  const submitPromptText = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    if (isBusyRef.current) {
      const nextQueue = [...queuedPromptsRef.current, trimmed];
      queuedPromptsRef.current = nextQueue;
      setQueuedPrompts(nextQueue);
      showNotice(`Queued (${nextQueue.length}) — Alt+Up to edit`, "Queue");
      return;
    }
    isBusyRef.current = true;

    pushMessage({ role: "user", text: trimmed });
    if (messages.length === 0) {
      setSessionTitle(trimmed.slice(0, 32));
      triggerTitleShimmer(1800);
    }

    turnCancelledRef.current = false;
    const turnEpoch = sessionEpochRef.current;
    acpTurnHadOutputRef.current = false;
    clearStreamingTimers();
    reasoningChipShownRef.current = false;
    setPlanReady(false);
    setPlanBarTargetHovered(null);
    turnStartMsRef.current = Date.now();
    turnModeRef.current = agyModeRef.current;
    turnModelRef.current = activeModelDisplay;
    turnHadAssistantRef.current = false;
    setIsBusy(true);
    streamingAssistantRef.current = "";
    streamingReasoningRef.current = "";
    setStreamingAssistant("");
    setStreamingReasoning("");

    const finishTurn = () => {
      if (turnEpoch !== sessionEpochRef.current) return;
      isBusyRef.current = false;
      if (!unmountedRef.current) {
        setIsBusy(false);
        if (!turnCancelledRef.current && turnModeRef.current === "plan" && turnHadAssistantRef.current) {
          setPlanReady(true);
        }
      }
      refreshGitStatus();
      if (!unmountedRef.current && !turnCancelledRef.current && queuedPromptsRef.current.length > 0) {
        const [nextPrompt, ...rest] = queuedPromptsRef.current;
        queuedPromptsRef.current = rest;
        setQueuedPrompts(rest);
        setTimeout(() => {
          if (!unmountedRef.current && !isBusyRef.current && turnEpoch === sessionEpochRef.current) {
            void submitPromptTextRef.current(nextPrompt);
          }
        }, 0);
      }
    };

    // 1. Primary Transport: Persistent ACP stdio
    if (acpRef.current && acpReadyRef.current) {
      acpPromptInFlightRef.current = true;
      try {
        const stopReason = await acpRef.current.prompt(trimmed);
        if (turnEpoch !== sessionEpochRef.current) return;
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
        if (turnEpoch !== sessionEpochRef.current) return;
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
          mode: agyModeRef.current,
          model: modelIdRef.current,
          effort: effortRef.current,
          agent,
          addDirs,
          project,
          serverMode,
          continueRecent: continueRecent && !fallbackConvIdRef.current,
          conversationId: fallbackConvIdRef.current ?? resumeConversationId,
          sandbox,
          dangerouslySkipPermissions,
        },
        (event) => {
          if (unmountedRef.current || turnEpoch !== sessionEpochRef.current) return;
          if (event.type === "session_init") {
            fallbackConvIdRef.current = event.conversationId;
          } else if (event.type === "text_delta") {
            appendStreamingAssistant(event.text);
          } else if (event.type === "reasoning_delta") {
            appendStreamingReasoning(event.text);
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
  submitPromptTextRef.current = submitPromptText;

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

    await submitPromptText(trimmed);
  };

  const handleModalSelect = (opt: PickerOption) => {
    const kind = modal;
    if (kind === "mcp") {
      void handleToggleMcpServer(opt.id);
      return;
    }
    if (kind === "theme") {
      themeBeforeModalRef.current = null;
    }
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
    } else if (kind === "history") {
      const rawPrompt = historyOptionMapRef.current.get(opt.id) ?? opt.label;
      pasteBlocksRef.current = [];
      applyComposerEdit(rawPrompt, [...rawPrompt].length);
      showNotice("Loaded prompt from history");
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

  const getLiveRect = (
    ref: React.MutableRefObject<DOMElement | null>,
    cached: ElementRect | null,
  ): ElementRect | null => {
    const el = ref.current;
    if (el) {
      const r = measureElement(el);
      if (r.width > 0 && r.height > 0) {
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      }
    }
    return cached;
  };

  const handleMouseEvent = (mouse: MouseEvent) => {
    if (miniMode || !mouseEnabled) return;

    const col0 = mouse.x - 1;
    const row0 = mouse.y - 1;
    const insideRect = (r: ElementRect | null) =>
      r !== null &&
      col0 >= r.x &&
      col0 < r.x + r.width &&
      row0 >= r.y &&
      row0 < r.y + r.height;

    // Release / continue scrollbar drag
    if (mouse.action === "up") {
      scrollbarDraggingRef.current = false;
    }
    if (
      scrollbarDraggingRef.current &&
      mouse.action === "move" &&
      mouse.button === "left" &&
      modal === "none" &&
      maxScrollRef.current > 0
    ) {
      const sbRect = getLiveRect(scrollbarRef, layoutMetricsRef.current.scrollbarRect);
      const vpHeight = sbRect?.height ?? (transcriptMetrics.viewportHeight || viewportHeightRef.current);
      const vpTop0 = sbRect?.y ?? (preflightMissing ? layoutMetricsRef.current.preflightHeight : 0);
      const target = hitTestTranscriptScrollbar(row0 - vpTop0, vpHeight, maxScrollRef.current);
      setTranscriptScroll(target);
      if (target === 0) setHasUnreadBelow(false);
      return;
    }

    const isHomeNow =
      messages.length === 0 && !isBusy && !streamingAssistant && !streamingReasoning && !showSidebar;
    const padXNow = size.cols < 44 ? 1 : 2;
    const composerWidthNow = Math.max(4, Math.min(mainWidth, mainWidth - padXNow * 2));
    const homePromptWidth = Math.max(
      8,
      Math.min(LAYOUT.HOME_PROMPT_MAX_WIDTH, size.cols - (size.cols < 44 ? 2 : 6)),
    );
    const footerAreaRows = 1; // home.footer line at bottom
    const bodyHeight = Math.max(1, size.rows - footerAreaRows);

    // 1. Modal active (zIndex 3000) — hover, wheel, click option, click close/outside/expand
    if (modal !== "none") {
      setHoverTarget(null);
      setFooterHoverTarget(null);
      setPromptInputHovered(false);
      setHoveredPermIdx(null);
      setHoveredAcIdx(null);
      setHoveredDiffId(null);
      setHoveredCodeIndex(null);
      setToastHovered(false);
      setPreflightDismissHovered(false);
      setQueueChipHovered(false);
      setPlanBarTargetHovered(null);
      setJumpBottomHovered(false);
      setScrollbarHovered(false);
      setThinkingIdHovered(null);
      setFindTargetHovered(null);
      setBottomTargetHovered(null);
      setSessionTabHovered(null);

      const modalRect = getLiveRect(modalDialogRef, layoutMetricsRef.current.modalRect);

      if (modal === "keys" || modal === "preview") {
        const previewLinesCount = previewModalState?.lines.length ?? 0;
        const previewMaxVisible = computePreviewMaxVisible(
          size.rows,
          Boolean(previewModalState?.subtitle),
          mono,
        );
        const previewMaxStart = Math.max(0, previewLinesCount - previewMaxVisible);
        const previewStart = Math.max(
          0,
          Math.min(previewMaxStart, previewModalState?.scrollOffset ?? 0),
        );
        const previewVisibleLen = Math.max(0, Math.min(previewMaxVisible, previewLinesCount - previewStart));
        const keysMaxScroll = computeShortcutsMaxScroll(size.rows, mono);

        if (mouse.action === "wheelUp" || mouse.action === "wheelDown") {
          const delta = mouse.action === "wheelUp" ? -scrollStep : scrollStep;
          if (modal === "keys") {
            setKeysModalScroll((prev) => Math.max(0, Math.min(keysMaxScroll, prev + delta)));
          } else {
            setPreviewModalState((prev) =>
              prev
                ? { ...prev, scrollOffset: Math.max(0, Math.min(previewMaxStart, prev.scrollOffset + delta)) }
                : null,
            );
          }
          return;
        }

        const sep = mono ? "-" : "\u00b7";
        const previewFooterHint = previewModalState?.pasteBlock
          ? `e expand inline ${sep} Up/Down/PgUp/PgDn scroll ${sep} esc close`
          : undefined;
        const expandSpan =
          modal === "preview" && previewModalState?.pasteBlock
            ? computePreviewExpandSpan({
                linesCount: previewLinesCount,
                start: previewStart,
                visibleLen: previewVisibleLen,
                footerHint: previewFooterHint,
                terminalWidth: size.cols,
                mono,
              })
            : null;
        const closeLabel = modal === "keys" ? "esc / F1" : "esc";
        const hit = modalRect
          ? hitTestModalRect(mouse.x, mouse.y, modalRect, {
              kind: modal,
              closeLabel,
              mono,
              footerActionSpan: expandSpan,
            })
          : hitTestModalPicker(mouse.x, mouse.y, {
              terminalWidth: size.cols,
              terminalHeight: size.rows,
              size: "large",
              hasSubtitle: modal === "preview" && Boolean(previewModalState?.subtitle),
              visibleCount: previewMaxVisible,
              closeLabel,
              mono,
            });

        if (mouse.action === "move") {
          setModalCloseHovered(hit.kind === "close");
          setModalExpandHovered(hit.kind === "action");
          return;
        }
        if (mouse.action === "down" && mouse.button === "left") {
          if (hit.kind === "action") {
            expandPreviewPasteBlock();
          } else if (hit.kind === "close" || hit.kind === "outside") {
            closeModal();
          }
        }
        return;
      }

      setModalExpandHovered(false);
      const modalSize = modal === "sessions" || modal === "history" ? "large" : "medium";
      const hasSubtitle = modal === "theme";
      const { start, maxVisible } = computePickerWindow(
        modalIndex,
        modalOptions.length,
        size.rows,
        modalWindowStart,
        { hasSubtitle, mono },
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

      const mcpFooterRight = (() => {
        if (modal !== "mcp") return "";
        const selOpt = modalOptions[modalIndex];
        if (!selOpt) return "esc close";
        const srv = mcpServers.find((m) => m.name === selOpt.id);
        return srv?.status === "enabled" ? "disconnect space" : "connect space";
      })();
      const mcpFooterActionSpan =
        modal === "mcp" && modalRect && modalOptions[modalIndex]
          ? (() => {
              const border = mono ? 1 : 0;
              const innerW = Math.max(10, modalRect.width - border * 2 - 4);
              const len = [...mcpFooterRight].length;
              return { start: Math.max(0, innerW - len), end: innerW };
            })()
          : null;

      const hit = modalRect
        ? hitTestModalRect(mouse.x, mouse.y, modalRect, {
            kind: "picker",
            closeLabel: "esc",
            hasSubtitle,
            visibleCount,
            mono,
            footerActionSpan: mcpFooterActionSpan,
          })
        : hitTestModalPicker(mouse.x, mouse.y, {
            terminalWidth: size.cols,
            terminalHeight: size.rows,
            size: modalSize,
            hasSubtitle,
            visibleCount,
            closeLabel: "esc",
            mono,
          });

      if (mouse.action === "move") {
        setModalCloseHovered(hit.kind === "close");
        setModalFooterHovered(hit.kind === "action");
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
        } else if (hit.kind === "action" && modal === "mcp") {
          const chosen = modalOptions[modalIndex];
          if (chosen) void handleToggleMcpServer(chosen.id);
        } else if (hit.kind === "close" || hit.kind === "outside") {
          closeModal();
        }
      }
      return;
    }

    // 2. Floating ToastNotification (zIndex 2600) — hover-to-pause & click-to-dismiss (no click-through)
    if (toast) {
      const toastRect = getLiveRect(toastRef, layoutMetricsRef.current.toastRect);
      if (insideRect(toastRect)) {
        if (mouse.action === "move") {
          setToastHovered(true);
          setHoverTarget(null);
          setFooterHoverTarget(null);
          setPromptInputHovered(false);
          setHoveredPermIdx(null);
          setHoveredAcIdx(null);
          setHoveredDiffId(null);
          setHoveredCodeIndex(null);
          setThinkingIdHovered(null);
          setPreflightDismissHovered(false);
          setQueueChipHovered(false);
          setPlanBarTargetHovered(null);
          setJumpBottomHovered(false);
          setScrollbarHovered(false);
          setFindTargetHovered(null);
          setBottomTargetHovered(null);
          setSessionTabHovered(null);
          return;
        }
        if (mouse.action === "down" && mouse.button === "left") {
          dismissActiveToast();
          return;
        }
        return;
      }
    }
    setToastHovered(false);

    // 2b. Top SessionTabBar (hover, left-click switch/new/scroll, right-click /sessions, wheel scroll)
    const stRect = getLiveRect(sessionTabBarRef, layoutMetricsRef.current.sessionTabBarRect) ?? {
      x: 0,
      y: 0,
      width: size.cols,
      height: 1,
    };
    if (insideRect(stRect)) {
      if (mouse.action === "wheelUp" || mouse.action === "wheelDown") {
        setSessionTabScroll((prev) =>
          mouse.action === "wheelUp"
            ? Math.max(0, prev - 1)
            : Math.min(Math.max(0, sessionTabs.length - 1), prev + 1),
        );
        return;
      }
      const tabHit = hitTestSessionTabBar(col0 - stRect.x, sessionTabBarLayout);
      if (mouse.action === "move") {
        setHoverTarget(null);
        setFooterHoverTarget(null);
        setPromptInputHovered(false);
        setHoveredPermIdx(null);
        setHoveredAcIdx(null);
        setHoveredDiffId(null);
        setHoveredCodeIndex(null);
        setThinkingIdHovered(null);
        setPreflightDismissHovered(false);
        setQueueChipHovered(false);
        setPlanBarTargetHovered(null);
        setJumpBottomHovered(false);
        setScrollbarHovered(false);
        setFindTargetHovered(null);
        setBottomTargetHovered(null);
        setSessionTabHovered(tabHit);
        return;
      }
      if (mouse.action === "down" && mouse.button === "right") {
        openModal("sessions");
        return;
      }
      if (mouse.action === "down" && mouse.button === "left") {
        if (tabHit?.kind === "new_session") {
          void startNewSession();
        } else if (tabHit?.kind === "session") {
          if (tabHit.id === "__current__") {
            setShellFocused(false);
            if (rightPaneFullscreen) setSidebarPref("hide");
            if (activeSessionId !== null) void startNewSession();
          } else {
            resumeConversation(tabHit.id, tabHit.title);
          }
        } else if (tabHit?.kind === "scroll_left") {
          setSessionTabScroll((prev) => Math.max(0, prev - 1));
        } else if (tabHit?.kind === "scroll_right") {
          setSessionTabScroll((prev) => Math.min(Math.max(0, sessionTabs.length - 1), prev + 1));
        }
        return;
      }
      return;
    }
    setSessionTabHovered(null);

    const sessionBarRows = 1;

    // 3. Preflight missing banner hover & click to dismiss
    const pfRect = preflightMissing
      ? getLiveRect(preflightBannerRef, layoutMetricsRef.current.preflightRect)
      : null;
    if (preflightMissing && (pfRect || layoutMetricsRef.current.preflightHeight > 0)) {
      const activePfRect: ElementRect = pfRect ?? {
        x: 0,
        y: sessionBarRows,
        width: size.cols,
        height: layoutMetricsRef.current.preflightHeight,
      };
      if (insideRect(activePfRect)) {
        const dismissEnd = activePfRect.x + activePfRect.width - padXNow;
        const dismissStart = dismissEnd - 9; // "[dismiss]"
        const overDismiss = col0 >= dismissStart && col0 < dismissEnd;
        if (mouse.action === "move") {
          setHoverTarget(null);
          setFooterHoverTarget(null);
          setPromptInputHovered(false);
          setHoveredPermIdx(null);
          setHoveredAcIdx(null);
          setHoveredDiffId(null);
          setHoveredCodeIndex(null);
          setThinkingIdHovered(null);
          setQueueChipHovered(false);
          setPlanBarTargetHovered(null);
          setJumpBottomHovered(false);
          setScrollbarHovered(false);
          setFindTargetHovered(null);
          setBottomTargetHovered(null);
          setPreflightDismissHovered(overDismiss);
          return;
        }
        if (mouse.action === "down" && mouse.button === "left" && overDismiss) {
          setPreflightMissing(null);
          setPreflightDismissHovered(false);
          return;
        }
        return;
      }
    }
    setPreflightDismissHovered(false);

    // 4. Bottom status bar (`home.footer`) hover & click
    const bottomRect = getLiveRect(bottomBarRef, layoutMetricsRef.current.bottomBarRect);
    const onBottomRow = bottomRect ? row0 === bottomRect.y : row0 === size.rows - 1;
    if (onBottomRow) {
      const bottomLayout = computeBottomBarLayout({
        cols: size.cols,
        padX: padXNow,
        gitBranch: gitStatus?.branch ?? null,
        gitDirtyCount: gitStatus?.dirtyCount ?? 0,
        cwd: process.cwd(),
        themeName,
        transportLabel,
        diffMode,
        updateHint,
        mono,
      });
      const bHit = hitTestBottomBar(col0, bottomLayout);
      if (mouse.action === "move") {
        setBottomTargetHovered(bHit);
        setHoverTarget(null);
        setFooterHoverTarget(null);
        setPromptInputHovered(false);
        setHoveredPermIdx(null);
        setHoveredAcIdx(null);
        setHoveredDiffId(null);
        setHoveredCodeIndex(null);
        setThinkingIdHovered(null);
        setQueueChipHovered(false);
        setPlanBarTargetHovered(null);
        setJumpBottomHovered(false);
        setScrollbarHovered(false);
        setFindTargetHovered(null);
        return;
      }
      if (mouse.action === "down" && mouse.button === "left" && bHit) {
        if (bHit === "git") {
          if (gitStatus) {
            showNotice(
              `Branch ${gitStatus.branch}${gitStatus.dirtyCount > 0 ? ` (${gitStatus.dirtyCount} dirty)` : " (clean)"}`,
              "Git",
            );
          }
          refreshGitStatus();
        } else if (bHit === "cwd") {
          const res = clipboardWriter(process.cwd());
          showNotice(
            res.ok ? `Copied path: ${process.cwd()}` : (res.error ?? "Clipboard copy failed"),
            "Path",
          );
        } else if (bHit === "theme") {
          openModal("theme");
        } else if (bHit === "transport") {
          showNotice(`Transport: ${transportLabel}`, "Transport");
        } else if (bHit === "diff") {
          const order: Array<"auto" | DiffViewMode> = ["auto", "split", "unified"];
          const next = order[(order.indexOf(diffPref) + 1) % order.length];
          setDiffPref(next);
          persist({ diffView: next });
          showNotice(`Diff view: ${next}`);
        } else if (bHit === "update") {
          showNotice("Update available \u2014 run: npm i -g agyui@latest", "Update");
        }
        return;
      }
      return;
    }
    setBottomTargetHovered(null);

    const pfOffset = preflightMissing
      ? (pfRect?.height ?? layoutMetricsRef.current.preflightHeight)
      : 0;
    const topOffset = sessionBarRows + pfOffset;

    // 5. Right-pane Sidebar hit-testing (Yoga-measured, immune to preflight banner shift)
    if (showSidebar) {
      const sbRect = getLiveRect(sidebarRef, layoutMetricsRef.current.sidebarRect) ?? {
        x: rightPaneFullscreen ? 0 : mainWidth,
        y: topOffset,
        width: sidebarWidth,
        height: Math.max(1, size.rows - 1 - topOffset),
      };
      const localX = col0 - sbRect.x;
      const localY = row0 - sbRect.y;
      const sidebarHeight = sbRect.height;
      const insideSidebar =
        localX >= 0 && localX < sbRect.width && localY >= 0 && localY < sidebarHeight;

      if (insideSidebar) {
        setFooterHoverTarget(null);
        setPromptInputHovered(false);
        setHoveredPermIdx(null);
        setHoveredAcIdx(null);
        setHoveredDiffId(null);
        setHoveredCodeIndex(null);
        setThinkingIdHovered(null);
        setQueueChipHovered(false);
        setPlanBarTargetHovered(null);
        setJumpBottomHovered(false);
        setScrollbarHovered(false);
        setFindTargetHovered(null);
        if (mouse.action === "wheelUp" || mouse.action === "wheelDown") {
          if (rightPaneMode === "shell") {
            setShellScroll((prev) =>
              mouse.action === "wheelUp" ? prev + scrollStep : Math.max(0, prev - scrollStep),
            );
          } else if (rightPaneMode === "agentview" && conversations.length > 0) {
            const delta = mouse.action === "wheelUp" ? -1 : 1;
            setSelectedConvIdx((prev) => (prev + delta + conversations.length) % conversations.length);
          }
          return;
        }

        const target = hitTestSidebar(localX, localY, {
          width: sbRect.width,
          height: sidebarHeight,
          paneMode: rightPaneMode,
          agyMode: modeDisplayLabel,
          effortLabel: displayedEffort,
          diffMode,
          hasContext: contextSize > 0,
          usageGroups,
          usageHistory,
          mcpServers,
          modifiedFiles,
          conversations,
          selectedConversationIdx: selectedConvIdx,
          isFullscreen: rightPaneFullscreen,
        });

        if (mouse.action === "move") {
          setHoverTarget(target);
          return;
        }

        // Right-click or Shift+left-click on Sidebar modified file -> preview git diff
        if (
          mouse.action === "down" &&
          target?.kind === "modified_item" &&
          (mouse.button === "right" || (mouse.button === "left" && mouse.shift))
        ) {
          setHoverTarget(target);
          const targetPath = target.path;
          const diffFn = gitDiffProvider ?? ((p: string) => fetchGitFileDiff(process.cwd(), p));
          void diffFn(targetPath).then((res) => {
            if (unmountedRef.current) return;
            setPreviewModalState({
              title: `Diff: ${res.title}`,
              subtitle: res.isDiff ? "git diff preview" : "file status",
              lines: res.diffText.split("\n"),
              isDiff: res.isDiff,
              scrollOffset: 0,
            });
            setModal("preview");
          });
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
          } else if (target.kind === "close") {
            setShellFocused(false);
            setSidebarPref("hide");
            persist({ sidebar: "hide" });
            setHoverTarget(null);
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
            openModal("mcp");
          } else if (target.kind === "mcp_item") {
            openModal("mcp", target.index);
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
      if (rightPaneFullscreen) {
        if (mouse.action === "move") {
          setHoverTarget(null);
        }
        return;
      }
    }

    // 3. Outside sidebar (main pane / Home)
    setHoverTarget(null);

    const promptH = layoutMetricsRef.current.promptHeight;
    const acH = autocomplete ? layoutMetricsRef.current.acHeight : 0;
    const permH = activePermission ? layoutMetricsRef.current.permHeight : 0;
    const queueH = queuedPrompts.length > 0 ? layoutMetricsRef.current.queueHeight : 0;
    const findH = findActive ? layoutMetricsRef.current.findHeight : 0;

    // 3a. PromptBox input box & footer hit-test (works on both Home and Session screens)
    const fallbackPromptWidth = isHomeNow ? homePromptWidth : Math.max(8, composerWidthNow);
    const fallbackPromptLeftX = isHomeNow ? Math.floor((size.cols - fallbackPromptWidth) / 2) : padXNow;
    let fallbackPromptBottomRow = bodyHeight - 1; // 1-based bottom row of PromptBox
    if (!isHomeNow) {
      fallbackPromptBottomRow = bodyHeight - 1; // marginBottom={1} leaves 1 row above home.footer
    } else {
      const logoH = size.cols < 14 || mono ? 1 : 5;
      const centerContentH = logoH + 1 + (acH > 0 ? acH + 1 : 0) + 1 + promptH;
      const contentStartY = Math.max(0, Math.round((bodyHeight - topOffset - centerContentH) / 2));
      fallbackPromptBottomRow = topOffset + contentStartY + centerContentH;
    }

    const measuredPromptRect = getLiveRect(promptBoxRef, layoutMetricsRef.current.promptRect);

    const activePromptWidth = measuredPromptRect ? measuredPromptRect.width : fallbackPromptWidth;
    const promptLeftX = measuredPromptRect ? measuredPromptRect.x : fallbackPromptLeftX;
    const padInputX = getPromptHorizontalPadding(size.cols);
    const promptInnerW = Math.max(8, activePromptWidth - 1 - padInputX * 2);
    const promptCursorGlyph = !shellFocused ? (mono ? "_" : "\u258f") : "";
    const visibleRowCount = computePromptLines({
      value: input,
      cursorPos,
      innerWidth: promptInnerW,
      maxVisibleLines: 6,
      cursorGlyph: promptCursorGlyph,
      mono,
    }).rows.length;
    const promptTopY = measuredPromptRect
      ? measuredPromptRect.y
      : fallbackPromptBottomRow - (visibleRowCount + 3);
    const inputTextStartY = promptTopY + 1;
    const inputTextEndY = promptTopY + visibleRowCount;
    const capRowY = inputTextEndY + 1;
    const footerRowY = capRowY + 1;
    const footerRow1Based = footerRowY + 1;
    const promptBottomRow = footerRow1Based;

    // Text box input area hover, click (focus + cursor placement + paste chip), and vertical wheel
    const insidePromptInput =
      col0 >= promptLeftX &&
      col0 < promptLeftX + activePromptWidth &&
      row0 >= promptTopY &&
      row0 <= capRowY;
    if (insidePromptInput) {
      if (mouse.action === "move") {
        setPromptInputHovered(true);
        setFooterHoverTarget(null);
        setHoveredPermIdx(null);
        setHoveredAcIdx(null);
        setHoveredDiffId(null);
        setHoveredCodeIndex(null);
        setThinkingIdHovered(null);
        setQueueChipHovered(false);
        setPlanBarTargetHovered(null);
        setFindTargetHovered(null);
        setJumpBottomHovered(false);
        setScrollbarHovered(false);
        return;
      }
      if (mouse.action === "down" && mouse.button === "left") {
        if (shellFocused) setShellFocused(false);
        if (findActive) closeFindBar();
        const rawRowIdx = row0 - inputTextStartY;
        const colIdx = col0 - promptLeftX - 1 - padInputX;
        if (
          pasteBlocksRef.current.length > 0 &&
          rawRowIdx >= 0 &&
          rawRowIdx < visibleRowCount &&
          colIdx >= 0
        ) {
          const hitBlock = findPasteBlockAtVisualPos({
            value: input,
            cursorPos,
            innerWidth: promptInnerW,
            maxVisibleLines: 6,
            cursorGlyph: promptCursorGlyph,
            mono,
            rowIndex: rawRowIdx,
            colIndex: colIdx,
            blocks: pasteBlocksRef.current,
          });
          if (hitBlock) {
            openPastePreviewModal(hitBlock);
            return;
          }
        }
        const nextCursor = resolveCursorPosAtVisualPos({
          value: input,
          cursorPos,
          innerWidth: promptInnerW,
          maxVisibleLines: 6,
          cursorGlyph: promptCursorGlyph,
          mono,
          rowIndex: rawRowIdx,
          colIndex: colIdx,
        });
        setCursorPos(nextCursor);
        return;
      }
      if (
        (mouse.action === "wheelUp" || mouse.action === "wheelDown") &&
        input.includes("\n")
      ) {
        const nextCursor = moveCursorVertical(
          input,
          cursorPos,
          mouse.action === "wheelUp" ? -1 : 1,
        );
        if (nextCursor !== null) {
          setCursorPos(nextCursor);
          return;
        }
      }
    } else {
      setPromptInputHovered(false);
    }

    // Hover & click Queued (N) chip directly above PromptBox to pop latest queued prompt back
    if (!isHomeNow && queuedPrompts.length > 0 && queueH > 0) {
      const qRect = getLiveRect(queueChipRef, layoutMetricsRef.current.queueRect);
      const insideQueue = qRect
        ? insideRect(qRect)
        : mouse.y >= promptBottomRow - promptH - acH - findH - queueH + 1 &&
          mouse.y <= promptBottomRow - promptH - acH - findH &&
          mouse.x >= padXNow + 1 &&
          mouse.x <= mainWidth - padXNow;
      if (insideQueue) {
        if (mouse.action === "move") {
          setQueueChipHovered(true);
          setFooterHoverTarget(null);
          setPromptInputHovered(false);
          setFindTargetHovered(null);
          return;
        }
        if (mouse.action === "down" && mouse.button === "left") {
          popLatestQueuedPrompt();
          setQueueChipHovered(false);
          return;
        }
      } else {
        setQueueChipHovered(false);
      }
    } else {
      setQueueChipHovered(false);
    }

    // Hover & click "Build this plan" handoff bar above PromptBox
    if (!isHomeNow && planReady && agyMode === "plan" && !isBusy) {
      const pbRect = getLiveRect(planBarRef, layoutMetricsRef.current.planBarRect);
      if (insideRect(pbRect) && pbRect) {
        const pbLayout = computePlanBarLayout({ width: pbRect.width, mono });
        const pbHit = hitTestPlanBar(col0 - pbRect.x, pbLayout);
        if (mouse.action === "move") {
          setPlanBarTargetHovered(pbHit);
          setFooterHoverTarget(null);
          setPromptInputHovered(false);
          setQueueChipHovered(false);
          setFindTargetHovered(null);
          return;
        }
        if (mouse.action === "down" && mouse.button === "left" && pbHit) {
          if (pbHit === "build") {
            void executeBuildFromPlan();
          } else {
            setPlanReady(false);
            setPlanBarTargetHovered(null);
          }
          return;
        }
        return;
      }
    }
    setPlanBarTargetHovered(null);

    // Hover & click inline Find Bar (`Ctrl+F` / `/find`)
    if (!isHomeNow && findActive) {
      const fRect = getLiveRect(findBarRef, layoutMetricsRef.current.findRect);
      if (insideRect(fRect) && fRect) {
        const fLayout = computeFindBarLayout({ width: fRect.width, mono });
        const fHit = hitTestFindBar(col0 - fRect.x, fLayout);
        if (mouse.action === "move") {
          setFindTargetHovered(fHit);
          setFooterHoverTarget(null);
          setPromptInputHovered(false);
          setQueueChipHovered(false);
          return;
        }
        if (mouse.action === "down" && mouse.button === "left" && fHit) {
          if (fHit === "input") {
            if (shellFocused) setShellFocused(false);
            setFindInputFocused(true);
          } else if (fHit === "next") jumpFindMatch(1);
          else if (fHit === "prev") jumpFindMatch(-1);
          else if (fHit === "close") closeFindBar();
          return;
        }
        return;
      }
    }
    setFindTargetHovered(null);

    const footerLayout = computePromptFooterLayout({
      effectiveWidth: activePromptWidth,
      modeLabel: modeDisplayLabel,
      modelLabel: activeModelDisplay,
      effortLabel: displayedEffort,
      statusBadge: badge?.label,
      isBusy,
      animations,
      mono,
    });

    if (mouse.y === footerRow1Based) {
      const hitTarget = hitTestPromptFooter(col0 - promptLeftX, footerLayout);
      if (mouse.action === "move") {
        setFooterHoverTarget(hitTarget);
        setPromptInputHovered(false);
        setHoveredPermIdx(null);
        setHoveredAcIdx(null);
        setHoveredDiffId(null);
        setHoveredCodeIndex(null);
        setThinkingIdHovered(null);
        setQueueChipHovered(false);
        setPlanBarTargetHovered(null);
        setFindTargetHovered(null);
        setJumpBottomHovered(false);
        setScrollbarHovered(false);
        return;
      }
      if (mouse.action === "down" && mouse.button === "left" && hitTarget) {
        if (hitTarget.kind === "mode" || hitTarget.kind === "tab_mode") cycleMode();
        else if (hitTarget.kind === "model") openModal("model");
        else if (hitTarget.kind === "effort") openModal("effort");
        else if (hitTarget.kind === "badge") {
          showNotice(
            dangerouslySkipPermissions
              ? "Unsafe permission flag active (--dangerously-skip-permissions)"
              : "Sandbox mode active (--sandbox)",
            "Safety",
          );
        } else if (hitTarget.kind === "commands") openModal("command");
        return;
      }
    } else {
      setFooterHoverTarget(null);
    }

    // 3b. AutocompletePopover mouse hit-test (above PromptBox)
    if (autocomplete && acH > 0) {
      const liveAcRect = getLiveRect(autocompleteRef, layoutMetricsRef.current.acRect);
      const acHeight = liveAcRect && liveAcRect.height > 0 ? liveAcRect.height : acH;
      const acWidth =
        liveAcRect && liveAcRect.width > 0
          ? liveAcRect.width
          : isHomeNow
            ? Math.max(24, Math.min(LAYOUT.HOME_PROMPT_MAX_WIDTH, size.cols - 4, 64))
            : Math.max(24, Math.min(LAYOUT.POPOVER_WIDTH + 12, composerWidthNow, 64));
      const acLeftX =
        liveAcRect && liveAcRect.width > 0
          ? liveAcRect.x
          : isHomeNow
            ? Math.floor((size.cols - acWidth) / 2)
            : padXNow;
      const acTop1Based =
        liveAcRect && liveAcRect.height > 0
          ? liveAcRect.y + 1
          : isHomeNow
            ? promptBottomRow - promptH - acHeight - 1
            : promptBottomRow - promptH - acHeight + 1;
      const acLocalX = col0 - acLeftX;
      const acLocalY = mouse.y - acTop1Based;
      const acHit = hitTestAutocomplete(acLocalX, acLocalY, {
        width: acWidth,
        itemCount: autocomplete.items.length,
        mono,
      });
      if (mouse.action === "move") {
        setHoveredAcIdx(acHit);
        if (acHit !== null) {
          setAcIndex(acHit);
          setHoveredPermIdx(null);
          setHoveredDiffId(null);
          setHoveredCodeIndex(null);
          setThinkingIdHovered(null);
          setJumpBottomHovered(false);
          setScrollbarHovered(false);
          return;
        }
      } else if (
        (mouse.action === "wheelUp" || mouse.action === "wheelDown") &&
        acLocalX >= 0 &&
        acLocalX < acWidth &&
        acLocalY >= 0 &&
        acLocalY < acHeight
      ) {
        const delta = mouse.action === "wheelUp" ? -1 : 1;
        setAcIndex((prev) => (prev + delta + autocomplete.items.length) % autocomplete.items.length);
        return;
      } else if (mouse.action === "down" && mouse.button === "left" && acHit !== null) {
        const item = autocomplete.items[acHit];
        if (item) {
          if (item.kind === "command") {
            setInputWithCursor("");
            void handleSubmit(item.insertText);
          } else if (item.kind === "arg") {
            const completed = applyAutocompleteItem(input, autocomplete, item);
            setInputWithCursor("");
            void handleSubmit(completed);
          } else {
            const next = applyAutocompleteItem(input, autocomplete, item);
            applyComposerEdit(next, [...next].length);
          }
        }
        return;
      }
    } else {
      setHoveredAcIdx(null);
    }

    // 3c. PermissionDock mouse hit-test (Yoga-measured)
    if (!isHomeNow && activePermission && permH > 0) {
      const pRect = getLiveRect(permDockRef, layoutMetricsRef.current.permRect);
      const permLocalX = pRect ? col0 - pRect.x : mouse.x - 1 - padXNow;
      const permLocalY = pRect
        ? row0 - pRect.y
        : mouse.y - (promptBottomRow - promptH - acH - findH - queueH - permH + 1);
      const permWidth = pRect ? pRect.width : Math.max(24, composerWidthNow);
      const permDockH = pRect ? pRect.height : permH;
      const permHit = hitTestPermissionDock(permLocalX, permLocalY, {
        width: permWidth,
        options: activePermission.options,
        hasSummary: activePermission.summary !== activePermission.title,
        dockHeight: permDockH,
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

    // 3d. Transcript wheel, scrollbar click/drag, jump-to-bottom pill, code-block copy badge, diff expand & thinking chip clicks
    if (mouse.action === "wheelUp") {
      setTranscriptScroll((prev) => Math.min(maxScrollRef.current, prev + scrollStep));
      return;
    }
    if (mouse.action === "wheelDown") {
      setTranscriptScroll((prev) => {
        const next = Math.max(0, Math.min(maxScrollRef.current, prev) - scrollStep);
        if (next === 0) setHasUnreadBelow(false);
        return next;
      });
      return;
    }

    if (!isHomeNow) {
      const vpRect = getLiveRect(transcriptViewportRef, layoutMetricsRef.current.transcriptVpRect);
      const vpTop0 = vpRect ? vpRect.y : topOffset;
      const vpHeight = vpRect
        ? vpRect.height
        : transcriptMetrics.viewportHeight || viewportHeightRef.current;
      const vpTop1Based = vpTop0 + 1;
      const vpBottom1Based = vpTop1Based + vpHeight - 1;

      // Hover & click scrolled banner / `↓ New messages` pill to jump to bottom
      if (transcriptScrollRef.current > 0) {
        const jRect = getLiveRect(jumpBottomRef, layoutMetricsRef.current.jumpBottomRect);
        const insideJump = jRect ? insideRect(jRect) : mouse.y === vpBottom1Based + 1;
        if (insideJump) {
          if (mouse.action === "move") {
            setJumpBottomHovered(true);
            setScrollbarHovered(false);
            setHoveredDiffId(null);
            setHoveredCodeIndex(null);
            setThinkingIdHovered(null);
            return;
          }
          if (mouse.action === "down" && mouse.button === "left") {
            resetTranscriptScrollToBottom();
            setJumpBottomHovered(false);
            return;
          }
        } else {
          setJumpBottomHovered(false);
        }
      } else {
        setJumpBottomHovered(false);
      }

      // Hover, click & drag vertical scrollbar track
      if (maxScrollRef.current > 0) {
        const sbRect = getLiveRect(scrollbarRef, layoutMetricsRef.current.scrollbarRect);
        const insideSb = sbRect
          ? insideRect(sbRect)
          : mouse.x === mainWidth - padXNow && mouse.y >= vpTop1Based && mouse.y <= vpBottom1Based;
        if (insideSb) {
          if (mouse.action === "move") {
            setScrollbarHovered(true);
            setHoveredDiffId(null);
            setHoveredCodeIndex(null);
            setThinkingIdHovered(null);
            return;
          }
          if (mouse.action === "down" && mouse.button === "left") {
            scrollbarDraggingRef.current = true;
            const sbTop0 = sbRect ? sbRect.y : vpTop0;
            const sbH = sbRect ? sbRect.height : vpHeight;
            const target = hitTestTranscriptScrollbar(row0 - sbTop0, sbH, maxScrollRef.current);
            setTranscriptScroll(target);
            if (target === 0) setHasUnreadBelow(false);
            return;
          }
        } else {
          setScrollbarHovered(false);
        }
      } else {
        setScrollbarHovered(false);
      }

      // Hit-test clickable `[#N copy]` code badges, diff expand/collapse footers, and thinking chips/headers
      if (mouse.y >= vpTop1Based && mouse.y <= vpBottom1Based) {
        const contentY = (mouse.y - vpTop1Based) + Math.max(0, maxScrollRef.current - transcriptScrollRef.current);
        let hitCodeIdx: number | null = null;
        for (const chb of codeHeaderBoundsRef.current) {
          if (contentY === chb.top && col0 >= chb.badgeStartCol && col0 < chb.badgeEndCol) {
            hitCodeIdx = chb.codeIndex;
            break;
          }
        }
        if (hitCodeIdx !== null) {
          if (mouse.action === "move") {
            setHoveredCodeIndex(hitCodeIdx);
            setHoveredDiffId(null);
            setThinkingIdHovered(null);
            return;
          }
          if (mouse.action === "down" && mouse.button === "left") {
            const block = extractCodeBlockByIndex(messages, hitCodeIdx);
            if (block) {
              const res = clipboardWriter(block.code);
              if (res.ok) {
                const tag = block.lang ? ` (${block.lang})` : "";
                showNotice(`Copied code block #${block.index} (${block.lineCount} lines${tag})`, "Copy");
              } else {
                showNotice(res.error ?? "Clipboard copy failed", "Copy");
              }
            }
            return;
          }
        } else if (mouse.action === "move") {
          setHoveredCodeIndex(null);
        }

        const bounds = layoutMetricsRef.current.entryBounds;
        let hitDiff: string | null = null;
        let hitThinkingId: string | null = null;
        for (const b of bounds) {
          if (contentY >= b.top && contentY < b.top + b.height) {
            if (b.role === "diff") {
              hitDiff = b.id;
            } else if (b.role === "reasoning") {
              if (!showThinking || contentY === b.top) {
                hitThinkingId = b.id;
              }
            }
            break;
          }
        }
        if (mouse.action === "move") {
          setHoveredDiffId(hitDiff);
          setThinkingIdHovered(hitThinkingId);
        } else if (mouse.action === "down" && mouse.button === "left") {
          if (hitDiff) {
            toggleDiffExpanded(hitDiff);
            return;
          }
          if (hitThinkingId) {
            toggleThinking();
            return;
          }
        }
      } else if (mouse.action === "move") {
        setHoveredDiffId(null);
        setHoveredCodeIndex(null);
        setThinkingIdHovered(null);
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
        if (modal === "keys" || modal === "preview") return;
        const single = raw.replace(/\r?\n/g, " ");
        setModalQuery((prev) => prev + single);
        return;
      }
      if (findActive && findInputFocused) {
        const single = raw.replace(/\r?\n/g, " ");
        setFindQuery((prev) => prev + single);
        setFindMatchIndex(0);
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
      applyComposerEdit(next.value, next.cursor);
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
      cleanupRuntimeRef.current();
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

    // 2. Modal active
    if (modal !== "none") {
      if (modal === "keys") {
        const keysMaxScroll = computeShortcutsMaxScroll(size.rows, mono);
        if (key.escape) {
          closeModal();
          return;
        }
        if (key.upArrow) {
          setKeysModalScroll((prev) => Math.max(0, prev - 1));
          return;
        }
        if (key.downArrow) {
          setKeysModalScroll((prev) => Math.min(keysMaxScroll, prev + 1));
          return;
        }
        if (key.pageUp) {
          setKeysModalScroll((prev) => Math.max(0, prev - 6));
          return;
        }
        if (key.pageDown) {
          setKeysModalScroll((prev) => Math.min(keysMaxScroll, prev + 6));
          return;
        }
        return;
      }
      if (modal === "preview") {
        const maxPreviewScroll = previewModalState
          ? Math.max(
              0,
              previewModalState.lines.length -
                computePreviewMaxVisible(size.rows, Boolean(previewModalState.subtitle), mono),
            )
          : 0;
        if (key.escape) {
          closeModal();
          return;
        }
        if (key.upArrow) {
          setPreviewModalState((prev) =>
            prev ? { ...prev, scrollOffset: Math.max(0, prev.scrollOffset - 1) } : null,
          );
          return;
        }
        if (key.downArrow) {
          setPreviewModalState((prev) =>
            prev ? { ...prev, scrollOffset: Math.min(maxPreviewScroll, prev.scrollOffset + 1) } : null,
          );
          return;
        }
        if (key.pageUp) {
          setPreviewModalState((prev) =>
            prev ? { ...prev, scrollOffset: Math.max(0, prev.scrollOffset - 6) } : null,
          );
          return;
        }
        if (key.pageDown) {
          setPreviewModalState((prev) =>
            prev ? { ...prev, scrollOffset: Math.min(maxPreviewScroll, prev.scrollOffset + 6) } : null,
          );
          return;
        }
        if ((ch === "e" || ch === "E") && previewModalState?.pasteBlock) {
          expandPreviewPasteBlock();
          return;
        }
        return;
      }
      if (key.escape) {
        closeModal();
        return;
      }
      if (key.upArrow) {
        setModalWindowStart(undefined);
        setModalIndex((prev) => (modalOptions.length === 0 ? 0 : (prev - 1 + modalOptions.length) % modalOptions.length));
        return;
      }
      if (key.downArrow) {
        setModalWindowStart(undefined);
        setModalIndex((prev) => (modalOptions.length === 0 ? 0 : (prev + 1) % modalOptions.length));
        return;
      }
      if (key.return) {
        const chosen = modalOptions[modalIndex];
        if (chosen) handleModalSelect(chosen);
        return;
      }
      if (modal === "mcp" && ch === " " && modalQuery.length === 0) {
        const chosen = modalOptions[modalIndex];
        if (chosen) void handleToggleMcpServer(chosen.id);
        return;
      }
      if (key.backspace || key.delete) {
        setModalQuery((prev) => [...prev].slice(0, -1).join(""));
        return;
      }
      if (!key.ctrl && !key.meta && ch) {
        setModalQuery((prev) => prev + ch);
      }
      return;
    }

    // Inline Transcript Search Bar (Ctrl+F / /find)
    if (findActive) {
      if (key.escape) {
        closeFindBar();
        return;
      }
      if (key.ctrl && ch === "f") {
        setFindInputFocused(true);
        return;
      }
      if (findInputFocused) {
        if (key.return) {
          setFindInputFocused(false);
          if (findMatches.length > 0) {
            const safeIdx = Math.max(0, Math.min(findMatches.length - 1, findMatchIndex));
            scrollToMessageId(findMatches[safeIdx].messageId);
          }
          return;
        }
        if (key.downArrow) {
          jumpFindMatch(1);
          return;
        }
        if (key.upArrow) {
          jumpFindMatch(-1);
          return;
        }
        if (key.backspace || key.delete) {
          setFindQuery((prev) => [...prev].slice(0, -1).join(""));
          setFindMatchIndex(0);
          return;
        }
        if (!key.ctrl && !key.meta && ch) {
          setFindQuery((prev) => prev + ch);
          setFindMatchIndex(0);
          return;
        }
        return;
      }
      // Search bar open & unfocused (navigation mode)
      if (ch === "/") {
        setFindInputFocused(true);
        return;
      }
      if ((key.return && key.shift) || ch === "N" || key.upArrow) {
        jumpFindMatch(-1);
        return;
      }
      if (key.return || ch === "n" || key.downArrow) {
        jumpFindMatch(1);
        return;
      }
    }

    // Global shortcuts
    if (key.ctrl && ch === "p") {
      openModal("command");
      return;
    }
    if (key.ctrl && ch === "r") {
      openModal("history");
      return;
    }
    if (key.ctrl && ch === "f") {
      if (messages.length === 0 && !showSidebar) {
        showNotice("No messages to search yet", "Find");
        return;
      }
      setFindActive(true);
      setFindInputFocused(true);
      return;
    }
    if (key.ctrl && ch === "g") {
      launchExternalEditor(input);
      return;
    }
    if (key.ctrl && ch === "z") {
      const undone = undoComposer(undoStackRef.current, { value: input, cursor: cursorPos });
      if (undone) {
        undoStackRef.current = undone.stack;
        setInput(undone.state.value);
        setCursorPos(undone.state.cursor);
      }
      return;
    }
    if (key.ctrl && ch === "y") {
      const redone = redoComposer(undoStackRef.current, { value: input, cursor: cursorPos });
      if (redone) {
        undoStackRef.current = redone.stack;
        setInput(redone.state.value);
        setCursorPos(redone.state.cursor);
      }
      return;
    }
    if (key.ctrl && key.upArrow) {
      const scrollTopNow = Math.max(0, maxScrollRef.current - transcriptScrollRef.current);
      const bounds = layoutMetricsRef.current.entryBounds;
      const msgIdxById = new Map(messages.map((m, idx) => [m.id, idx]));
      let currentMsgIdx = messages.length;
      for (let i = 0; i < bounds.length; i++) {
        const mapped = msgIdxById.get(bounds[i].id);
        if (mapped === undefined) continue;
        if (bounds[i].top + bounds[i].height > scrollTopNow + 1) {
          currentMsgIdx = mapped;
          break;
        }
      }
      const prevIdx = findAdjacentUserTurn(messages, currentMsgIdx, -1);
      if (prevIdx !== null && messages[prevIdx]) {
        scrollToMessageId(messages[prevIdx].id);
      }
      return;
    }
    if (key.ctrl && key.downArrow) {
      const scrollTopNow = Math.max(0, maxScrollRef.current - transcriptScrollRef.current);
      const bounds = layoutMetricsRef.current.entryBounds;
      const msgIdxById = new Map(messages.map((m, idx) => [m.id, idx]));
      let currentMsgIdx = -1;
      for (let i = 0; i < bounds.length; i++) {
        const mapped = msgIdxById.get(bounds[i].id);
        if (mapped === undefined) continue;
        if (bounds[i].top >= scrollTopNow) {
          currentMsgIdx = mapped;
          break;
        }
      }
      const nextIdx = findAdjacentUserTurn(messages, currentMsgIdx, 1);
      if (nextIdx !== null && messages[nextIdx]) {
        scrollToMessageId(messages[nextIdx].id);
      } else if (transcriptScrollRef.current > 0) {
        resetTranscriptScrollToBottom();
      }
      return;
    }
    if (key.meta && key.upArrow && queuedPromptsRef.current.length > 0) {
      popLatestQueuedPrompt();
      return;
    }
    if (key.ctrl && ch === "b") {
      setSidebarPref((prev) => {
        const next = prev === "hide" ? "show" : prev === "show" ? "hide" : showSidebar ? "hide" : "show";
        if (next === "hide") setShellFocused(false);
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
      if (rightPaneFullscreen) {
        setShellFocused(false);
        setSidebarPref("hide");
        persist({ sidebar: "hide" });
      } else if (shellFocused) {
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
        setShellInput((prev) => [...prev].slice(0, -1).join(""));
        return;
      }
      if (!key.ctrl && !key.meta && ch) {
        setShellInput((prev) => prev + ch);
      }
      return;
    }

    // Prevent keystrokes from leaking into the hidden composer when right pane is fullscreen
    if (rightPaneFullscreen) {
      if (rightPaneMode === "agentview") {
        if (key.upArrow && conversations.length > 0) {
          setSelectedConvIdx((prev) => (prev - 1 + conversations.length) % conversations.length);
        } else if (key.downArrow && conversations.length > 0) {
          setSelectedConvIdx((prev) => (prev + 1) % conversations.length);
        } else if (key.return && conversations[selectedConvIdx]) {
          const conv = conversations[selectedConvIdx];
          resumeConversation(conv.id, conv.title);
        }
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
        const item = autocomplete.items[acIndex] ?? autocomplete.items[0];
        if (item?.kind === "arg") {
          const completed = applyAutocompleteItem(input, autocomplete, item);
          void handleSubmit(completed);
          return;
        }
        const exactMatch = allCommands.some((c) => c.name === input.trim());
        if (!exactMatch && item) {
          const completed = applyAutocompleteItem(input, autocomplete, item);
          void handleSubmit(completed);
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
      applyComposerEdit(next.value, next.cursor);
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
      applyComposerEdit(next.value, next.cursor);
      return;
    }
    // Clear current line up to cursor: Ctrl+U
    if (key.ctrl && ch === "u") {
      const next = clearCurrentLine(input, cursorPos);
      applyComposerEdit(next.value, next.cursor);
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
      void handleSubmit(input);
      return;
    }
    if (key.backspace || key.delete) {
      const next = deleteBackwardChar(input, cursorPos, pasteBlocksRef.current);
      applyComposerEdit(next.value, next.cursor);
      return;
    }
    if (!key.ctrl && !key.meta && ch) {
      const next = insertTextAtCursor(input, cursorPos, ch);
      applyComposerEdit(next.value, next.cursor);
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

  // Precompute 1-based starting code-block index per assistant message so badges are globally numbered
  const activeHighlightQuery = findActive && findQuery.trim() ? findQuery.trim() : undefined;
  const searchHighlightStyle = {
    fg: bgBase,
    bg: (theme.hue.orange["400"] ?? accentColor) as string,
  };
  const codeBlockStartByMsgId = useMemo(() => {
    const map = new Map<string, number>();
    let counter = 1;
    for (const m of messages) {
      if (m.role !== "assistant" || !m.text) continue;
      map.set(m.id, counter);
      const blocks = parseMarkdown(m.text);
      for (const b of blocks) {
        if (b.type === "code") counter += 1;
      }
    }
    return map;
  }, [messages]);
  const liveCodeBlockStart = useMemo(() => {
    let counter = 1;
    for (const m of messages) {
      if (m.role !== "assistant" || !m.text) continue;
      for (const b of parseMarkdown(m.text)) {
        if (b.type === "code") counter += 1;
      }
    }
    return counter;
  }, [messages]);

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
          <Text wrap="wrap">
            {renderHighlightedSegments(
              entry.text,
              activeHighlightQuery,
              { color: textBase, backgroundColor: bgRaised },
              searchHighlightStyle,
              mono,
            )}
          </Text>
        </Box>
      );
    }
    if (entry.role === "reasoning") {
      const thinkHovered = hoveredThinkingId === entry.id;
      if (!showThinking) {
        const chip = mono ? "[>] Thinking - Ctrl+O" : "\u25b8 Thinking \u00b7 Ctrl+O";
        return (
          <Box key={entry.id} ref={bindMessageRef(entry.id)} marginBottom={1} paddingLeft={1}>
            <Text
              color={mono ? undefined : thinkHovered ? accentColor : textMuted}
              bold={thinkHovered}
              inverse={mono && thinkHovered}
            >
              {chip}
            </Text>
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
          <Text
            color={mono ? undefined : thinkHovered ? accentColor : textMuted}
            bold={thinkHovered}
            inverse={mono && thinkHovered}
          >
            {header}
          </Text>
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
            maxLines={diffMaxLines}
            expanded={expandedDiffIds.has(entry.id)}
            hoveredExpand={hoveredDiffId === entry.id}
          />
        </Box>
      );
    }
    if (entry.role === "error") {
      return (
        <Box key={entry.id} ref={bindMessageRef(entry.id)} marginBottom={1} paddingLeft={1}>
          <Text wrap="wrap">
            {renderHighlightedSegments(
              `${mono ? "!" : ICONS.failed} ${entry.text}`,
              activeHighlightQuery,
              { color: theme.text.feedback.error.base },
              searchHighlightStyle,
              mono,
            )}
          </Text>
        </Box>
      );
    }
    if (entry.role === "system") {
      return (
        <Box key={entry.id} ref={bindMessageRef(entry.id)} marginBottom={1} paddingLeft={1}>
          <Text wrap="wrap">
            {renderHighlightedSegments(
              entry.text,
              activeHighlightQuery,
              { color: textMuted },
              searchHighlightStyle,
              mono,
            )}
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
          <MarkdownView
            content={entry.text}
            maxWidth={safeW - 2}
            theme={theme}
            mono={mono}
            codeBlockStartIndex={codeBlockStartByMsgId.get(entry.id) ?? 1}
            hoveredCodeIndex={hoveredCodeIndex}
            highlightQuery={activeHighlightQuery}
            onBlockRef={(bIdx, el) => {
              const key = `${entry.id}:${bIdx}`;
              if (el) blockRefs.current.set(key, el);
              else blockRefs.current.delete(key);
            }}
          />
        ) : (
          <Text color={mono ? undefined : textMuted}>{mono ? "..." : "\u25aa ..."}</Text>
        )}
        {entry.text && entry.mode ? (() => {
          const modeHue = AGY_MODE_ACCENT[entry.mode].hue;
          const modeCol = theme.hue[modeHue]["400"] as string;
          const sep = mono ? "-" : "\u00b7";
          const cleanModelRaw = entry.model ? stripModelEffortLabel(entry.model) : "";
          const cleanModel = mono ? monoSanitize(cleanModelRaw) : cleanModelRaw;
          const durStr =
            entry.durationMs !== undefined ? `${(entry.durationMs / 1000).toFixed(1)}s` : "";
          const tail = [cleanModel, durStr].filter(Boolean).join(` ${sep} `);
          return (
            <Box flexDirection="row">
              <Text color={mono ? undefined : modeCol} bold={!mono}>
                {formatAgyModeLabel(entry.mode)}
              </Text>
              {tail ? (
                <Text color={mono ? undefined : textMuted}>{` ${sep} ${tail}`}</Text>
              ) : null}
            </Box>
          );
        })() : null}
      </Box>
    );
  };

  const renderLiveStreaming = (contentWidth: number) => {
    const safeW = Math.max(20, contentWidth);
    if (!isBusy && !streamingAssistant && !streamingReasoning) return null;
    const reasoningPreview = streamingReasoning ? formatReasoningPreview(streamingReasoning, 320) : "";
    const liveThinkHovered = hoveredThinkingId === "__live_reasoning__";
    return (
      <Box flexDirection="column" marginBottom={1}>
        {streamingReasoning ? (
          showThinking && reasoningPreview ? (
            <Box
              ref={liveThinkingRef}
              flexDirection="column"
              paddingLeft={1}
              marginBottom={streamingAssistant ? 1 : 0}
            >
              <Text
                color={mono ? undefined : liveThinkHovered ? accentColor : textMuted}
                bold={liveThinkHovered}
                inverse={mono && liveThinkHovered}
              >
                {mono ? "[v] Thinking" : "\u25be Thinking"}
              </Text>
              <Text color={mono ? undefined : textMuted} italic={!mono} wrap="wrap">
                {`${mono ? "[think]" : "\u25ab"} ${mono ? monoSanitize(reasoningPreview) : reasoningPreview}`}
              </Text>
            </Box>
          ) : (
            <Box ref={liveThinkingRef} paddingLeft={1} marginBottom={streamingAssistant ? 1 : 0}>
              <Text
                color={mono ? undefined : liveThinkHovered ? accentColor : textMuted}
                bold={liveThinkHovered}
                inverse={mono && liveThinkHovered}
              >
                {mono ? "[>] Thinking - Ctrl+O" : "\u25b8 Thinking \u00b7 Ctrl+O"}
              </Text>
            </Box>
          )
        ) : null}
        {streamingAssistant ? (
          <Box paddingLeft={1} flexDirection="column">
            <MarkdownView
              content={streamingAssistant}
              maxWidth={safeW - 2}
              theme={theme}
              mono={mono}
              codeBlockStartIndex={liveCodeBlockStart}
              hoveredCodeIndex={hoveredCodeIndex}
              highlightQuery={activeHighlightQuery}
            />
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
        if (isBusy || streamingAssistant || streamingReasoning) {
          setHasUnreadBelow(true);
        }
      }

      setTranscriptMetrics((prev) =>
        prev.contentHeight === contentHeight && prev.viewportHeight === viewportHeight
          ? prev
          : { contentHeight, viewportHeight },
      );

      // Measure exact Yoga-computed per-entry vertical bounds and code-block header badges
      const ctRect = measureElement(ct);
      const bounds: Array<{ id: string; role: ChatEntry["role"]; top: number; height: number }> = [];
      const codeHeaders: Array<{ codeIndex: number; top: number; badgeStartCol: number; badgeEndCol: number }> = [];
      const padXLocal = size.cols < 44 ? 1 : 2;
      const composerWLocal = Math.max(4, Math.min(mainWidth, mainWidth - padXLocal * 2));
      const vpWLocal = Math.max(4, composerWLocal - (maxScrollRef.current > 0 ? 1 : 0));
      const codeBoxSafeW = Math.max(1, vpWLocal - 2);
      let codeIdx = 1;
      for (const m of visibleTranscriptMessages) {
        const el = messageRefs.current.get(m.id);
        if (!el) continue;
        const mRect = measureElement(el);
        const top = mRect.y - ctRect.y;
        bounds.push({ id: m.id, role: m.role, top, height: mRect.height });

        if (m.role === "assistant" && m.text) {
          const parsedBlocks = parseMarkdown(m.text);
          for (let bIdx = 0; bIdx < parsedBlocks.length; bIdx++) {
            const blk = parsedBlocks[bIdx];
            if (blk.type === "code") {
              const bel = blockRefs.current.get(`${m.id}:${bIdx}`);
              const bRect = bel ? measureElement(bel) : null;
              const badge = `[#${codeIdx} copy]`;
              const badgeEndCol = bRect && bRect.width > 0
                ? bRect.x + bRect.width - 1
                : padXLocal + 1 + codeBoxSafeW - 1;
              const badgeStartCol = Math.max(bRect ? bRect.x : padXLocal + 1, badgeEndCol - badge.length);
              codeHeaders.push({
                codeIndex: codeIdx,
                top: bRect ? bRect.y - ctRect.y : top,
                badgeStartCol,
                badgeEndCol,
              });
              codeIdx += 1;
            }
          }
        }
      }
      if (streamingReasoning && liveThinkingRef.current) {
        const ltRect = measureElement(liveThinkingRef.current);
        if (ltRect.height > 0) {
          bounds.push({
            id: "__live_reasoning__",
            role: "reasoning",
            top: ltRect.y - ctRect.y,
            height: ltRect.height,
          });
        }
      }
      layoutMetricsRef.current.entryBounds = bounds;
      codeHeaderBoundsRef.current = codeHeaders;
    } else {
      prevContentHeightRef.current = 0;
      layoutMetricsRef.current.entryBounds = [];
      codeHeaderBoundsRef.current = [];
    }

    const cacheRect = (ref: React.MutableRefObject<DOMElement | null>): ElementRect | null => {
      const el = ref.current;
      if (!el) return null;
      const r = measureElement(el);
      if (r.width <= 0 || r.height <= 0) return null;
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };

    const nextPromptRect = cacheRect(promptBoxRef);
    layoutMetricsRef.current.promptHeight = nextPromptRect ? nextPromptRect.height : layoutMetricsRef.current.promptHeight;
    layoutMetricsRef.current.promptRect = nextPromptRect;
    layoutMetricsRef.current.sidebarRect = cacheRect(sidebarRef);
    layoutMetricsRef.current.permRect = cacheRect(permDockRef);
    layoutMetricsRef.current.acRect = cacheRect(autocompleteRef);
    layoutMetricsRef.current.queueRect = cacheRect(queueChipRef);
    layoutMetricsRef.current.planBarRect = cacheRect(planBarRef);
    layoutMetricsRef.current.findRect = cacheRect(findBarRef);
    layoutMetricsRef.current.preflightRect = cacheRect(preflightBannerRef);
    layoutMetricsRef.current.sessionTabBarRect = cacheRect(sessionTabBarRef);
    layoutMetricsRef.current.jumpBottomRect = cacheRect(jumpBottomRef);
    layoutMetricsRef.current.scrollbarRect = cacheRect(scrollbarRef);
    layoutMetricsRef.current.bottomBarRect = cacheRect(bottomBarRef);
    layoutMetricsRef.current.toastRect = cacheRect(toastRef);
    layoutMetricsRef.current.modalRect = cacheRect(modalDialogRef);
    layoutMetricsRef.current.transcriptVpRect = cacheRect(transcriptViewportRef);

    layoutMetricsRef.current.permHeight = layoutMetricsRef.current.permRect
      ? layoutMetricsRef.current.permRect.height + 1 // marginBottom={1}
      : 0;
    layoutMetricsRef.current.acHeight = layoutMetricsRef.current.acRect
      ? layoutMetricsRef.current.acRect.height
      : 0;
    layoutMetricsRef.current.queueHeight = layoutMetricsRef.current.queueRect
      ? layoutMetricsRef.current.queueRect.height
      : 0;
    layoutMetricsRef.current.planBarHeight = layoutMetricsRef.current.planBarRect
      ? layoutMetricsRef.current.planBarRect.height
      : 0;
    layoutMetricsRef.current.findHeight = layoutMetricsRef.current.findRect
      ? layoutMetricsRef.current.findRect.height
      : 0;
    layoutMetricsRef.current.preflightHeight = layoutMetricsRef.current.preflightRect
      ? layoutMetricsRef.current.preflightRect.height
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

  const renderQueuedChip = (maxWidth: number) => {
    if (queuedPrompts.length === 0) return null;
    const sep = mono ? "-" : "\u00b7";
    const latest = queuedPrompts[queuedPrompts.length - 1].replace(/\s+/g, " ").trim();
    const previewLimit = Math.max(8, maxWidth - 36);
    const preview = latest.length > previewLimit ? `${latest.slice(0, previewLimit - 3)}...` : latest;
    const label = `Queued (${queuedPrompts.length}): "${preview}" ${sep} Alt+Up edit`;
    return (
      <Box
        ref={queueChipRef}
        flexShrink={0}
        paddingX={1}
        backgroundColor={mono ? undefined : hoveredQueueChip ? bgRaisedHigh : bgRaised}
      >
        <Text
          color={mono ? undefined : accentColor}
          bold={hoveredQueueChip}
          inverse={mono && hoveredQueueChip}
          wrap="truncate-end"
        >
          {mono ? monoSanitize(label) : label}
        </Text>
      </Box>
    );
  };

  const renderPlanHandoffBar = (maxWidth: number) => {
    if (!planReady || agyMode !== "plan" || isBusy) return null;
    const pb = computePlanBarLayout({ width: maxWidth, mono });
    const buildHovered = hoveredPlanBarTarget === "build";
    const dismissHovered = hoveredPlanBarTarget === "dismiss";
    const buildColor = theme.hue.blue["400"] as string;
    return (
      <Box
        ref={planBarRef}
        flexShrink={0}
        width={maxWidth}
        flexDirection="row"
        justifyContent="space-between"
        paddingX={1}
        backgroundColor={mono ? undefined : bgRaisedHigh}
      >
        <Text color={mono ? undefined : accentColor} bold>
          {pb.prefixText}
        </Text>
        <Box flexDirection="row" gap={2} flexShrink={0}>
          <Text
            color={mono ? undefined : buildHovered ? bgBase : buildColor}
            backgroundColor={mono ? undefined : buildHovered ? buildColor : undefined}
            bold
            inverse={mono && buildHovered}
          >
            {pb.buildLabel}
          </Text>
          <Text
            color={mono ? undefined : dismissHovered ? accentColor : textMuted}
            bold={dismissHovered}
            inverse={mono && dismissHovered}
          >
            {pb.dismissLabel}
          </Text>
        </Box>
      </Box>
    );
  };

  const renderFindBar = (maxWidth: number) => {
    if (!findActive) return null;
    const countLabel =
      !findQuery.trim()
        ? "type query"
        : findMatches.length === 0
          ? "0 matches"
          : `${Math.min(findMatchIndex + 1, findMatches.length)}/${findMatches.length}`;
    const cursor = findInputFocused ? (mono ? "_" : "\u258f") : "";
    const fLayout = computeFindBarLayout({ width: maxWidth, mono });
    const sep = mono ? "-" : "\u00b7";
    const renderHintPart = (text: string, kind: FindBarTargetKind) => {
      const hovered = hoveredFindTarget === kind;
      return (
        <Text
          color={mono ? undefined : hovered ? accentColor : textMuted}
          bold={hovered}
          inverse={mono && hovered}
        >
          {text}
        </Text>
      );
    };
    return (
      <Box
        ref={findBarRef}
        flexShrink={0}
        width={maxWidth}
        flexDirection="row"
        justifyContent="space-between"
        paddingX={1}
        backgroundColor={mono ? undefined : bgRaisedHigh}
      >
        <Text
          color={mono ? undefined : hoveredFindTarget === "input" ? accentColor : textBase}
          bold={hoveredFindTarget === "input"}
          inverse={mono && hoveredFindTarget === "input"}
          wrap="truncate-end"
        >
          {`Find: ${mono ? monoSanitize(findQuery) : findQuery}${cursor}  `}
          <Text color={mono ? undefined : findMatches.length > 0 ? accentColor : textMuted}>
            {`[${countLabel}]`}
          </Text>
        </Text>
        {fLayout.showHint ? (
          <Box flexShrink={0}>
            {hoveredFindTarget === "next" ||
            hoveredFindTarget === "prev" ||
            hoveredFindTarget === "close" ? (
              <Box flexDirection="row">
                {renderHintPart("Enter/n next", "next")}
                <Text color={mono ? undefined : textMuted}>{` ${sep} `}</Text>
                {renderHintPart("N prev", "prev")}
                <Text color={mono ? undefined : textMuted}>{` ${sep} `}</Text>
                {renderHintPart("Esc close", "close")}
              </Box>
            ) : (
              <Text color={mono ? undefined : textMuted}>{fLayout.hint}</Text>
            )}
          </Box>
        ) : null}
      </Box>
    );
  };

  const renderModalPicker = (inline: boolean) => {
    if (modal === "none") return null;
    if (modal === "keys") {
      return (
        <ShortcutsModal
          inline={inline}
          terminalWidth={size.cols}
          terminalHeight={size.rows}
          dialogTheme={dialogTheme}
          accentColor={accentColor}
          scrollOffset={keysModalScroll}
          mono={mono}
          dialogRef={inline ? undefined : modalDialogRef}
          closeHovered={hoveredModalClose}
        />
      );
    }
    if (modal === "preview" && previewModalState) {
      const sep = mono ? "-" : "\u00b7";
      const footerHint = previewModalState.pasteBlock
        ? `e expand inline ${sep} Up/Down/PgUp/PgDn scroll ${sep} esc close`
        : undefined;
      return (
        <PreviewModal
          inline={inline}
          title={previewModalState.title}
          subtitle={previewModalState.subtitle}
          lines={previewModalState.lines}
          isDiff={previewModalState.isDiff}
          scrollOffset={previewModalState.scrollOffset}
          terminalWidth={size.cols}
          terminalHeight={size.rows}
          dialogTheme={dialogTheme}
          theme={theme}
          mono={mono}
          footerHint={footerHint}
          accentColor={accentColor}
          dialogRef={inline ? undefined : modalDialogRef}
          closeHovered={hoveredModalClose}
          expandHovered={hoveredModalExpand}
        />
      );
    }
    const connectedMcpCount = mcpServers.filter((m) => m.status === "enabled").length;
    const selectedMcpOpt = modal === "mcp" ? modalOptions[modalIndex] : undefined;
    const selectedMcpItem = selectedMcpOpt
      ? mcpServers.find((m) => m.name === selectedMcpOpt.id)
      : undefined;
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
                  : modal === "mcp"
                    ? "MCP Servers"
                    : modal === "history"
                      ? "Prompt History (Ctrl+R)"
                      : "Session History (agy conversations)"
        }
        subtitle={
          modal === "theme"
            ? `Current: ${themeName} (${themeMode}) — live preview (Enter save, Esc revert)`
            : undefined
        }
        size={modal === "sessions" || modal === "history" ? "large" : "medium"}
        query={modalQuery}
        options={modalOptions}
        selectedIndex={modalIndex}
        windowStart={modalWindowStart}
        terminalWidth={size.cols}
        terminalHeight={size.rows}
        dialogTheme={dialogTheme}
        accentColor={accentColor}
        mono={mono}
        dialogRef={inline ? undefined : modalDialogRef}
        closeHovered={hoveredModalClose}
        filterPlaceholder={modal === "mcp" ? "Search MCP servers" : undefined}
        emptyMessage={modal === "mcp" ? "No MCP servers connected" : undefined}
        activeAccentBar={modal === "mcp"}
        footerLeft={modal === "mcp" ? `${connectedMcpCount}/${mcpServers.length} connected` : undefined}
        footerRight={
          modal === "mcp"
            ? selectedMcpItem
              ? selectedMcpItem.status === "enabled"
                ? "disconnect space"
                : "connect space"
              : "esc close"
            : undefined
        }
        footerRightHovered={modal === "mcp" ? hoveredModalFooter : false}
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
              pendingCount={toastQueue.length}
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
        {renderQueuedChip(size.cols)}
        {renderPlanHandoffBar(size.cols)}
        {renderFindBar(size.cols)}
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
          modeLabel={modeDisplayLabel}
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
  const isEmptyChat = messages.length === 0 && !isBusy && !streamingAssistant && !streamingReasoning;
  const isHome = isEmptyChat && !showSidebar;
  const padX = size.cols < 44 ? 1 : 2;
  const composerWidth = Math.max(4, Math.min(mainWidth, mainWidth - padX * 2));
  const transcriptContentWidth = scrollbar.visible ? Math.max(4, composerWidth - 1) : composerWidth;

  const renderPreflightBanner = () => {
    if (!preflightMissing) return null;
    const msg = mono
      ? `! agy CLI not found on PATH (${monoSanitize(preflightMissing)}) - install agy & run /reconnect`
      : `! agy CLI not found on PATH (${preflightMissing}) \u00b7 install agy & run /reconnect`;
    return (
      <Box
        ref={preflightBannerRef}
        flexShrink={0}
        width={size.cols}
        flexDirection="row"
        justifyContent="space-between"
        paddingX={padX}
        backgroundColor={mono ? undefined : bgRaisedHigh}
      >
        <Text color={mono ? undefined : theme.hue.orange["400"]} wrap="truncate-end">
          {msg}
        </Text>
        <Box flexShrink={0}>
          <Text
            color={mono ? undefined : hoveredPreflightDismiss ? accentColor : theme.hue.orange["400"]}
            bold={hoveredPreflightDismiss}
            inverse={mono && hoveredPreflightDismiss}
          >
            {" [dismiss]"}
          </Text>
        </Box>
      </Box>
    );
  };

  const renderScrollbar = () => {
    if (!scrollbar.visible) return null;
    const thumbChar = mono ? "#" : "\u2588";
    const trackChar = mono ? "|" : "\u2502";
    return (
      <Box ref={scrollbarRef} flexDirection="column" width={1} flexShrink={1} minHeight={0} overflow="hidden">
        {Array.from({ length: scrollbar.trackHeight }, (_, idx) => {
          const isThumb =
            idx >= scrollbar.thumbStart && idx < scrollbar.thumbStart + scrollbar.thumbSize;
          return (
            <Text
              key={idx}
              color={
                mono
                  ? undefined
                  : isThumb
                    ? accentColor
                    : hoveredScrollbar
                      ? textMuted
                      : bgRaisedHigh
              }
              bold={hoveredScrollbar && isThumb}
              inverse={mono && hoveredScrollbar && isThumb}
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
      <Box ref={sessionTabBarRef} width={size.cols} height={1} flexShrink={0}>
        <SessionTabBar
          layout={sessionTabBarLayout}
          hoveredTarget={hoveredSessionTab}
          bgBase={bgBase}
          bgRaised={bgRaised}
          bgRaisedHigh={bgRaisedHigh}
          textBase={textBase}
          textMuted={textMuted}
          accentColor={accentColor}
          mono={mono}
        />
      </Box>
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
              modeLabel={modeDisplayLabel}
              modelLabel={activeModelDisplay}
              effortLabel={displayedEffort}
              spinnerPreset={initialSpinnerPreset}
              isBusy={isBusy}
              animations={animations}
              mono={mono}
              statusBadge={badge?.label}
              statusBadgeColor={badge?.color}
              hoveredFooterTarget={hoveredFooterTarget}
              hoveredInput={hoveredPromptInput}
              hoverSurfaceColor={bgRaisedHigh}
              footerStatusSlot={renderSlot("prompt.footer.status")}
              footerFileSlot={renderSlot("prompt.footer.file")}
              footerExtraSlot={renderSlot("prompt.footer")}
            />
          </Box>
        </Box>
      ) : (
        <Box flexGrow={1} flexBasis={0} minHeight={0} overflow="hidden" flexDirection="row" width={size.cols}>
          {!rightPaneFullscreen ? (
            <Box flexDirection="column" width={mainWidth} flexShrink={0} overflow="hidden" paddingX={padX}>
            <Box flexGrow={1} flexBasis={0} minHeight={0} flexDirection="row" overflow="hidden">
              <Box
                ref={transcriptViewportRef}
                flexGrow={1}
                flexDirection="column"
                overflow="hidden"
              >
                {isEmptyChat ? (
                  <Box flexGrow={1} alignItems="center" justifyContent="center">
                    <AgyLogo
                      terminalWidth={transcriptContentWidth}
                      bgBase={bgBase}
                      bgRaised={bgRaised}
                      textBase={textBase}
                      textMuted={textMuted}
                      mono={mono}
                    />
                  </Box>
                ) : (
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
                )}
              </Box>
              {renderScrollbar()}
            </Box>
            {clampedScroll > 0 ? (
              <Box ref={jumpBottomRef} justifyContent="flex-end" flexShrink={0}>
                <Text
                  color={mono ? undefined : accentColor}
                  bold={hasUnreadBelow || hoveredJumpBottom}
                  inverse={mono && hoveredJumpBottom}
                  underline={!mono && hoveredJumpBottom}
                >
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
            {renderQueuedChip(composerWidth)}
            {renderPlanHandoffBar(composerWidth)}
            {renderFindBar(composerWidth)}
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
                modeLabel={modeDisplayLabel}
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
                hoveredInput={hoveredPromptInput}
                hoverSurfaceColor={bgRaisedHigh}
                footerStatusSlot={renderSlot("prompt.footer.status")}
                footerFileSlot={renderSlot("prompt.footer.file")}
                footerExtraSlot={renderSlot("prompt.footer")}
              />
            </Box>
          </Box>
          ) : null}

          {showSidebar ? (
            <>
              {!rightPaneFullscreen ? renderSlot("session.panel") : null}
              <Box ref={sidebarRef} width={sidebarWidth} flexShrink={0}>
                <Sidebar
                  width={sidebarWidth}
                  height={Math.max(1, size.rows - 1 - 1 - (preflightMissing ? 1 : 0))}
                  paneMode={rightPaneMode}
                  isFullscreen={rightPaneFullscreen}
                  sessionTitle={sessionTitle}
                  titleShimmerActive={titleShimmer}
                  agyMode={modeDisplayLabel}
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
              </Box>
            </>
          ) : null}
        </Box>
      )}

      {/* home.footer slot */}
      {(() => {
        const bLayout = computeBottomBarLayout({
          cols: size.cols,
          padX,
          gitBranch: gitStatus?.branch ?? null,
          gitDirtyCount: gitStatus?.dirtyCount ?? 0,
          cwd: process.cwd(),
          themeName,
          transportLabel,
          diffMode,
          updateHint,
          mono,
        });
        const sepStr = ` ${bLayout.sep} `;
        const leftHovered = hoveredBottomTarget === "git" || hoveredBottomTarget === "cwd";
        const rightHovered =
          hoveredBottomTarget === "theme" ||
          hoveredBottomTarget === "transport" ||
          hoveredBottomTarget === "diff" ||
          hoveredBottomTarget === "update";
        const renderBarSeg = (text: string, kind: BottomBarTargetKind) => {
          const hovered = hoveredBottomTarget === kind;
          return (
            <Text
              color={mono ? undefined : hovered ? accentColor : textMuted}
              bold={hovered}
              inverse={mono && hovered}
            >
              {text}
            </Text>
          );
        };
        return (
          <Box
            ref={bottomBarRef}
            width={size.cols}
            flexShrink={0}
            flexDirection="row"
            justifyContent="space-between"
            paddingX={padX}
          >
            {bLayout.leftText ? (
              leftHovered ? (
                <Box flexDirection="row">
                  {bLayout.gitSpan ? renderBarSeg(bLayout.gitSpan.text, "git") : null}
                  {bLayout.gitSpan && bLayout.cwdSpan ? (
                    <Text color={mono ? undefined : textMuted}>{sepStr}</Text>
                  ) : null}
                  {bLayout.cwdSpan ? renderBarSeg(bLayout.cwdSpan.text, "cwd") : null}
                </Box>
              ) : (
                <Text color={mono ? undefined : textMuted}>{bLayout.leftText}</Text>
              )
            ) : (
              <Text>{""}</Text>
            )}
            <Box flexDirection="row" gap={1}>
              {renderSlot("home.footer")}
              {rightHovered ? (
                <Box flexDirection="row">
                  {bLayout.themeSpan ? renderBarSeg(bLayout.themeSpan.text, "theme") : null}
                  {bLayout.themeSpan && bLayout.transportSpan ? (
                    <Text color={mono ? undefined : textMuted}>{sepStr}</Text>
                  ) : null}
                  {bLayout.transportSpan ? renderBarSeg(bLayout.transportSpan.text, "transport") : null}
                  {bLayout.transportSpan && bLayout.diffSpan ? (
                    <Text color={mono ? undefined : textMuted}>{sepStr}</Text>
                  ) : null}
                  {bLayout.diffSpan ? renderBarSeg(bLayout.diffSpan.text, "diff") : null}
                  {bLayout.diffSpan && bLayout.updateSpan ? (
                    <Text color={mono ? undefined : textMuted}>{sepStr}</Text>
                  ) : null}
                  {bLayout.updateSpan ? renderBarSeg(bLayout.updateSpan.text, "update") : null}
                </Box>
              ) : (
                <Text color={mono ? undefined : textMuted}>{bLayout.rightText}</Text>
              )}
            </Box>
          </Box>
        );
      })()}

      {/* Floating Toast overlay (does not shift Sidebar Y coordinates or cover preflight banner) */}
      {toast ? (() => {
        const inlineSidebar = showSidebar && !rightPaneFullscreen;
        const toastPadRight = inlineSidebar
          ? sidebarWidth + (mainWidth >= 20 ? 2 : 1)
          : size.cols >= 24
            ? 2
            : 1;
        const toastAvailW = Math.max(6, size.cols - toastPadRight);
        return (
          <Box
            position="absolute"
            top={1 + (preflightMissing ? 1 : 0) + (rightPaneFullscreen ? 3 : 1)}
            left={0}
            width={size.cols}
            flexDirection="row"
            justifyContent="flex-end"
            paddingRight={toastPadRight}
          >
            <Box ref={toastRef} flexShrink={0}>
              <ToastNotification
                title={toast.title}
                message={toast.message}
                pendingCount={toastQueue.length}
                terminalWidth={Math.min(toastAvailW, inlineSidebar ? mainWidth : size.cols)}
                accentColor={theme.text.feedback.success.base}
                surfaceBg={bgRaisedHigh}
                textBase={textBase}
                textMuted={textMuted}
                mono={mono}
                hovered={hoveredToast}
                dismissable
              />
            </Box>
          </Box>
        );
      })() : null}

      {/* Interactive Modal Pickers */}
      {renderModalPicker(false)}
    </Box>
  );
}
