import React from "react";
import { Box, Text, type DOMElement } from "ink";
import { monoSanitize } from "../core/frontend-modes.ts";
import { LAYOUT, type DialogSize, getDialogTopOffset, getDialogWidth } from "../core/layout.ts";
import { INK_SPLIT_BORDER_STYLE } from "../core/primitives.ts";

export interface ModalDialogProps {
  size?: DialogSize;
  centered?: boolean;
  tight?: boolean;
  inline?: boolean;
  title: string;
  closeLabel?: string;
  terminalWidth: number;
  terminalHeight: number;
  dialogBg: string;
  textBase: string;
  textMuted: string;
  mono?: boolean;
  dialogRef?: React.Ref<DOMElement>;
  closeHovered?: boolean;
  accentColor?: string;
  children: React.ReactNode;
}

export function ModalDialog({
  size = "medium",
  centered = false,
  tight = false,
  inline = false,
  title,
  closeLabel = "esc",
  terminalWidth,
  terminalHeight,
  dialogBg,
  textBase,
  textMuted,
  mono = false,
  dialogRef,
  closeHovered = false,
  accentColor,
  children,
}: ModalDialogProps) {
  const width = Math.max(20, Math.min(getDialogWidth(size), terminalWidth - 2));
  const paddingTop = Math.max(0, Math.floor(getDialogTopOffset(terminalHeight, centered)));
  const safeTitle = mono ? monoSanitize(title) : title;
  const safeClose = mono ? monoSanitize(closeLabel) : closeLabel;

  const box = (
    <Box
      ref={dialogRef}
      width={width}
      backgroundColor={mono ? undefined : dialogBg}
      borderStyle={mono ? "classic" : undefined}
      paddingTop={tight ? 0 : 1}
      paddingBottom={1}
      paddingX={2}
      flexDirection="column"
      gap={1}
    >
      <Box flexDirection="row" justifyContent="space-between" width="100%">
        <Text color={mono ? undefined : textBase} bold>
          {safeTitle}
        </Text>
        <Text
          color={mono ? undefined : closeHovered ? (accentColor ?? textBase) : textMuted}
          bold={closeHovered}
          inverse={mono && closeHovered}
        >
          {safeClose}
        </Text>
      </Box>
      {children}
    </Box>
  );

  if (inline) {
    return (
      <Box width={terminalWidth} justifyContent="center" marginBottom={1}>
        {box}
      </Box>
    );
  }

  return (
    <Box
      position="absolute"
      top={0}
      left={0}
      width={terminalWidth}
      height={terminalHeight}
      alignItems="center"
      justifyContent={centered ? "center" : "flex-start"}
      paddingTop={centered ? 0 : paddingTop}
    >
      {box}
    </Box>
  );
}

export interface ToastNotificationProps {
  title?: string;
  message: string;
  pendingCount?: number;
  terminalWidth: number;
  accentColor: string;
  surfaceBg: string;
  textBase: string;
  textMuted: string;
  mono?: boolean;
  hovered?: boolean;
  dismissable?: boolean;
}

export function ToastNotification({
  title,
  message,
  pendingCount,
  terminalWidth,
  accentColor,
  surfaceBg,
  textBase,
  textMuted,
  mono = false,
  hovered = false,
  dismissable = false,
}: ToastNotificationProps) {
  const safeTermW = Math.max(6, terminalWidth);
  const maxWidth = Math.max(6, Math.min(60, safeTermW - (safeTermW >= 22 ? 6 : 0), safeTermW));
  const toastPadX = maxWidth >= 14 ? 2 : 1;
  const safeTitle = title ? (mono ? monoSanitize(title) : title) : undefined;
  const safeMessage = mono ? monoSanitize(message) : message;
  const dismissGlyph = mono ? "x" : "\u2715";
  const borderStyle = mono
    ? {
        topLeft: "",
        topRight: "",
        bottomLeft: "",
        bottomRight: "",
        top: "",
        bottom: "",
        left: "|",
        right: "|",
      }
    : INK_SPLIT_BORDER_STYLE;

  const dismissEl = dismissable ? (
    <Box flexShrink={0}>
      <Text
        color={mono ? undefined : hovered ? accentColor : textMuted}
        bold={hovered}
        inverse={mono && hovered}
      >
        {` ${dismissGlyph}`}
      </Text>
    </Box>
  ) : null;

  return (
    <Box
      maxWidth={maxWidth}
      borderStyle={borderStyle}
      borderLeft
      borderRight
      borderTop={false}
      borderBottom={false}
      borderLeftColor={mono ? undefined : accentColor}
      borderRightColor={mono ? undefined : accentColor}
      borderLeftBackgroundColor={mono ? undefined : surfaceBg}
      borderRightBackgroundColor={mono ? undefined : surfaceBg}
      backgroundColor={mono ? undefined : surfaceBg}
      paddingX={toastPadX}
      flexDirection="column"
    >
      {safeTitle ? (
        <Box flexDirection="row" justifyContent="space-between">
          <Text color={mono ? undefined : textBase} bold wrap="truncate-end">
            {safeTitle}
          </Text>
          {dismissEl}
        </Box>
      ) : null}
      {!safeTitle && dismissable ? (
        <Box flexDirection="row" justifyContent="space-between">
          <Text color={mono ? undefined : textBase} wrap="wrap">
            {safeMessage}
          </Text>
          {dismissEl}
        </Box>
      ) : (
        <Text color={mono ? undefined : textBase} wrap="wrap">
          {safeMessage}
        </Text>
      )}
      {pendingCount ? (
        <Text color={mono ? undefined : textMuted}>{`+${pendingCount} more`}</Text>
      ) : null}
    </Box>
  );
}

export interface PopoverProps {
  surfaceBg: string;
  mono?: boolean;
  children: React.ReactNode;
}

export function Popover({ surfaceBg, mono = false, children }: PopoverProps) {
  return (
    <Box
      width={LAYOUT.POPOVER_WIDTH}
      paddingX={2}
      paddingY={1}
      flexDirection="column"
      backgroundColor={mono ? undefined : surfaceBg}
      borderStyle={mono ? "classic" : undefined}
    >
      {children}
    </Box>
  );
}
