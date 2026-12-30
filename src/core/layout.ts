// layout.ts
// Konstanta & fungsi layout eksak dari chunk-kd7kaknr.js dan chunk-pzqk7gsr.js

export const LAYOUT = {
  HOME_PROMPT_MAX_WIDTH: 75,
  COMPACT_PADDING_BREAKPOINT: 44,
  WIDE_BREAKPOINT: 120,
  SIDEBAR_DEFAULT_WIDTH: 42,
  SIDEBAR_MIN_WIDTH: 5,
  SIDEBAR_MAX_WIDTH: 72,
  SIDEBAR_MIN_MAIN_GAP: 44,
  MIN_MAIN_CONTENT_WIDTH: 64,
  PANEL_INLINE_THRESHOLD: 108,
  POPOVER_WIDTH: 42,
  MINI_FOOTER_HEIGHT: 4,
  DIALOG_SCRIM_RGBA: [0, 0, 0, 150] as const,
  DIALOG_WIDTHS: {
    medium: 60,
    large: 88,
    xlarge: 116,
  } as const,
  Z_INDEX: {
    STICKY_BAR: 1,
    PROMPT: 1000,
    INLINE_OVERLAY: 2000,
    BACKDROP: 2400,
    CONTEXT_PALETTE: 2500,
    POPOVER: 2600,
    TOAST: 2600,
    DIALOG: 3000,
    STATUS_BANNER: 5000,
    MIGRATION_AND_RECONNECT: 10000,
  } as const,
} as const;

export type DialogSize = keyof typeof LAYOUT.DIALOG_WIDTHS;
export type DiffViewMode = "split" | "unified";
export type RightPaneMode = "panel" | "sidebar" | "terminal" | "none";

export const getPromptHorizontalPadding = (width: number): 1 | 2 =>
  width < LAYOUT.COMPACT_PADDING_BREAKPOINT ? 1 : 2;

export const getDialogWidth = (size: DialogSize = "medium"): number =>
  LAYOUT.DIALOG_WIDTHS[size];

export const getDialogTopOffset = (terminalHeight: number, centered = false): number =>
  centered ? 0 : terminalHeight / 4;

export const canFitSidebarAlongsideMain = (
  availableWidth: number,
  sidebarWidth = LAYOUT.SIDEBAR_DEFAULT_WIDTH,
): boolean => availableWidth >= sidebarWidth + LAYOUT.MIN_MAIN_CONTENT_WIDTH;

export const clampSidebarWidth = (desired: number, terminalWidth: number): number =>
  Math.max(
    LAYOUT.SIDEBAR_MIN_WIDTH,
    Math.min(desired, LAYOUT.SIDEBAR_MAX_WIDTH, terminalWidth - LAYOUT.SIDEBAR_MIN_MAIN_GAP),
  );

export const resolveDiffViewMode = (
  terminalWidth: number,
  preference: "auto" | DiffViewMode = "auto",
): DiffViewMode => {
  if (preference === "split" || preference === "unified") return preference;
  return terminalWidth > LAYOUT.WIDE_BREAKPOINT ? "split" : "unified";
};

export const shouldAutoShowSidebar = (
  terminalWidth: number,
  verticalTabsWidth = 0,
  preference: "auto" | "show" | "hide" = "auto",
  hasParentSession = false,
): boolean => {
  if (hasParentSession) return false;
  if (preference === "show") return true;
  if (preference === "hide") return false;
  return terminalWidth - verticalTabsWidth > LAYOUT.WIDE_BREAKPOINT;
};

/** Right pane switches to fullscreen automatically below `PANEL_INLINE_THRESHOLD` (108 cols). */
export const shouldRenderRightPaneFullscreen = (
  terminalWidth: number,
  showSidebar: boolean,
): boolean => showSidebar && terminalWidth < LAYOUT.PANEL_INLINE_THRESHOLD;

export interface ScrollbarMetrics {
  visible: boolean;
  trackHeight: number;
  thumbStart: number;
  thumbSize: number;
}

/** Compute 1-column vertical transcript scrollbar thumb bounds. */
export function computeScrollbarMetrics(
  contentHeight: number,
  viewportHeight: number,
  scrollTop: number,
): ScrollbarMetrics {
  if (viewportHeight < 3 || contentHeight <= viewportHeight) {
    return { visible: false, trackHeight: Math.max(0, viewportHeight), thumbStart: 0, thumbSize: 0 };
  }
  const thumbSize = Math.max(
    1,
    Math.min(viewportHeight, Math.round((viewportHeight / contentHeight) * viewportHeight)),
  );
  const maxScroll = contentHeight - viewportHeight;
  const clampedTop = Math.max(0, Math.min(maxScroll, scrollTop));
  const maxThumbStart = viewportHeight - thumbSize;
  const thumbStart =
    maxScroll > 0
      ? Math.max(0, Math.min(maxThumbStart, Math.round((clampedTop / maxScroll) * maxThumbStart)))
      : 0;
  return {
    visible: true,
    trackHeight: viewportHeight,
    thumbStart,
    thumbSize,
  };
}
