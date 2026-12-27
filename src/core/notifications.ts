// notifications.ts
// Notifikasi terminal/OS opt-in (OSC 9 / OSC 99 + BEL \x07) & opsional audio kustom Windows
// Tanpa menyalin file MP3 pihak ketiga; nonaktif secara default (sound: false).

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { SoundEvent } from "./motion.ts";

export interface NotificationSettings {
  enabled: boolean;
  volume: number; // 0..1
  customSoundPath?: string;
  mono?: boolean;
}

/** Format sequence OSC 9 (iTerm2/Windows Terminal/ConEmu) + BEL untuk notifikasi perhatian */
export function buildOscNotificationSequence(
  title: string,
  body: string,
  mono = false,
): string {
  const safe = (s: string) => s.replace(/[\x00-\x1f\x7f;]/g, " ").trim().slice(0, 140);
  const t = safe(title);
  const b = safe(body);
  if (mono) {
    // Pure terminal bell saat mode mono
    return "\x07";
  }
  // OSC 9 (Windows Terminal / WezTerm / iTerm2) + OSC 99 (Kitty/Ghostty) dengan ST + single BEL
  return `\x1b]9;${t}: ${b}\x1b\\\x1b]99;i=agy:d=0;${t} - ${b}\x1b\\\x07`;
}

export function getAttentionMessage(event: SoundEvent): { title: string; body: string } {
  switch (event) {
    case "permission":
      return { title: "AGY Permission", body: "Tool approval needed" };
    case "question":
      return { title: "AGY Question", body: "Waiting for your input" };
    case "error":
      return { title: "AGY Error", body: "An error occurred" };
    case "subagent_done":
      return { title: "AGY Subagent", body: "Subagent finished" };
    case "done":
    case "default":
    default:
      return { title: "AGY Ready", body: "Turn completed" };
  }
}

/**
 * Kirim notifikasi perhatian secara aman. No-op bila `settings.enabled === false`.
 * Jika `customSoundPath` menunjuk ke file audio lokal yang ada di Windows,
 * memutarnya secara non-blocking lewat PowerShell tanpa memblokir TUI.
 */
export function dispatchAttentionNotification(
  event: SoundEvent,
  settings: NotificationSettings,
  writeFn: (chunk: string) => void = (c) => {
    if (process.stdout.isTTY) process.stdout.write(c);
  },
): boolean {
  if (!settings.enabled) return false;
  const vol = Math.max(0, Math.min(1, Number.isFinite(settings.volume) ? settings.volume : 0.7));
  if (vol <= 0) return false;

  const { title, body } = getAttentionMessage(event);
  try {
    writeFn(buildOscNotificationSequence(title, body, settings.mono));
  } catch {
    // Abaikan kegagalan tulis terminal
  }

  const resolvedSoundPath =
    settings.customSoundPath ? path.resolve(settings.customSoundPath) : undefined;
  if (
    process.platform === "win32" &&
    resolvedSoundPath &&
    fs.existsSync(resolvedSoundPath)
  ) {
    const escapedPath = resolvedSoundPath.replace(/'/g, "''");
    const psScript = resolvedSoundPath.toLowerCase().endsWith(".wav")
      ? `(New-Object Media.SoundPlayer '${escapedPath}').PlaySync()`
      : `Add-Type -AssemblyName presentationCore; $p = New-Object System.Windows.Media.MediaPlayer; $p.Volume = ${vol.toFixed(2)}; $p.Open([uri]'${escapedPath}'); $p.Play(); Start-Sleep -Milliseconds 1800`;
    try {
      const child = spawn("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psScript], {
        stdio: "ignore",
        windowsHide: true,
        detached: true,
      });
      child.unref();
    } catch {
      // Abaikan jika audio backend tidak tersedia
    }
  }
  return true;
}
