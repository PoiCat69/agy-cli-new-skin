# AGY CLI — OpenCode-Style Terminal UI Design System & Blueprint (`design.md`)

> **Dokumen Spesifikasi Desain & Kode Referensi** — Blueprint lengkap untuk membuat TUI **AGY CLI (`agy.exe` v1.6.4)** tampil persis seperti bahasa visual editorial **OpenCode CLI (`@opencode/cli` v2.6.7)** melalui *transport* resmi `agy acp --stdio` dan `stream-json` (tanpa memodifikasi/mem-patch binary `agy.exe`).

## Metadata & Provenance Artefak

| Properti | Nilai Terverifikasi |
| --- | --- |
| **Target CLI Host** | `agy.exe` `v1.6.4` — `C:\Users\farre\AppData\Local\agy\bin\agy.exe` (Go CLI) |
| **Integrasi Backend** | `agy acp --stdio` (JSON-RPC 2.0 ACP, utama) & `agy -p --input-format stream-json --output-format stream-json` (NDJSON, fallback) |
| **Baseline Visual Reference** | `@opencode/cli` `v2.6.7` — `C:\Users\farre\AppData\Roaming\npm\node_modules\@opencode\cli\bin\opencode.exe` |
| **Format / Ukuran Baseline** | PE32+ x64 — `273,401,224` bytes |
| **SHA-256 Baseline** | `0cdf1fac4df2697fee155a193063796b4c5fa95ab52afa68599c948c88f3482e` |
| **REA Evidence ID** | `ev_d0f52d13c4c7410aa0fc8694dbcad1704f783fce0e3a1de19717b195f2b02257` |
| **Bun `.bun` Section** | `rptr = 0x6dee600`, `vsize = 158,113,914`, `786` embedded modules (`base = 0x6dee608`, table `@ base + 0x096be2bf`, `52 B/record`) |
| **Modul Desain Kunci** | `chunk-wdndgcwy.js` (OpenTUI Core), `chunk-w5trv8p5.js` (Themes, Tokens, OKLCH, Logo), `chunk-a906gnkh.js` (OKLab 256 Quantizer), `chunk-ye2qt5ns.js` (`SplitBorder`), `chunk-wgrvy77c.js` (Octant Spinners), `chunk-kd7kaknr.js` (Home, Session, Prompt, Toast), `chunk-pzqk7gsr.js` (Dialog, Sidebar, Shimmer, Audio), `chunk-rajqhhqx.js` & `chunk-p5fxw8mx.js` (Mini Split-Footer), `chunk-mkbv2mrg.js` (Pure-ASCII `mono`) |
| **Keputusan Implementasi v1** | Node.js v24 + Ink v8 (React 19 + TS); Persistent ACP stdio (`src/core/acp-client.ts`) + `stream-json` fallback; 35 tema penuh (`src/core/themes-data.json` + `src/core/themes.ts`) + custom JSON (`~/.config/agy-tui/themes/*.json`); Pure-JS Shell Runner di Right Pane + keyboard scroll; notifikasi OSC 9/99 + BEL opt-in (`sound: false` default); config persisten `~/.config/agy-tui/config.json`; global CLI `agy-tui` via `bin/agy-tui.mjs` (`npm link`). |

---

## Filosofi Desain

OpenCode CLI meninggalkan estetika TUI lama yang penuh kotak garis tipis (`┌─┐│└─┘`) dan beralih ke **editorial terminal UI** yang tenang, kontras-terukur, dan terasa seperti aplikasi desktop modern di dalam terminal:

1. **Borderless Raised Surfaces** — Hirarki permukaan dibentuk oleh tangga luminansi gelap/terang (`base` → `raised.base` → `raised.high` → `raised.max`) bukan garis kotak penuh.
2. **Aksen Vertikal & Optical Half-Block Padding** — Garis vertikal tebal (`┃`) pada sisi kiri/kanan (`SplitBorder`) dan trik karakter *half-block* (`▀`, `▄`, `╹`) menciptakan padding setengah-baris secara optik agar blok prompt terasa proporsional.
3. **Color Science Perseptual** — Skala warna 9-step (`100`–`900`), gamut clamping di ruang **OKLCH**, kontras **WCAG 2.1**, adaptasi tema `system` dari palet terminal host, serta kuantisasi warna terdekat berbasis jarak terboboti **OKLab** (`2·ΔL² + Δa² + Δb²`) untuk terminal 256-warna.
4. **Satu-Sel Gerak Organik** — Alih-alih braille spinner generik, OpenCode memakai karakter **Unicode Legacy Computing Octants/Sextants** (`U+1CD00+`) dalam satu sel (`1×1`) dengan **adaptive pacing** yang otomatis melambat setelah 30 detik agar tidak melelahkan mata saat LLM berpikir lama.
5. **Dual-Frontend & Graceful Degradation** — Mendukung Fullscreen Alt-Screen TUI, Mini Split-Footer yang menjaga *native scrollback* terminal, serta mode `mono` pure-ASCII untuk lingkungan tanpa dukungan Unicode/warna.

---

## 1. Arsitektur Rendering & 3 Mode Frontend

```text
┌────────────────────────────────────────────────────────────────────────────┐
│            AGY CLI New Skin — OpenCode-Style TUI (agy-tui)                 │
├──────────────────────────────┬──────────────────────────┬──────────────────┤
│  1. Fullscreen Alt-Screen    │  2. Mini Split-Footer    │  3. Mono ASCII   │
│  (chunk-kd7kaknr/pzqk7gsr)   │  (chunk-rajqhhqx/p5fxw8) │  (chunk-mkbv2mrg)│
│  • Alt screen buffer         │  • Native scrollback     │  • 7-bit ASCII   │
│  • Yoga Flexbox + 9 Slots    │  • screenMode:           │  • +-| borders   │
│  • Dialog/Toast/Popover      │    "split-footer"        │  • [A] logo      │
│  • Sidebar / Panel / Term    │  • footerHeight: 4       │  • No color/anim │
├──────────────────────────────┴──────────────────────────┴──────────────────┤
│      UI Stack Aktif: Ink v8 (React 19 + Yoga Flexbox) on Node.js v24       │
│      Visual Baseline: OpenTUI (@opentui/core + @opentui/solid)             │
├────────────────────────────────────────────────────────────────────────────┤
│  Backend Bridge (agy-bridge.ts) -> agy.exe v1.6.4                          │
│  • Primary: agy acp --stdio (JSON-RPC 2.0)                                 │
│  • Fallback: agy -p --input-format stream-json --output-format stream-json │
└────────────────────────────────────────────────────────────────────────────┘
```

### 1.1 Konfigurasi 3 Mode Frontend

| Mode | Trigger / Konfigurasi | Perilaku Terminal |
| --- | --- | --- |
| **Fullscreen TUI** | Default (`agy-tui`) | Masuk *alt-screen*, mouse & keyboard full capture, mendukung 9 **UI Plugin Slots**, split diff, sidebar (`agy usage`, `agy mcp`, `agy agentview`), modal dialog, toast, dan shimmer framebuffer. |
| **Mini Split-Footer** | `agy-tui --mini` | `screenMode: "split-footer"`, `footerHeight: 4`, `externalOutputMode: "capture-stdout"`, `consoleMode: "disabled"`, `clearOnShutdown: false`. Output stream dicetak ke scrollback asli terminal; area composer terkunci 4 baris di bawah. |
| **Mono Pure-ASCII** | `agy-tui --mono` / fallback non-Unicode | Memasang *interceptor* pada node teks, tabel, dan *framebuffer snapshot* untuk mentransliterasi semua karakter non-ASCII (`> 0x7E`), mengganti border ke `+-|`, menampilkan logo `[A]`, dan menggunakan palet hitam-putih `defaultForeground` / `defaultBackground`. |

### 1.2 Daftar 9 UI Plugin Slots (Fullscreen TUI)

Diekstrak langsung dari `chunk-kd7kaknr.js` dan `chunk-pzqk7gsr.js`:

1. `app` — Root application shell wrapper.
2. `home.footer` — Footer di bagian bawah Home Screen.
3. `prompt.footer` — Baris footer penuh di bawah kotak prompt.
4. `prompt.footer.status` — Area kiri status di dalam footer prompt.
5. `prompt.footer.file` — Indikator file aktif di kanan footer prompt.
6. `session.composer.top` — Area tepat di atas composer di Session Screen.
7. `session.panel` — Panel kanan kustom pada Session Screen.
8. `sidebar.content` — Konten utama di dalam sidebar sesi.
9. `sidebar.footer` — Footer tetap di bagian bawah sidebar.

### 1.3 Kode Referensi: Renderer Config & Mono Pure-ASCII Sanitizer (`frontend-modes.ts`)

```ts
// frontend-modes.ts
// Rekonstruksi akurat dari chunk-rajqhhqx.js & chunk-mkbv2mrg.js

export type ScreenMode = "alt-screen" | "split-footer" | "main-screen";

export interface RendererBootstrapConfig {
  screenMode: ScreenMode;
  footerHeight?: number;
  externalOutputMode?: "capture-stdout" | "passthrough";
  consoleMode?: "enabled" | "disabled";
  clearOnShutdown: boolean;
  mono: boolean;
}

export const FULLSCREEN_RENDERER_CONFIG: RendererBootstrapConfig = {
  screenMode: "alt-screen",
  clearOnShutdown: true,
  mono: false,
};

export const MINI_SPLIT_FOOTER_CONFIG: RendererBootstrapConfig = {
  screenMode: "split-footer",
  footerHeight: 4, // var De = 4 di chunk-rajqhhqx.js
  externalOutputMode: "capture-stdout",
  consoleMode: "disabled",
  clearOnShutdown: false,
  mono: false,
};

/** Border karakter pure-ASCII dari chunk-mkbv2mrg.js (var A) */
export const ASCII_BORDER_CHARS = {
  topLeft: "+",
  topRight: "+",
  bottomLeft: "+",
  bottomRight: "+",
  horizontal: "-",
  vertical: "|",
  topT: "+",
  bottomT: "+",
  leftT: "+",
  rightT: "+",
  cross: "+",
} as const;

/** Tabel transliterasi simbol prefix & tipografi Unicode -> 7-bit ASCII (var R & O) */
const PREFIX_ASCII_MAP: Record<number, string> = {
  0x2192: "->", // →
  0x2190: "<-", // ←
  0x2731: "*",  // ✱
  0x2699: "*",  // ⚙
  0x2716: "!",  // ✖
  0x2717: "!",  // ✗
  0x25c8: "*",  // ◈
  0x25c9: "*",  // ◉
  0x27f3: "*",  // ⟳
};

const GENERAL_ASCII_MAP: Record<number, string> = {
  ...PREFIX_ASCII_MAP,
  0x00a0: " ",    // NBSP
  0x00b7: "-",    // ·
  0x2010: "-",    // ‐
  0x2011: "-",    // ‑
  0x2012: "-",    // ‒
  0x2013: "-",    // –
  0x2014: "--",   // —
  0x2018: "'",    // ‘
  0x2019: "'",    // ’
  0x201c: '"',    // “
  0x201d: '"',    // ”
  0x2022: "*",    // •
  0x2026: "...",  // …
  0x2191: "up",   // ↑
  0x2193: "down", // ↓
  0x2610: "[ ]",  // ☐
  0x2611: "[x]",  // ☑
  0x2500: "-",    // ─
  0x2502: "|",    // │
  0x2503: "|",    // ┃
};

/** Sanitasi string arbitrer agar aman di mode mono 7-bit ASCII */
export function monoSanitize(input: string): string {
  return input.replace(/[^\t\n\x20-\x7e]/gu, (ch) => {
    const cp = ch.codePointAt(0);
    return (cp !== undefined ? GENERAL_ASCII_MAP[cp] : undefined) ?? "?";
  });
}

/** Format judul/metadata header Mini CLI yang adaptif terhadap lebar terminal (P4 di chunk-mkbv2mrg.js) */
export function formatMiniHeader(opts: {
  width: number;
  brand?: string;
  version?: string;
  detail?: string;
  mono?: boolean;
}): { label: string; metadata: string } {
  const brand = opts.brand ?? "agy mini";
  const detail = opts.detail ?? "";
  const parts = detail.split(/[/\\]/).filter(Boolean);
  const tail = parts.at(-1) ?? detail;
  const sep = opts.mono ? " - " : " \u00b7 ";
  const ellipsis = opts.mono ? "..." : "\u2026";
  const slash = detail.includes("\\") ? "\\" : "/";

  const shortenedPaths = parts
    .slice(1)
    .map((_, idx) => `${ellipsis}${slash}${parts.slice(idx + 1).join(slash)}`)
    .reverse()
    .filter((p) => p.length < detail.length);

  let state = {
    label: brand.slice(0, Math.max(0, opts.width)),
    version: "",
    path: "",
    metadata: "",
  };

  const candidates: Array<Partial<typeof state>> = [
    { label: `${opts.mono ? "[A]" : "\u25aa"} ${brand}` },
    ...(tail ? [{ path: tail }] : []),
    ...(opts.version ? [{ version: opts.version }] : []),
    ...shortenedPaths.concat(detail ? [detail] : []).map((path) => ({ path })),
  ];

  for (const patch of candidates) {
    const next = { ...state, ...patch };
    const metadata =
      (next.version ? ` v${next.version}` : "") + (next.path ? `${sep}${next.path}` : "");
    if (next.label.length + metadata.length > opts.width) break;
    state = { ...next, metadata };
  }

  return { label: state.label, metadata: state.metadata };
}
```

### 1.4 Integrasi Backend AGY CLI (`agy-bridge.ts`)

Karena `agy.exe` (`v1.6.4`) adalah binary Go yang menyediakan protokol programmatic resmi, skin OpenCode-style dipasang secara **non-invasif** sebagai wrapper TUI di atas *transport* resmi AGY — tanpa memodifikasi atau mem-patch `agy.exe`.

| Fitur / Perintah `agy.exe` v1.6.4 | Pemetaan Komponen Visual (OpenCode-Style) | Token / Aksen |
| --- | --- | --- |
| `agy acp --stdio` | Transport sesi utama (JSON-RPC 2.0 bidirectional over stdio) | Indikator koneksi `✓` / `↻` / `×` |
| `agy -p --input-format stream-json --output-format stream-json` | Transport fallback NDJSON streaming per giliran | `text_delta`, `reasoning_delta`, `tool_diff` |
| `--mode auto \| plan \| accept-edits` | Garis aksen kiri `┃` pada Prompt Box & badge footer | `auto`: `blue`, `plan`: `purple`, `accept-edits`: `green` |
| `--effort none \| low \| medium \| high \| xhigh \| max` | Suffix metadata di `prompt.footer` & selector dialog | `text.muted` |
| `agy models` / `agy agents` | Modal Dialog selector (`zIndex: 3000`, `width: 60`) | `@dialog` surface |
| `agy conversations` / `-r` / `-c` | Command palette & session switcher | `background.raised.base` |
| `agy usage` | Widget kuota & *Braille sparkline* di `sidebar.content` | `hue.accent.400` |
| `agy mcp` / `agy plugin` | Status server & tool di `sidebar.content` / `home.footer` | `success` / `warning` / `error` |
| `agy agentview` | Multi-conversation overview panel (`session.panel` / Right Pane) | `PANEL_INLINE_THRESHOLD = 108` |
| `--sandbox` / `--dangerously-skip-permissions` | Badge peringatan di `prompt.footer.status` | `sandbox`: `orange`, `unsafe`: `red` |

```ts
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

export type AgyUiEvent =
  | { type: "text_delta"; text: string }
  | { type: "reasoning_delta"; text: string }
  | { type: "tool_start"; tool: string; target?: string }
  | { type: "tool_diff"; path: string; diff: string }
  | { type: "permission_request"; id: string; summary: string }
  | { type: "usage_update"; inputTokens?: number; outputTokens?: number }
  | { type: "turn_done" }
  | { type: "error"; message: string };

/** Parser defensif untuk baris NDJSON dari output stream-json AGY */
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
```

---

## 2. Sistem Warna, Design Tokens & Color Math

### 2.1 Tema Default `agy-opencode` (Alias `opencode` v2) — Skala 9-Step Hue (`100`–`900`)

Tema default **AGY CLI New Skin** adalah `agy-opencode` (alias `opencode`), yang mengadopsi palet eksak 9-step (`100`–`900`) dari `opencode` v2 (`zr`) tanpa mengubah satu pun nilai hex agar tampilan AGY CLI identik secara visual dengan OpenCode. Pada **Dark Mode**, `100` adalah paling terang dan `900` adalah paling gelap (`#080808`). Pada **Light Mode**, arahnya terbalik: `100` paling gelap (`#101010`) dan `900` paling terang (`#ffffff`).

#### Dark Mode (`agy-opencode` / `opencode` v2 — `zr.dark.hue`)

| Step | `gray` (`neutral`) | `blue` (`accent` / `interactive`) | `orange` | `purple` | `red` | `green` |
| --- | --- | --- | --- | --- | --- | --- |
| **100** | `#ffffff` | `#f1f4ff` | `#f6f0eb` | `#f7f2ff` | `#fff2f2` | `#f1f1f1` |
| **200** | `#b0b0b0` | `#93a2b7` | `#b09c8d` | `#af9eba` | `#b09492` | `#c5cfc5` |
| **300** | `#808080` | `#6d7a8d` | `#807770` | `#7d7492` | `#90706f` | `#8f9c8f` |
| **400** | `#444444` | `#7699fe` | `#ecb081` | `#a383e2` | `#ef6c6c` | `#9ee77a` |
| **500** | `#303030` | `#426097` | `#896b50` | `#685588` | `#90494a` | `#499049` |
| **600** | `#202020` | `#23344b` | `#42372c` | `#3b3347` | `#4a2e2e` | `#2c422c` |
| **700** | `#141414` | `#162333` | `#2c241d` | `#241e2c` | `#2e1f1f` | `#1f2e1f` |
| **800** | `#101010` | `#0d1621` | `#1b1612` | `#130f18` | `#1a1313` | `#131a13` |
| **900** | `#080808` | `#050a12` | `#0d0907` | `#0c080e` | `#0d0909` | `#090d09` |

#### Light Mode (`opencode` v2 — `zr.light.hue`)

| Step | `gray` (`neutral`) | `blue` (`accent` / `interactive`) | `orange` | `purple` | `red` | `green` |
| --- | --- | --- | --- | --- | --- | --- |
| **100** | `#101010` | `#1b1f2e` | `#2e241b` | `#231b2e` | `#2e1b1b` | `#1b2e1b` |
| **200** | `#505050` | `#6e7380` | `#7d7670` | `#74707c` | `#7e6d6d` | `#6d7e6d` |
| **300** | `#808080` | `#9ba1b2` | `#afa49d` | `#a29dae` | `#b09999` | `#99b099` |
| **400** | `#b5b5b5` | `#6c8ffe` | `#c4713a` | `#9d78df` | `#ec6262` | `#62ec62` |
| **500** | `#e6e6e6` | `#b9c9f5` | `#e8c7ad` | `#cdbee7` | `#eab8b8` | `#b8eab8` |
| **600** | `#eeeeee` | `#d3ddf8` | `#f0dcce` | `#e8e0f8` | `#fbdada` | `#dafbda` |
| **700** | `#f2f2f2` | `#eaf0ff` | `#fcf2ea` | `#f0ebfa` | `#fdeaea` | `#eafdea` |
| **800** | `#fafafa` | `#f4f7ff` | `#fdf8f4` | `#f8f5fc` | `#fff6f6` | `#f6fff6` |
| **900** | `#ffffff` | `#fbfcff` | `#fefdfb` | `#fcfbfe` | `#fffbfb` | `#fbfffb` |

### 2.2 Semantic Token Architecture & Surface Elevation

| Kategori | Token | Referensi Default (`base`) | Resolved Dark | Resolved Light |
| --- | --- | --- | --- | --- |
| **Canvas & Elevation** | `background.base` | `$hue.neutral.900` | `#080808` | `#ffffff` |
| | `background.raised.base` | `$hue.neutral.700` | `#141414` | `#f2f2f2` |
| | `background.raised.high` | `$hue.neutral.600` | `#202020` | `#eeeeee` |
| | `background.raised.max` | `$hue.neutral.500` | `#303030` | `#e6e6e6` |
| **Typography** | `text.base` | `$hue.neutral.100` | `#ffffff` | `#101010` |
| | `text.muted` | `$hue.neutral.300` | `#808080` | `#808080` |
| | `text.faint` | fallback `$text.muted` | `#808080` | `#808080` |
| **Interactive Action** | `background.action.primary.base` | `transparent` | `transparent` | `transparent` |
| | `background.action.primary.$hovered` | `$hue.neutral.700` | `#141414` | `#f2f2f2` |
| | `background.action.primary.$focused` | `$hue.interactive.600` | `#23344b` | `#d3ddf8` |
| | `text.action.primary.$selected` | `$hue.interactive.400` | `#7699fe` | `#6c8ffe` |
| | `background.action.destructive.base` | `$hue.red.400` | `#ef6c6c` | `#ec6262` |
| **Feedback** | `text.feedback.error.base` | `$hue.red.400` | `#ef6c6c` | `#ec6262` |
| | `text.feedback.warning.base` | `#f5a742` / `#d68c27` | `#f5a742` | `#d68c27` |
| | `text.feedback.success.base` | `$hue.green.400` | `#9ee77a` | `#62ec62` |
| | `text.feedback.info.base` | `$hue.blue.400` | `#7699fe` | `#6c8ffe` |
| **Chrome** | `border.base` | `#484848` / `#b8b8b8` | `#484848` | `#b8b8b8` |
| | `scrollbar.base` | `#606060` / `#a0a0a0` | `#606060` | `#a0a0a0` |
| **Diff** | `diff.text.{added,removed,context}` | literal | `#4fd6be` / `#c53b53` / `#828bb8` | `#1e725c` / `#c53b53` / `#7086b5` |
| | `diff.background.{added,removed}` | literal | `#20303b` / `#37222c` | `#d5e5d5` / `#f7d8db` |
| | `diff.highlight.{added,removed}` | literal | `#b8db87` / `#e26a75` | `#4db380` / `#f52a65` |
| **Surface Override** | `@dialog.background.base` | `$background.raised.base` (dark) / `$hue.neutral.800` (light) | `#141414` | `#fafafa` |
| | `@dialog.action.primary.$hovered` | `$background.raised.max` (dark) / `$hue.neutral.600` (light) | `#303030` | `#eeeeee` |
| | `@dialog.@footer.text.muted` | `$hue.neutral.200` | `#b0b0b0` | `#505050` |

### 2.3 Katalog 35 Built-in Themes (`Pe` + Default + Adaptive)

Tema default AGY CLI adalah `agy-opencode` (alias `opencode`, dengan palet identik 1:1 terhadap `opencode` v2). Katalog menyediakan `32` tema preset di `Pe` ditambah `opencode`, `opencode-classic`, dan `system` (adaptif dari palet OSC terminal) — total **35 built-in themes**:
`opencode` (`agy-opencode`), `opencode-classic`, `system`, `aura`, `ayu`, `catppuccin`, `catppuccin-frappe`, `catppuccin-macchiato`, `cobalt2`, `cursor`, `dracula`, `everforest`, `flexoki`, `github`, `gruvbox`, `kanagawa`, `material`, `matrix`, `mercury`, `monokai`, `nightowl`, `nord`, `one-dark`, `osaka-jade`, `orng`, `lucent-orng`, `palenight`, `rosepine`, `solarized`, `synthwave84`, `tokyonight`, `vesper`, `vercel`, `zenburn`, `carbonfox`.

### 2.4 Kode Referensi: Design Tokens & Resolver (`tokens.ts`)

```ts
// tokens.ts
// Tema default AGY CLI `agy-opencode` — palet eksak opencode v2 (zr di chunk-w5trv8p5.js)
// + $ref & @dialog surface resolver

export type HueStep = "100" | "200" | "300" | "400" | "500" | "600" | "700" | "800" | "900";
export type HueScale = Record<HueStep, string>;
export type ThemeMode = "dark" | "light";

export interface HueMap {
  gray: HueScale;
  blue: HueScale;
  orange: HueScale;
  purple: HueScale;
  red: HueScale;
  green: HueScale;
  accent: string;      // e.g. "$hue.blue"
  interactive: string; // e.g. "$hue.blue"
  neutral: string;     // e.g. "$hue.gray"
  [key: string]: HueScale | string;
}

export interface InteractiveToken {
  base: string;
  $hovered?: string;
  $focused?: string;
  $pressed?: string;
  $selected?: string;
  $disabled?: string;
}

export const AGY_OPENCODE_THEME = {
  $schema: "https://opencode.ai/theme.json",
  base: {
    categorical: ["blue", "purple", "green", "orange", "red"] as const,
    text: {
      base: "$hue.neutral.100",
      muted: "$hue.neutral.300",
      // Catatan: `text.faint` tidak didefinisikan langsung di `zr.base.text`;
      // resolver otomatis menjatuhkannya ke `text.muted` bila tema tidak menyetelnya.
      action: {
        primary: {
          base: "$text.base",
          $disabled: "$text.muted",
          $focused: "$text.base",
          $selected: "$hue.interactive.400",
        },
        secondary: {
          base: "$text.muted",
          $hovered: "$text.base",
          $focused: "$hue.interactive.200",
        },
        destructive: {
          base: "$hue.neutral.900",
          $disabled: "$text.muted",
        },
      },
      formfield: {
        base: "$text.base",
        $hovered: "$hue.interactive.400",
        $focused: "$hue.interactive.400",
        $pressed: "$hue.interactive.400",
        $disabled: "$text.muted",
        $selected: "$hue.interactive.400",
      },
      feedback: {
        error: { base: "$hue.red.400" },
        warning: { base: "#f5a742" },
        success: { base: "$hue.green.400" },
        info: { base: "$hue.blue.400" },
      },
    },
    background: {
      base: "$hue.neutral.900",
      raised: {
        base: "$hue.neutral.700",
        high: "$hue.neutral.600",
        max: "$hue.neutral.500",
      },
      action: {
        primary: {
          base: "transparent",
          $hovered: "$hue.neutral.700",
          $focused: "$hue.interactive.600",
          $selected: "transparent",
        },
        secondary: { base: "transparent" },
        destructive: { base: "$hue.red.400" },
      },
      formfield: { base: "$background.base" },
      feedback: {
        error: { base: "$background.base" },
        warning: { base: "$background.base" },
        success: { base: "$background.base" },
        info: { base: "$background.base" },
      },
    },
    border: { base: "#484848" },
    scrollbar: { base: "#606060" },
    diff: {
      text: { added: "#4fd6be", removed: "#c53b53", context: "#828bb8", hunkHeader: "#828bb8" },
      background: { added: "#20303b", removed: "#37222c", context: "$hue.neutral.700" },
      highlight: { added: "#b8db87", removed: "#e26a75" },
      lineNumber: { text: "#8f8f8f", background: { added: "#1b2b34", removed: "#2d1f26" } },
    },
    syntax: {
      comment: "#808080",
      keyword: "#9d7cd8",
      function: "#fab283",
      variable: "#e06c75",
      string: "#7fd88f",
      number: "#f5a742",
      type: "#e5c07b",
      operator: "#56b6c2",
      punctuation: "#eeeeee",
    },
    markdown: {
      text: "#eeeeee",
      heading: "#9d7cd8",
      link: "#fab283",
      linkText: "#56b6c2",
      code: "#7fd88f",
      blockQuote: "#e5c07b",
      emphasis: "#e5c07b",
      strong: "#f5a742",
      horizontalRule: "#808080",
      listItem: "#fab283",
      listEnumeration: "#56b6c2",
      image: "#fab283",
      imageText: "#56b6c2",
      codeBlock: "#eeeeee",
    },
    "@dialog": {
      background: {
        base: "$background.raised.base",
        action: {
          primary: { $hovered: "$background.raised.max" },
          secondary: { $hovered: "$background.raised.max" },
        },
      },
      "@footer": {
        text: { muted: "$hue.neutral.200" },
      },
    },
  },
  dark: {
    hue: {
      gray: { "100": "#ffffff", "200": "#b0b0b0", "300": "#808080", "400": "#444444", "500": "#303030", "600": "#202020", "700": "#141414", "800": "#101010", "900": "#080808" },
      blue: { "100": "#f1f4ff", "200": "#93a2b7", "300": "#6d7a8d", "400": "#7699fe", "500": "#426097", "600": "#23344b", "700": "#162333", "800": "#0d1621", "900": "#050a12" },
      orange: { "100": "#f6f0eb", "200": "#b09c8d", "300": "#807770", "400": "#ecb081", "500": "#896b50", "600": "#42372c", "700": "#2c241d", "800": "#1b1612", "900": "#0d0907" },
      purple: { "100": "#f7f2ff", "200": "#af9eba", "300": "#7d7492", "400": "#a383e2", "500": "#685588", "600": "#3b3347", "700": "#241e2c", "800": "#130f18", "900": "#0c080e" },
      red: { "100": "#fff2f2", "200": "#b09492", "300": "#90706f", "400": "#ef6c6c", "500": "#90494a", "600": "#4a2e2e", "700": "#2e1f1f", "800": "#1a1313", "900": "#0d0909" },
      green: { "100": "#f1f1f1", "200": "#c5cfc5", "300": "#8f9c8f", "400": "#9ee77a", "500": "#499049", "600": "#2c422c", "700": "#1f2e1f", "800": "#131a13", "900": "#090d09" },
      accent: "$hue.blue",
      interactive: "$hue.blue",
      neutral: "$hue.gray",
    } as HueMap,
  },
  light: {
    hue: {
      gray: { "100": "#101010", "200": "#505050", "300": "#808080", "400": "#b5b5b5", "500": "#e6e6e6", "600": "#eeeeee", "700": "#f2f2f2", "800": "#fafafa", "900": "#ffffff" },
      blue: { "100": "#1b1f2e", "200": "#6e7380", "300": "#9ba1b2", "400": "#6c8ffe", "500": "#b9c9f5", "600": "#d3ddf8", "700": "#eaf0ff", "800": "#f4f7ff", "900": "#fbfcff" },
      orange: { "100": "#2e241b", "200": "#7d7670", "300": "#afa49d", "400": "#c4713a", "500": "#e8c7ad", "600": "#f0dcce", "700": "#fcf2ea", "800": "#fdf8f4", "900": "#fefdfb" },
      purple: { "100": "#231b2e", "200": "#74707c", "300": "#a29dae", "400": "#9d78df", "500": "#cdbee7", "600": "#e8e0f8", "700": "#f0ebfa", "800": "#f8f5fc", "900": "#fcfbfe" },
      red: { "100": "#2e1b1b", "200": "#7e6d6d", "300": "#b09999", "400": "#ec6262", "500": "#eab8b8", "600": "#fbdada", "700": "#fdeaea", "800": "#fff6f6", "900": "#fffbfb" },
      green: { "100": "#1b2e1b", "200": "#6d7e6d", "300": "#99b099", "400": "#62ec62", "500": "#b8eab8", "600": "#dafbda", "700": "#eafdea", "800": "#f6fff6", "900": "#fbfffb" },
      accent: "$hue.blue",
      interactive: "$hue.blue",
      neutral: "$hue.gray",
    } as HueMap,
    text: { feedback: { warning: { base: "#d68c27" } } },
    border: { base: "#b8b8b8" },
    scrollbar: { base: "#a0a0a0" },
    diff: {
      text: { added: "#1e725c", removed: "#c53b53", context: "#7086b5", hunkHeader: "#7086b5" },
      background: { added: "#d5e5d5", removed: "#f7d8db", context: "$hue.neutral.700" },
      highlight: { added: "#4db380", removed: "#f52a65" },
      lineNumber: { text: "#595959", background: { added: "#c5d5c5", removed: "#e7c8cb" } },
    },
    syntax: {
      comment: "#8a8a8a",
      keyword: "#d68c27",
      function: "#3b7dd8",
      variable: "#d1383d",
      string: "#3d9a57",
      number: "#d68c27",
      type: "#b0851f",
      operator: "#318795",
      punctuation: "#1a1a1a",
    },
    markdown: {
      text: "#1a1a1a",
      heading: "#d68c27",
      link: "#3b7dd8",
      linkText: "#318795",
      code: "#3d9a57",
      blockQuote: "#b0851f",
      emphasis: "#b0851f",
      strong: "#d68c27",
      horizontalRule: "#8a8a8a",
      listItem: "#3b7dd8",
      listEnumeration: "#318795",
      image: "#3b7dd8",
      imageText: "#318795",
      codeBlock: "#1a1a1a",
    },
    "@dialog": {
      background: {
        base: "$hue.neutral.800",
        raised: { high: "$hue.neutral.700" },
        action: {
          primary: { $hovered: "$hue.neutral.600" },
          secondary: { $hovered: "$hue.neutral.600" },
        },
      },
    },
  },
} as const;

type PlainObject = Record<string, unknown>;
const isPlainObject = (v: unknown): v is PlainObject =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function deepMerge(target: PlainObject, source: PlainObject): PlainObject {
  const out: PlainObject = { ...target };
  for (const [k, v] of Object.entries(source)) {
    if (v === undefined) continue;
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? deepMerge(out[k] as PlainObject, v) : v;
  }
  return out;
}

function getByPath(root: PlainObject, path: string[], seen = new Set<string>()): unknown {
  let cur: unknown = root;
  for (const seg of path) {
    if (!isPlainObject(cur)) return undefined;
    cur = cur[seg];
    // Ikuti alias hue seperti accent: "$hue.blue" dengan proteksi cycle
    if (typeof cur === "string" && cur.startsWith("$hue.")) {
      if (seen.has(cur)) {
        throw new Error(`Circular hue alias: ${[...seen, cur].join(" -> ")}`);
      }
      const nextSeen = new Set(seen);
      nextSeen.add(cur);
      cur = getByPath(root, cur.slice(1).split("."), nextSeen);
    }
  }
  return cur;
}

/** Alias kompatibilitas mundur terhadap baseline OpenCode v2 */
export const OPENCODE_THEME_V2 = AGY_OPENCODE_THEME;

/** Resolve seluruh token $ref (termasuk surface override @dialog, @dialog.@footer, & custom override) */
export function resolveTheme(
  mode: ThemeMode,
  surface: "root" | "dialog" | "dialog.footer" = "root",
  customOverride?: PlainObject,
): Record<string, any> {
  const modeOverride = mode === "light" ? AGY_OPENCODE_THEME.light : AGY_OPENCODE_THEME.dark;
  let merged = deepMerge(AGY_OPENCODE_THEME.base as unknown as PlainObject, modeOverride as unknown as PlainObject);

  if (customOverride) {
    const customMode = customOverride[mode];
    const { dark: _d, light: _l, base: customBase, ...topLevel } = customOverride;
    if (isPlainObject(customBase)) merged = deepMerge(merged, customBase);
    merged = deepMerge(merged, topLevel);
    if (isPlainObject(customMode)) merged = deepMerge(merged, customMode);
  }

  if (surface === "dialog" || surface === "dialog.footer") {
    const dialogOverride = merged["@dialog"];
    if (isPlainObject(dialogOverride)) {
      const { "@footer": footerOverride, ...dialogTokens } = dialogOverride;
      merged = deepMerge(merged, dialogTokens);
      if (surface === "dialog.footer" && isPlainObject(footerOverride)) {
        merged = deepMerge(merged, footerOverride);
      }
    }
  }

  const resolveValue = (val: unknown, stack: string[] = []): unknown => {
    if (typeof val === "string" && val.startsWith("$")) {
      if (stack.includes(val)) {
        throw new Error(`Circular token reference: ${[...stack, val].join(" -> ")}`);
      }
      const target = getByPath(merged, val.slice(1).split("."));
      if (target === undefined) throw new Error(`Unresolved token reference: ${val}`);
      return resolveValue(target, [...stack, val]);
    }
    if (Array.isArray(val)) return val.map((item) => resolveValue(item, stack));
    if (isPlainObject(val)) {
      const out: PlainObject = {};
      for (const [k, v] of Object.entries(val)) {
        if (k.startsWith("@")) continue;
        out[k] = resolveValue(v, stack);
      }
      return out;
    }
    return val;
  };

  const resolved = resolveValue(merged) as Record<string, any>;
  if (isPlainObject(resolved.text) && resolved.text.faint === undefined) {
    resolved.text.faint = resolved.text.muted;
  }
  return resolved;
}
```

### 2.5 Kode Referensi: Color Math Engine — OKLCH, WCAG 2.1, OKLab 256-Color Quantizer & System Theme (`color-engine.ts`)

```ts
// color-engine.ts
// Rekonstruksi eksak dari chunk-w5trv8p5.js (Fk, Se, ht, H, QJ, Co, kk, xa, Ba, Hz)
// & chunk-a906gnkh.js (C, g)

export interface RGB {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
}

export interface OKLCH {
  l: number;
  c: number;
  h: number; // degrees 0..360
}

export interface OKLab {
  l: number;
  a: number;
  b: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const wrapHue = (h: number) => ((h % 360) + 360) % 360;

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace(/^#/, "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = Number.parseInt(full.slice(0, 6), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const ch = (v: number) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0");
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearToSrgb = (c: number) =>
  c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;

/** sRGB -> OKLab (C di chunk-a906gnkh.js) */
export function rgbToOklab(rgb: RGB): OKLab {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

/** sRGB -> OKLCH (Fk di chunk-w5trv8p5.js) */
export function rgbToOklch(rgb: RGB): OKLCH {
  const { l, a, b } = rgbToOklab(rgb);
  const c = Math.sqrt(a * a + b * b);
  const h = (Math.atan2(b, a) * 180) / Math.PI;
  return { l, c, h: h < 0 ? h + 360 : h };
}

/** OKLCH -> sRGB (Se di chunk-w5trv8p5.js) */
export function oklchToRgb({ l, c, h }: OKLCH): RGB {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;
  return {
    r: linearToSrgb(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
    g: linearToSrgb(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
    b: linearToSrgb(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3),
  };
}

/** 24-step iterative chroma decay gamut clamping ke sRGB [0,1] (ht di chunk-w5trv8p5.js) */
export function clampOklchGamut(color: OKLCH): OKLCH {
  const base: OKLCH = { l: clamp(color.l, 0, 1), c: Math.max(0, color.c), h: wrapHue(color.h) };
  const inGamut = (rgb: RGB) =>
    rgb.r >= 0 && rgb.r <= 1 && rgb.g >= 0 && rgb.g <= 1 && rgb.b >= 0 && rgb.b <= 1;

  if (inGamut(oklchToRgb(base))) return base;
  for (let step = 1; step <= 24; step++) {
    const candidate = { ...base, c: base.c * Math.pow(0.9, step) };
    if (inGamut(oklchToRgb(candidate))) return candidate;
  }
  return { ...base, c: 0 };
}

/** WCAG 2.1 contrast ratio (H di chunk-w5trv8p5.js) */
export function wcagContrast(a: RGB, b: RGB): number {
  const relLum = (c: RGB) =>
    0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b);
  const [hi, lo] = [relLum(a), relLum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Alpha-blend dua warna sRGB (Co di chunk-w5trv8p5.js) */
export function blendRgb(bg: RGB, fg: RGB, alpha: number): RGB {
  return {
    r: bg.r + (fg.r - bg.r) * alpha,
    g: bg.g + (fg.g - bg.g) * alpha,
    b: bg.b + (fg.b - bg.b) * alpha,
  };
}

/** Deteksi dark/light otomatis dari defaultBackground terminal (kk di chunk-w5trv8p5.js) */
export function detectThemeMode(defaultBackgroundHex: string): "light" | "dark" {
  const { r, g, b } = hexToRgb(defaultBackgroundHex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.5 ? "light" : "dark";
}

/** Generator warna standar xterm 256-color palette (QJ di chunk-w5trv8p5.js) */
export function xterm256Color(index: number): RGB {
  if (index < 16) {
    const ansi16 = [
      "#000000", "#800000", "#008000", "#808000", "#000080", "#800080", "#008080", "#c0c0c0",
      "#808080", "#ff0000", "#00ff00", "#ffff00", "#0000ff", "#ff00ff", "#00ffff", "#ffffff",
    ];
    return hexToRgb(ansi16[index] ?? "#000000");
  }
  if (index < 232) {
    const n = index - 16;
    const b = n % 6;
    const g = Math.floor(n / 6) % 6;
    const r = Math.floor(n / 36);
    const scale = (v: number) => (v === 0 ? 0 : (v * 40 + 55) / 255);
    return { r: scale(r), g: scale(g), b: scale(b) };
  }
  if (index < 256) {
    const gray = ((index - 232) * 10 + 8) / 255;
    return { r: gray, g: gray, b: gray };
  }
  return { r: 0, g: 0, b: 0 };
}

/** Kuantisasi warna RGB ke indeks palet 256 terdekat di ruang OKLab (g di chunk-a906gnkh.js) */
export function quantizeTo256Palette(target: RGB, palette?: RGB[]): { index: number; rgb: RGB } {
  const pal = palette ?? Array.from({ length: 256 }, (_, i) => xterm256Color(i));
  const o = rgbToOklab(target);
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;

  for (let i = 0; i < pal.length; i++) {
    const p = rgbToOklab(pal[i]);
    const dl = p.l - o.l;
    const da = p.a - o.a;
    const db = p.b - o.b;
    // Pembobotan 2x pada lightness (L) menjaga kontras teks lebih akurat di terminal
    const dist = dl * dl * 2 + da * da + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return { index: bestIdx, rgb: pal[bestIdx] };
}

/** Generator 12-step neutral surface ramp untuk tema `system` (xa di chunk-w5trv8p5.js) */
export function generateSystemNeutralRamp(bg: RGB, isDark: boolean): Record<number, RGB> {
  const ramp: Record<number, RGB> = {};
  const r = bg.r * 255;
  const g = bg.g * 255;
  const b = bg.b * 255;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  for (let step = 1; step <= 12; step++) {
    const f = step / 12;
    if (isDark && lum < 10) {
      const m = Math.floor(f * 0.4 * 255) / 255;
      ramp[step] = { r: m, g: m, b: m };
      continue;
    }
    if (!isDark && lum > 245) {
      const m = Math.floor(255 - f * 0.4 * 255) / 255;
      ramp[step] = { r: m, g: m, b: m };
      continue;
    }
    // Lindungi terhadap pembagian dengan nol jika bg hitam murni (#000000) pada mode light
    if (lum < 1e-6) {
      ramp[step] = { r: 0, g: 0, b: 0 };
      continue;
    }
    const ratio = (isDark ? lum + (255 - lum) * f * 0.4 : lum * (1 - f * 0.4)) / lum;
    ramp[step] = {
      r: Math.floor(clamp(r * ratio, 0, 255)) / 255,
      g: Math.floor(clamp(g * ratio, 0, 255)) / 255,
      b: Math.floor(clamp(b * ratio, 0, 255)) / 255,
    };
  }
  return ramp;
}
```

---

## 3. Signature Visual Primitives

### 3.1 `SplitBorder` (`Za`) & Empty Border (`_E`)

Diekstrak langsung dari `chunk-ye2qt5ns.js` (`@105001`):
- `_E` (Empty Border): Semua sudut dan garis kosong kecuali `horizontal: " "` (1 spasi sebagai spacer).
- `Za` (`SplitBorder`): `border: ["left", "right"]` dengan `vertical: "┃"` (`U+2503`, Heavy Vertical). Ini adalah identitas visual utama kotak prompt, callout, dan kartu tool di OpenCode.

### 3.2 Half-Block Optical Padding (`▀`, `▄`, `╹`)

Pada terminal monospace, 1 baris penuh untuk padding atas/bawah sering membuat kotak input terlihat terlalu tinggi dan renggang. OpenCode (`chunk-kd7kaknr.js` `@149288`) menggunakan teknik **half-block optical padding**:
- Baris bawah kotak prompt mengganti `bottomLeft` dari `┃` menjadi `╹` (`U+2579`, Box Drawings Heavy Up) sehingga aksen kiri berakhir tepat di tengah tinggi sel.
- Strip penutup bawah menggambar `▀` (`U+2580`, Upper Half Block) dengan `fg = surfaceBg` di atas latar kanvas `bg = canvasBg`, menciptakan ilusi padding bawah setinggi **0.5 baris** yang bersih.
- Jika permukaan transparan (`alpha === 0`), karakter otomatis mundur menjadi spasi `" "`.

```text
┃  Ask AGY anything...                                 <- surface: #141414, accent border: ┃ (sesuai --mode)
┃                                                      <- responsive horizontal padding: <44 ? 1 : 2
╹▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀ <- optical 0.5-row cap: ╹ (accent) + ▀ (fg:#141414 bg:#080808)
   Gemini Neon (High) · high       tab mode (auto|plan|accept-edits) <- prompt.footer slot
```

### 3.3 3D Shadowed Block Logo (`LOGO_AGY_FULL` & `LOGO_AGY_COMPACT`)

Menggunakan teknik **3 shadow marker** yang sama persis dari `chunk-w5trv8p5.js` (`h9` & `c1`) serta parser rendering `D`/`H` di `chunk-mkbv2mrg.js`, kini dirancang khusus untuk identitas **`agy cli`** (lebar total `14 + 1 + 10 = 25` kolom):
- `_` (`mark: "full"`): Menggambar spasi `" "` dengan `bg = shadow` (bayangan penuh 1 sel).
- `^` (`mark: "mix"`): Menggambar `▀` (`U+2580`) dengan `fg = glyphColor` dan `bg = shadow` (setengah atas huruf, setengah bawah bayangan).
- `~` (`mark: "top"`): Menggambar `▀` (`U+2580`) dengan `fg = shadow` dan `bg = transparent` (bayangan hanya di setengah atas sel).
- Karakter lain (`█`, `▀`, `▄`, ` `): Menggambar glyph normal dengan `fg = glyphColor`.

Sisi kiri (`agy`) menggunakan `fg = text.muted`, sedangkan sisi kanan (`cli`) menggunakan `fg = text.base` dengan `shadow = background.raised.base` — menghasilkan efek kontras tipografi dua nada + kedalaman 3D halus khas OpenCode. Matriks asli `h9`/`c1` tetap diekspor sebagai `LOGO_OPENCODE_FULL` / `LOGO_OPENCODE_COMPACT` untuk referensi baseline.

### 3.4 Kode Referensi: Visual Primitives (`primitives.ts` & `PromptBox.tsx`)

```ts
// primitives.ts
// Rekonstruksi persis dari chunk-ye2qt5ns.js (_E, Za), chunk-w5trv8p5.js (h9, c1),
// dan chunk-mkbv2mrg.js (D, H)

export const EMPTY_BORDER = {
  topLeft: "",
  bottomLeft: "",
  vertical: "",
  topRight: "",
  bottomRight: "",
  horizontal: " ",
  bottomT: "",
  topT: "",
  cross: "",
  leftT: "",
  rightT: "",
} as const;

/** Signature vertical-only heavy accent border (Za) */
export const SPLIT_BORDER = {
  border: ["left", "right"] as const,
  customBorderChars: {
    ...EMPTY_BORDER,
    vertical: "\u2503", // ┃
  },
} as const;

/** Prompt composer border dengan ujung bawah ╹ (U+2579) untuk optical half-block cap */
export const PROMPT_BORDER_CHARS = {
  ...SPLIT_BORDER.customBorderChars,
  bottomLeft: "\u2579", // ╹
} as const;

export const PROMPT_CAP_LEFT_CHARS = (hasOpaqueSurface: boolean) => ({
  ...EMPTY_BORDER,
  vertical: hasOpaqueSurface ? "\u2579" : " ", // ╹
});

export const PROMPT_CAP_BOTTOM_CHARS = (hasOpaqueSurface: boolean) => ({
  ...EMPTY_BORDER,
  horizontal: hasOpaqueSurface ? "\u2580" : " ", // ▀
});

/** Matriks 3D Logo AGY CLI (25 col: 14 kiri + 1 spasi + 10 kanan) dengan marker _, ^, ~ */
export const LOGO_AGY_FULL = {
  left: [
    "              ",
    "\u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2580 \u2588__\u2588",
    "\u2588^^\u2588 \u2588_^\u2588 \u2580^^\u2588",
    "\u2580~~\u2580 \u2580\u2580\u2580\u2580 \u2584\u2584\u2584\u2580",
  ],
  right: [
    "     \u2584   \u2584",
    "\u2588\u2580\u2580\u2580 \u2588   \u2588",
    "\u2588___ \u2588__ \u2588",
    "\u2580\u2580\u2580\u2580 \u2580\u2580\u2580 \u2580",
  ],
} as const;

export const LOGO_AGY_COMPACT = {
  left: ["    ", "\u2588\u2580\u2580\u2588", "\u2588^^\u2588", "\u2580~~\u2580"],
  right: ["    ", "\u2588\u2580\u2580\u2580", "\u2588_^\u2588", "\u2580\u2580\u2580\u2580"],
} as const;

/** Referensi matriks baseline 3D Logo OpenCode dari chunk-w5trv8p5.js (h9 & c1) */
export const LOGO_OPENCODE_FULL = {
  left: [
    "                   ",
    "\u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2584",
    "\u2588__\u2588 \u2588__\u2588 \u2588^^^ \u2588__\u2588",
    "\u2580\u2580\u2580\u2580 \u2588\u2580\u2580\u2580 \u2580\u2580\u2580\u2580 \u2580~~\u2580",
  ],
  right: [
    "             \u2584     ",
    "\u2588\u2580\u2580\u2580 \u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2588",
    "\u2588___ \u2588__\u2588 \u2588__\u2588 \u2588^^^",
    "\u2580\u2580\u2580\u2580 \u2580\u2580\u2580\u2580 \u2580\u2580\u2580\u2580 \u2580\u2580\u2580\u2580",
  ],
} as const;

export const LOGO_OPENCODE_COMPACT = {
  left: ["    ", "\u2588\u2580\u2580\u2580", "\u2588_^\u2588", "\u2580\u2580\u2580\u2580"],
  right: ["    ", "\u2588\u2580\u2580\u2588", "\u2588__\u2588", "\u2580\u2580\u2580\u2580"],
} as const;

/** Alias default menuju logo AGY CLI */
export const LOGO_FULL = LOGO_AGY_FULL;
export const LOGO_COMPACT = LOGO_AGY_COMPACT;

export interface LogoCell {
  char: string;
  mark: "full" | "mix" | "top" | "text";
}

/** Parser marker bayangan 3D (_, ^, ~) persis dari fungsi D di chunk-mkbv2mrg.js */
export function parseLogoLine(line: string): LogoCell[] {
  const cells: LogoCell[] = [];
  for (const ch of line) {
    if (ch === "_") {
      cells.push({ char: " ", mark: "full" });
    } else if (ch === "^") {
      cells.push({ char: "\u2580", mark: "mix" });
    } else if (ch === "~") {
      cells.push({ char: "\u2580", mark: "top" });
    } else {
      cells.push({ char: ch, mark: "text" });
    }
  }
  return cells;
}

/** Render satu baris logo ke string ANSI 24-bit TrueColor */
export function renderLogoLineAnsi(
  line: string,
  fgHex: string,
  shadowHex: string,
): string {
  const toRgb = (hex: string) => {
    const clean = hex.replace(/^#/, "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const n = Number.parseInt(full.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
  };
  const [fr, fg, fb] = toRgb(fgHex);
  const [sr, sg, sb] = toRgb(shadowHex);
  const fgEsc = `\x1b[38;2;${fr};${fg};${fb}m`;
  const bgShadowEsc = `\x1b[48;2;${sr};${sg};${sb}m`;
  const fgShadowEsc = `\x1b[38;2;${sr};${sg};${sb}m`;
  const reset = "\x1b[0m";

  return (
    parseLogoLine(line)
      .map((cell) => {
        if (cell.mark === "full" || cell.mark === "mix") {
          return `${fgEsc}${bgShadowEsc}${cell.char}${reset}`;
        }
        if (cell.mark === "top") {
          return `${fgShadowEsc}${cell.char}${reset}`;
        }
        return `${fgEsc}${cell.char}${reset}`;
      })
      .join("")
  );
}
```

```tsx
// src/components/PromptBox.tsx — Implementasi aktif Node.js (v24) + Ink v8 (React + Yoga Flexbox)
import React from "react";
import { Box, Text } from "ink";
import { getPromptHorizontalPadding, LAYOUT } from "../core/layout.ts";
import { INK_PROMPT_BORDER_STYLE } from "../core/primitives.ts";
import { Spinner } from "./Spinner.tsx";

export interface PromptBoxProps {
  value: string;
  placeholder?: string;
  terminalWidth: number;
  containerWidth?: number;
  accentColor: string;
  bgBase: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  modeLabel: string;
  modelLabel: string;
  effortLabel: string;
  isBusy?: boolean;
  animations?: boolean;
  mono?: boolean;
  showCursor?: boolean;
  statusBadge?: string;
  statusBadgeColor?: string;
}

function fitText(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (text.length <= maxWidth) return text;
  if (maxWidth <= 3) return text.slice(0, maxWidth);
  return `${text.slice(0, maxWidth - 3)}...`;
}

export function PromptBox({
  value,
  placeholder = "Ask AGY anything... (try /mode, /theme, /help)",
  terminalWidth,
  containerWidth,
  accentColor,
  bgBase,
  surfaceColor,
  textColor,
  mutedColor,
  modeLabel,
  modelLabel,
  effortLabel,
  isBusy = false,
  animations = true,
  mono = false,
  showCursor = true,
  statusBadge,
  statusBadgeColor,
}: PromptBoxProps) {
  const effectiveWidth = Math.max(
    18,
    Math.min(LAYOUT.HOME_PROMPT_MAX_WIDTH, containerWidth ?? terminalWidth - (terminalWidth < 44 ? 2 : 6)),
  );
  const padX = getPromptHorizontalPadding(terminalWidth);
  const innerWidth = Math.max(8, effectiveWidth - 1 - padX * 2);
  const sep = mono ? "-" : "\u00b7";

  const displayText = value.length > 0 ? `${value}${showCursor ? (mono ? "_" : "\u258f") : ""}` : placeholder;
  const visibleInput = fitText(displayText, innerWidth);
  const paddedInput = visibleInput.padEnd(innerWidth, " ");

  const borderStyle = mono
    ? { topLeft: "", topRight: "", bottomLeft: "", bottomRight: "", top: "", bottom: "", left: "|", right: "" }
    : INK_PROMPT_BORDER_STYLE;

  const capLeft = mono ? "+" : "\u2579";  // ╹
  const capFill = mono ? "-" : "\u2580";  // ▀
  const capWidth = Math.max(1, effectiveWidth - 1);

  const badgeText = statusBadge ? ` [${statusBadge}]` : "";
  const leftMeta = ` ${sep} ${modelLabel} ${sep} ${effortLabel}${badgeText}`;
  const rightHint = `tab mode ${sep} ctrl+p commands`;
  const footerBudget = Math.max(8, effectiveWidth - 1);
  const spinnerVisualWidth = isBusy && !animations ? (mono ? 5 : 3) : 1;
  const fullLeftWidth = spinnerVisualWidth + 1 + modeLabel.length + leftMeta.length;
  const showRightHint = fullLeftWidth + 2 + rightHint.length <= footerBudget;
  const footerGap = showRightHint ? Math.max(1, footerBudget - fullLeftWidth - rightHint.length) : 0;
  const fittedMeta = showRightHint
    ? leftMeta
    : fitText(leftMeta, Math.max(0, footerBudget - spinnerVisualWidth - 1 - modeLabel.length));

  return (
    <Box width={effectiveWidth} flexDirection="column">
      <Box
        width={effectiveWidth}
        borderStyle={borderStyle}
        borderLeft
        borderRight={false}
        borderTop={false}
        borderBottom={false}
        borderLeftColor={mono ? undefined : accentColor}
        borderLeftBackgroundColor={mono ? undefined : surfaceColor}
        backgroundColor={mono ? undefined : surfaceColor}
        paddingX={padX}
        paddingTop={1}
        flexDirection="column"
      >
        <Text
          color={mono ? undefined : value.length > 0 ? textColor : mutedColor}
          backgroundColor={mono ? undefined : surfaceColor}
          wrap="truncate-end"
        >
          {paddedInput}
        </Text>
      </Box>
      <Box width={effectiveWidth} flexDirection="row">
        <Text color={mono ? undefined : accentColor} backgroundColor={mono ? undefined : bgBase}>
          {capLeft}
        </Text>
        <Text color={mono ? undefined : surfaceColor} backgroundColor={mono ? undefined : bgBase}>
          {capFill.repeat(capWidth)}
        </Text>
      </Box>
      <Box width={effectiveWidth} flexDirection="row" paddingLeft={1}>
        <Spinner color={accentColor} bgColor={bgBase} active={isBusy} animations={animations} mono={mono} />
        <Text color={mono ? undefined : textColor} bold={!mono}>
          {` ${fitText(modeLabel, Math.max(1, footerBudget - spinnerVisualWidth - 1))}`}
        </Text>
        {fittedMeta ? (
          <Text color={mono ? undefined : statusBadge && showRightHint ? statusBadgeColor ?? mutedColor : mutedColor}>
            {fittedMeta}
          </Text>
        ) : null}
        {showRightHint ? (
          <>
            <Text>{" ".repeat(footerGap)}</Text>
            <Text color={mono ? undefined : mutedColor}>{rightHint}</Text>
          </>
        ) : null}
      </Box>
    </Box>
  );
}
```

---

## 4. Anatomi Layout, Dimensi, Breakpoints & Z-Index Stack

### 4.1 Wireframe 3 Layar Utama

#### A. Home Screen (Vertically Centered)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                                (flexGrow: 1)                            │
│                                                                         │
│                                    ▄   ▄                                │
│                       █▀▀█ █▀▀▀ █  █ █▀▀▀ █   █                         │
│                       █▀▀█ █ ▀█ ▀▀▀█ █    █   █                         │
│                       ▀  ▀ ▀▀▀▀ ▄▄▄▀ ▀▀▀▀ ▀▀▀ ▀                         │
│                                                                         │
│              ┃ Ask AGY anything...                                      │
│              ┃                                                          │
│              ╹▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀         │
│              <- maxWidth: 75, padX = width < 44 ? 1 : 2, zIndex: 1000 ->│
│              Gemini Neon (High) · high             [tab] auto           │
│                                                                         │
│                                (flexGrow: 1)                            │
│  [home.footer slot — agy v1.6.4, cwd, server/mcp]                       │
└─────────────────────────────────────────────────────────────────────────┘
```

#### B. Session Screen (Adaptive Split + Right Pane)

```text
┌────────────────────────────────────────────────────┬────────────────────┐
│  [Header: Title Shimmer + Model + Effort %]        │  Right Pane        │
│                                                    │  Modes:            │
│  ┃ User prompt bubble (SplitBorder)                │  • sidebar (42 col)│
│                                                    │    agy usage +     │
│  ▪ Assistant response stream (Markdown)            │    sparkline, mcp  │
│    ← Edit src/agy-bridge.ts  (+12 -4)              │  • panel           │
│    ┌──────────────┬──────────────┐                 │    (agy agentview) │
│    │ Unified ≤120 │ Split >120   │                 │  • terminal        │
│    └──────────────┴──────────────┘                 │                    │
│                                                    │  [sidebar.content] │
│  [session.composer.top slot]                       │  Modified files    │
│  ┃ Composer prompt + optical cap                   │                    │
│  [prompt.footer.status]        [prompt.footer.file]│  [sidebar.footer]  │
└────────────────────────────────────────────────────┴────────────────────┘
 <── main width >= sidebar + 64 (auto-sidebar aktif bila > 120 col) ──>
```

#### C. Mini Split-Footer (`agy-tui --mini`)

```text
  ▪ agy mini v1.6.4 · …/agy cli new skin            <- native scrollback (2 rows)
  > User prompt printed to native terminal scrollback
  Assistant markdown & tool output stays in native terminal history...
─────────────────────────────────────────────────── <- sticky split-footer (4 rows)
  ┃ Ask AGY anything...                             <- height: 4 (De = 4)
  ╹▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀
  ▪ auto · Gemini Neon (High) · high    ctrl+c quit
```

### 4.2 Konstanta Dimensi & Breakpoint Responsif

| Konstanta / Aturan | Nilai Eksak | Lokasi Binary | Efek Perilaku |
| --- | --- | --- | --- |
| **Prompt Home Max Width** | `75` col | `chunk-kd7kaknr.js` `@183040` | Lebar maksimum kotak prompt di Home Screen. |
| **Prompt Responsive Padding** | `width < 44 ? 1 : 2` | `chunk-kd7kaknr.js` `@149288` | Menghemat ruang horizontal pada split-pane sempit. |
| **Responsive Wide Breakpoint** | `> 120` col | `chunk-kd7kaknr.js` `@333314`, `@352271` | Mengaktifkan auto-sidebar (`session.sidebar === "auto"`) dan mengubah diff dari `unified` → `split`. |
| **Sidebar Default Width** | `gE = 42` col | `chunk-pzqk7gsr.js` `@1905654` | Lebar baku sidebar sesi (`min 5`, `max 72`, `<= totalWidth - 44`). |
| **Min Main Content Width** | `width >= sidebar + 64` | `chunk-pzqk7gsr.js` (`IJ`) | Mencegah panel utama terlalu sempit saat sidebar terbuka. |
| **Panel vs Fullscreen Threshold** | `RoH = 108` col | `chunk-pzqk7gsr.js` `@1905654` | Di bawah 108 col, panel kanan otomatis menjadi fullscreen. |
| **Popover Width** | `42` col | `chunk-kd7kaknr.js` `@30100` | Lebar popover autocomplete/menu (`padding: [1, 2]`). |
| **Dialog Width Presets (`aI`)** | `medium: 60`, `large: 88`, `xlarge: 116` | `chunk-pzqk7gsr.js` `@1808938` | `maxWidth: terminal.width - 2`; `paddingTop: centered ? 0 : height / 4`. |
| **Mini Split-Footer Height** | `De = 4` rows | `chunk-rajqhhqx.js` `@2360` | Tinggi area footer tetap pada mode `split-footer`. |

### 4.3 Z-Index Layer Hierarchy (Terverifikasi dari Binary)

| `zIndex` | Layer / Komponen | Posisi & Properti Kunci |
| --- | --- | --- |
| **`1`** | Sticky Header / Diff File Bar | `height: 2`, `paddingRight: 1`, `paddingBottom: 1` |
| **`1000`** | Prompt Composer (`Home`) | `position: "relative"`, `maxWidth: 75` |
| **`2000`** | Inline Form / Question / Permission Overlay | `position: "absolute"`, `left: 0, right: 0, bottom: 1`, `paddingX: 2` |
| **`2400`** | Transparent Click-Outside Backdrop | `backgroundColor: "transparent"`, menutup popover aktif |
| **`2500`** | Context Palette / Secondary Overlay | `position: "absolute"`, `left: 0, top: 0` |
| **`2600`** | **Toast Notification (`oH`)**, Popover (`go`) & Diff File Menu | Toast (`chunk-pzqk7gsr.js @1805500`): `top: 1, right: 2`, `border: ["left", "right"]`, `SplitBorder` (`┃`), `maxWidth: min(60, w-6)`, bg `background.raised.high`. Popover (`chunk-kd7kaknr.js @30100`): `width: 42`, `bottom: 1, left: -1`, `padding: [1, 2]`, bg `background.raised.base` |
| **`3000`** | Modal Dialog (`lH`) | Scrim `RGBA.fromInts(0, 0, 0, 150)`, `alignItems: "center"`, `paddingTop: centered ? 0 : height / 4`, `@dialog` surface |
| **`5000`** | Bottom Floating Status Banner | `bottom: 1`, `alignItems: "center"`, `justifyContent: "center"` |
| **`10000`** | Data Migration Progress Banner & Reconnection Modal | Migration banner (`chunk-kd7kaknr.js @34878`): `top: 1, right: 2`, `border: ["left"]`, `SplitBorder` (`┃`), `padding: [1, 2]`. Reconnect modal: `width: 48, maxWidth: "90%"`, scrim `RGBA.fromInts(0, 0, 0, 150)` |

### 4.4 Kode Referensi: Layout Rules, Breakpoints & Overlay Components (`layout.ts` & `Overlays.tsx`)

```ts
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
```

```tsx
// src/components/Overlays.tsx — Implementasi aktif Node.js (v24) + Ink v8 (React + Yoga Flexbox)
import React from "react";
import { Box, Text } from "ink";
import { LAYOUT, type DialogSize, getDialogTopOffset, getDialogWidth } from "../core/layout.ts";
import { INK_SPLIT_BORDER_STYLE } from "../core/primitives.ts";

export interface ModalDialogProps {
  size?: DialogSize;
  centered?: boolean;
  tight?: boolean;
  title: string;
  closeLabel?: string;
  terminalWidth: number;
  terminalHeight: number;
  dialogBg: string;
  textBase: string;
  textMuted: string;
  mono?: boolean;
  children: React.ReactNode;
}

export function ModalDialog({
  size = "medium",
  centered = false,
  tight = false,
  title,
  closeLabel = "esc",
  terminalWidth,
  terminalHeight,
  dialogBg,
  textBase,
  textMuted,
  mono = false,
  children,
}: ModalDialogProps) {
  const width = Math.max(20, Math.min(getDialogWidth(size), terminalWidth - 2));
  const paddingTop = Math.max(0, Math.floor(getDialogTopOffset(terminalHeight, centered)));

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
      <Box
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
            {title}
          </Text>
          <Text color={mono ? undefined : textMuted}>{closeLabel}</Text>
        </Box>
        {children}
      </Box>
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
}: ToastNotificationProps) {
  const maxWidth = Math.max(16, Math.min(60, terminalWidth - 6));
  const borderStyle = mono
    ? { topLeft: "", topRight: "", bottomLeft: "", bottomRight: "", top: "", bottom: "", left: "|", right: "|" }
    : INK_SPLIT_BORDER_STYLE;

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
      paddingX={2}
      flexDirection="column"
    >
      {title ? (
        <Text color={mono ? undefined : textBase} bold wrap="truncate-end">
          {title}
        </Text>
      ) : null}
      <Text color={mono ? undefined : textBase} wrap="wrap">
        {message}
      </Text>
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
```

---

## 5. Micro-Interactions, Iconography & Sonic Design

### 5.1 1×1 Octant/Sextant Spinner Engine & Adaptive Pacing (`chunk-wgrvy77c.js`)

OpenCode memetakan bitmask 8-bit (`0..255`, grid 2×4 sub-piksel dalam 1 sel terminal) ke blok **Unicode 16.0 Symbols for Legacy Computing Supplement (`U+1CD00` = `118016`)** dengan 26 pengecualian yang sudah ada di blok Unicode lama (`U+2580–259F`, `U+1FB82`, dsb.) melalui fungsi `Vx(mask)`.

**Keunggulan utama: Adaptive Pacing Curve**
Ketika pekerjaan berjalan lama (`elapsed > after`, default `after = 30000ms`), kurva transisi kecepatan menggunakan integral polinomial:

$$
d = \text{clamp}\!\left(\frac{t - t_{\text{after}}}{T_{\text{duration}}},\, 0,\, 1\right), \quad
t_{\text{eff}} = (t - t_{\text{intro}})\cdot v_0 + (v_1 - v_0)\cdot\left(T_{\text{duration}}\cdot\left(d^3 - \frac{d^4}{2}\right) + \max(0,\, t - t_{\text{after}} - T_{\text{duration}})\right)
$$

Hasilnya:
- Preset `seed` (`▪` cosine breathing 40-frame, `level = 0.3 + 0.7·(1 - cos(2πi/40))/2`, dengan 80-frame cubic intro): melambat mulus dari `1.25×` → `0.50×` antara detik ke-30 hingga detik ke-60.
- Preset block (`block-soft-sweep`, `block-low-comet`): melambat dari `1.20×` → `0.96×`.
- Preset default `block-soft-slide`: 10-frame octant slide dengan alpha breathing `[0.55, 0.85, 1.0, 0.85, 0.55, 0.55, 0.85, 1.0, 0.85, 0.55]` di `100ms/frame`.

### 5.2 Title Shimmer & Arrival Cross-Fade (`title_shimmer` / `Kj`)

Diekstrak dari `chunk-pzqk7gsr.js` (`@1972500`) & `chunk-c9fh2sr5.js` (`rd`, `Ox`, `Xx`):
- Saat judul sesi sedang di-generate (`rename.pending === true`), komponen custom `<title_shimmer>` merender teks ke *offscreen scratch FrameBuffer* pada `60 fps`, lalu menyapu gelombang komet asimetris kiri-ke-kanan (`Vj = 1200ms`, fade blend `G1t = 240ms`, lead `4` col / trail `18` col):
  - `u = -4 + Xx((elapsed % 1200) / 1200) * (width + 4 + 18)` (kurva kecepatan parabolik `20%` akselerasi, `60%` linear, `20%` deselerasi)
  - `intensity(col) = 1 - 0.6 · rd(blend) · (1 - Ox(col, u, 4, 18))` menggunakan Perlin quintic *smootherstep* `rd(t) = t³(t(6t - 15) + 10)` dan `FrameBuffer.colorMatrix(matrix, mask, 1, FG)`.
- Saat judul baru tiba, buffer judul lama (`this.previous`) di-cross-fade dari kiri ke kanan selama `$j = 450ms` dengan *feather* `y2 = 4` kolom menggunakan scissor rect.

### 5.3 Minimal Geometric Unicode Iconography

| Peran / Status | Unicode | Codepoint | Fallback `mono` | Warna Token |
| --- | --- | --- | --- | --- |
| Koneksi / Sukses / Disalin | `✓` | `U+2713` | `OK` / `*` | `text.feedback.success.base` |
| Terputus / Tutup | `×` | `U+00D7` | `x` | `text.feedback.error.base` |
| Tutup Kartu Onboarding (`dismiss`) | `✕` | `U+2715` | `x` | `text.muted` |
| Gagal / Error | `✗` | `U+2717` | `!` | `text.feedback.error.base` |
| Reconnecting / Retry | `↻` | `U+21BB` | `*` | `text.feedback.warning.base` |
| Kualitas Sinyal Tinggi / Dot | `●` | `U+25CF` | `*` | `hue.accent.400` / `text.base` |
| Kualitas Sinyal Sedang | `⦿` | `U+29BF` | `*` | `text.muted` |
| Kualitas Sinyal Rendah | `○` | `U+25CB` | `o` | `text.muted` |
| Active / Seed Marker | `▪` | `U+25AA` | `*` / `[A]` | `hue.accent.200` / `text.base` |
| Pending / Inactive Marker | `▫` | `U+25AB` | `-` | `text.muted` |
| Onboarding / Getting Started (`sidebar.footer`) | `⬖` | `U+2B16` | `*` | `hue.accent.400` / `text.base` |
| Unread Small Dot | `•` | `U+2022` | `*` | `hue.accent.400` |
| Reduced-Motion Running Fallback | `[⋯]` | `U+22EF` | `[...]` | `text.muted` |
| Tool Edit File | `← Edit` | `U+2190` | `<- Edit` | `text.muted` + `text.base` |
| Tool Write / Create File | `# Wrote` / `# Created` | ASCII `#` | `# Wrote` | `text.muted` + `text.base` |
| Attention Permission / Question | `!` / `?` | ASCII | `!` / `?` | `hue.accent.200` |

### 5.4 Sonic Design — 5 Embedded MP3 Audio Triggers (`chunk-pzqk7gsr.js`)

| Event (`Jgt`) | Embedded Asset di `.bun` | Ukuran | Tujuan UX |
| --- | --- | --- | --- |
| `default` / `done` | `bip-bop-01-ga21wr3r.mp3` | `4,574 B` | Notifikasi halus saat giliran AI selesai. |
| `question` | `bip-bop-03-kgfd4rq4.mp3` | `4,186 B` | Memanggil perhatian saat AI mengajukan pertanyaan klarifikasi. |
| `permission` | `staplebops-06-rz29m246.mp3` | `4,971 B` | Sinyal tegas saat butuh persetujuan eksekusi tool/shell. |
| `error` | `nope-03-2z8weyjw.mp3` | `3,820 B` | Umpan balik negatif singkat saat aksi gagal. |
| `subagent_done` | `yup-01-30ecpeh9.mp3` | `4,418 B` | Konfirmasi cepat saat background subagent selesai. |

### 5.5 Kode Referensi: Motion Engine, Spinners, Shimmer & Sound Dispatcher (`motion.ts`)

```ts
// motion.ts
// Rekonstruksi eksak dari chunk-wgrvy77c.js (Vx, y, BoH, iI, eb, woH)
// dan pemetaan ikon + audio dari chunk-kd7kaknr.js & chunk-pzqk7gsr.js

/** 26 exception codepoints di luar range contiguous U+1CD00 (var O di chunk-wgrvy77c.js) */
const OCTANT_OVERRIDES = new Map<number, string>([
  [0, " "],
  [1, "\u{1CE08}"], [2, "\u{1CE0B}"], [3, "\u{1FB82}"],
  [5, "\u2598"], [10, "\u259D"], [15, "\u2580"],
  [20, "\u{1FBE6}"], [40, "\u{1FBE7}"], [63, "\u{1FB85}"],
  [64, "\u{1CE03}"], [80, "\u2596"], [85, "\u258C"], [90, "\u259E"], [95, "\u259B"],
  [128, "\u{1CE00}"], [160, "\u2597"], [165, "\u259A"], [170, "\u2590"], [175, "\u259C"],
  [192, "\u2582"], [240, "\u2584"], [245, "\u2599"], [250, "\u259F"], [252, "\u2586"],
  [255, "\u2588"],
]);

const OVERRIDE_KEYS = [...OCTANT_OVERRIDES.keys()].sort((a, b) => a - b);

/** Konversi bitmask 8-bit (0..255) ke karakter Unicode Legacy Computing Octant (Vx) */
export function octantGlyph(mask: number): string {
  const m = mask & 0xff;
  const direct = OCTANT_OVERRIDES.get(m);
  if (direct !== undefined) return direct;
  let skipped = 0;
  for (const k of OVERRIDE_KEYS) {
    if (k < m) skipped++;
    else break;
  }
  return String.fromCodePoint(0x1cd00 + m - skipped);
}

export interface AdaptivePace {
  initial: number;
  final: number;
  after: number;    // ms sebelum melambat
  duration: number; // ms durasi transisi perlambatan
}

export interface SpinnerAnimation {
  frames: string[];
  interval: number; // ms per frame
  levels?: number[]; // 0..1 opacity/brightness multiplier
  intro?: { frames: string[]; interval: number; levels?: number[] };
  pace?: AdaptivePace;
  once?: boolean;
}

const BLOCK_PACE: AdaptivePace = { initial: 1.2, final: 0.96, after: 30_000, duration: 30_000 };
const ORBIT_BITS = [2, 3, 5, 7, 6, 4] as const;

const SEED_ANIMATION: SpinnerAnimation = {
  frames: Array.from({ length: 40 }, () => "\u25aa"),
  interval: 40,
  levels: Array.from({ length: 40 }, (_, i) => 0.3 + 0.7 * (1 - Math.cos((i / 40) * 2 * Math.PI)) / 2),
  intro: {
    frames: Array.from({ length: 80 }, () => "\u25aa"),
    interval: 40,
    levels: Array.from({ length: 80 }, (_, i) => {
      const p = i / 80;
      return 0.3 + 0.7 * (p < 0.125 ? p / 0.125 : p < 0.375 ? 1 : ((1 - p) / 0.625) ** 3);
    }),
  },
  pace: { initial: 1.25, final: 0.5, after: 30_000, duration: 30_000 },
};

export const SPINNER_PRESETS: Record<string, SpinnerAnimation> = {
  /** Default OpenCode spinner (AdH) */
  "block-soft-slide": {
    frames: [20, 20, 20, 20, 20, 40, 40, 40, 40, 40].map(octantGlyph),
    interval: 100,
    levels: [0.55, 0.85, 1, 0.85, 0.55, 0.55, 0.85, 1, 0.85, 0.55],
  },
  "block-soft-sweep": {
    frames: [20, 20, 20, 28, 60, 56, 40, 40, 40, 56, 60, 28].map(octantGlyph),
    interval: 100,
    pace: BLOCK_PACE,
  },
  "block-low-comet": {
    frames: ORBIT_BITS.flatMap((bit, i, arr) => {
      const two = (1 << bit) | (1 << arr[(i + 5) % 6]);
      const three = two | (1 << arr[(i + 4) % 6]);
      return [three, three, three, two, two].map(octantGlyph);
    }),
    interval: 40,
    pace: BLOCK_PACE,
  },
  "block-low-duet": {
    frames: ORBIT_BITS.slice(0, 3).flatMap((bit, i) => {
      const pair = (1 << bit) | (1 << ORBIT_BITS[(i + 3) % 6]);
      const quad = pair | (1 << ORBIT_BITS[(i + 2) % 6]) | (1 << ORBIT_BITS[(i + 5) % 6]);
      return [quad, quad, quad, pair].map(octantGlyph);
    }),
    interval: 60,
  },
  "block-shuttle": { frames: [20, 40].map(octantGlyph), interval: 500 },
  "block-bridge": { frames: [20, 20, 20, 60, 40, 40, 40, 60].map(octantGlyph), interval: 120 },
  "block-squeeze": { frames: [20, 20, 20, 16, 32, 40, 40, 40, 32, 16].map(octantGlyph), interval: 100 },
  "small-toggle": { frames: ["\u25ab", "\u25aa"], interval: 320 },
  "square-toggle": { frames: ["\u25a1", "\u25a0"], interval: 500 },
  "grow-shrink": { frames: ["\u25ab", "\u25ab", "\u25aa", "\u25a0", "\u25aa"], interval: 180 },
  "quadrant-orbit": { frames: ["\u2598", "\u259d", "\u2597", "\u2596"], interval: 160 },
  crosshatch: { frames: ["\u25a7", "\u25a9", "\u25a8", "\u25a9"], interval: 240 },
  "density-wave": { frames: ["\u2591", "\u2591", "\u2591", "\u2592", "\u2593", "\u2588", "\u2593", "\u2592"], interval: 160 },
  seed: SEED_ANIMATION,
  /** One-shot seed settle transition (eb di chunk-wgrvy77c.js) */
  "seed-settle": {
    frames: Array.from({ length: 21 }, (_, i) => (i < 10 ? "\u25ab" : "\u25aa")),
    interval: 40,
    levels: SEED_ANIMATION.levels!.slice(0, 21),
    once: true,
  },
  /** Pure-ASCII fallback spinner (woH di chunk-wgrvy77c.js) */
  ascii: { frames: ["-", "\\", "|", "/"], interval: 120 },
  /** 4 preset klasik tambahan (ddH di chunk-pzqk7gsr.js + uD di chunk-snwcnkqp.js) */
  dots: {
    frames: ["\u280b", "\u2819", "\u2839", "\u2838", "\u283c", "\u2834", "\u2826", "\u2827", "\u2807", "\u280f"],
    interval: 80,
  },
  arcs: { frames: ["\u25dc", "\u25dd", "\u25de", "\u25df"], interval: 120 },
  quadrants: { frames: ["\u25f4", "\u25f7", "\u25f6", "\u25f5"], interval: 120 },
  line: { frames: ["|", "/", "-", "\\"], interval: 120 },
};

/** Sampler frame eksak dengan intro + adaptive pacing curve (fungsi y di chunk-wgrvy77c.js) */
export function sampleSpinner(anim: SpinnerAnimation, elapsedMs: number): {
  glyph: string;
  level: number;
  complete: boolean;
} {
  const introDuration = anim.intro ? anim.intro.frames.length * anim.intro.interval : 0;
  const inIntro = elapsedMs < introDuration;
  const active = inIntro && anim.intro ? anim.intro : anim;
  const pace = anim.pace;

  const d = pace ? Math.max(0, Math.min(1, (elapsedMs - pace.after) / pace.duration)) : 0;
  const effectiveMs = inIntro
    ? elapsedMs
    : !pace
      ? elapsedMs - introDuration
      : (elapsedMs - introDuration) * pace.initial +
        (pace.final - pace.initial) *
          (pace.duration * (d ** 3 - (d ** 4) / 2) +
            Math.max(0, elapsedMs - pace.after - pace.duration));

  const rawIndex = Math.max(0, Math.floor(effectiveMs / active.interval));
  const idx =
    !inIntro && anim.once
      ? Math.min(rawIndex, active.frames.length - 1)
      : rawIndex % active.frames.length;

  return {
    glyph: active.frames[idx],
    level: active.levels?.[idx] ?? 1,
    complete: !inIntro && !!anim.once && rawIndex >= active.frames.length - 1,
  };
}

/** Easing eksak untuk <title_shimmer> dari chunk-c9fh2sr5.js (yw, rd, Ox, Xx) */
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export const parabolicEaseInOut = (t: number) => {
  if (t < 0.2) return (t * t) / 0.32;
  if (t > 0.8) return 1 - ((1 - t) * (1 - t)) / 0.32;
  return (t - 0.1) / 0.8;
};
export const asymmetricShimmerBand = (col: number, center: number, lead = 4, trail = 18) => {
  const delta = center - col;
  return delta < 0 ? smootherstep(clamp01(1 + delta / lead)) : smootherstep(clamp01(1 - delta / trail));
};

export const TITLE_SHIMMER_CONSTANTS = {
  PERIOD_MS: 1200,      // Vj
  FADE_MS: 240,         // G1t
  ARRIVAL_MS: 450,      // $j
  ARRIVAL_FEATHER: 4,   // y2
  LEAD_COLS: 4,
  TRAIL_COLS: 18,
  DIM_STRENGTH: 0.6,
} as const;

/**
 * Hitung intensitas foreground [0.4..1.0] per kolom untuk <title_shimmer> (Kj di chunk-pzqk7gsr.js).
 * `blend` dalam [0..1] mengatur fade-in/out shimmer (`G1t = 240ms`), `arrivalMs` opsional untuk cross-fade (`$j = 450ms`).
 */
export function computeTitleShimmerWeights(
  width: number,
  elapsedMs: number,
  opts: { periodMs?: number; blend?: number; arrivalMs?: number } = {},
): number[] {
  const periodMs = opts.periodMs ?? TITLE_SHIMMER_CONSTANTS.PERIOD_MS;
  const blend = smootherstep(clamp01(opts.blend ?? 1));
  const phase = (((elapsedMs % periodMs) + periodMs) % periodMs) / periodMs;
  const { LEAD_COLS, TRAIL_COLS, ARRIVAL_MS, ARRIVAL_FEATHER, DIM_STRENGTH } = TITLE_SHIMMER_CONSTANTS;
  const center = -LEAD_COLS + parabolicEaseInOut(phase) * (width + LEAD_COLS + TRAIL_COLS);
  const arrivalFront =
    opts.arrivalMs !== undefined
      ? -ARRIVAL_FEATHER + parabolicEaseInOut(clamp01(opts.arrivalMs / ARRIVAL_MS)) * (width + ARRIVAL_FEATHER * 2)
      : undefined;
  const splitCol = arrivalFront !== undefined ? Math.max(0, Math.min(width, Math.round(arrivalFront))) : 0;

  const weights: number[] = [];
  for (let col = 0; col < width; col++) {
    const isOldTitle = arrivalFront === undefined || col >= splitCol;
    let intensity = isOldTitle
      ? 1 - DIM_STRENGTH * blend * (1 - asymmetricShimmerBand(col, center, LEAD_COLS, TRAIL_COLS))
      : 1;
    if (arrivalFront !== undefined) {
      const dist = isOldTitle ? col - arrivalFront : arrivalFront - (col + 1);
      intensity *= smootherstep(clamp01(dist / ARRIVAL_FEATHER));
    }
    weights.push(intensity);
  }
  return weights;
}

export const SOUND_TRIGGERS = {
  default: "bip-bop-01-ga21wr3r.mp3",
  done: "bip-bop-01-ga21wr3r.mp3",
  question: "bip-bop-03-kgfd4rq4.mp3",
  permission: "staplebops-06-rz29m246.mp3",
  error: "nope-03-2z8weyjw.mp3",
  subagent_done: "yup-01-30ecpeh9.mp3",
} as const;

export type SoundEvent = keyof typeof SOUND_TRIGGERS;

export const ICONS = {
  connected: "\u2713",
  disconnected: "\u00d7",
  dismiss: "\u2715",
  failed: "\u2717",
  reconnecting: "\u21bb",
  signalHigh: "\u25cf",
  signalMedium: "\u29bf",
  signalLow: "\u25cb",
  activeSquare: "\u25aa",
  pendingSquare: "\u25ab",
  onboarding: "\u2b16",
  unreadDot: "\u2022",
  reducedMotionEllipsis: "\u22ef",
  toolEdit: "\u2190 Edit",
  toolWrite: "# Wrote",
  toolCreate: "# Created",
} as const;
```

---

## 6. Demo Standalone Siap Jalan — Zero-Dependency ANSI Preview (`preview.mjs`)

Simpan blok kode di bawah ini sebagai `preview.mjs` dan jalankan dengan `node preview.mjs` (mendukung `--light` untuk mode terang, `--mono` untuk pure-ASCII, `--mode=auto|plan|accept-edits` untuk warna aksen mode AGY, dan `--static` untuk 1 frame snapshot non-interaktif). Tidak memerlukan `npm install`.

```js
// preview.mjs — Standalone Zero-Dependency AGY CLI (OpenCode-Style) Skin Preview (Node.js ESM)
// Jalankan: node preview.mjs [--light] [--mono] [--static] [--mode=auto|plan|accept-edits]

const args = process.argv.slice(2);
const flagSet = new Set(args);
const isLight = flagSet.has("--light");
const isMono = flagSet.has("--mono");
const isStatic = flagSet.has("--static");

const modeArg = args.find((a) => a.startsWith("--mode="))?.slice("--mode=".length);
const agyMode = modeArg === "plan" || modeArg === "accept-edits" ? modeArg : "auto";

const MODE_ACCENTS = {
  auto: isLight ? "#6c8ffe" : "#7699fe",           // blue
  plan: isLight ? "#9d78df" : "#a383e2",           // purple
  "accept-edits": isLight ? "#62ec62" : "#9ee77a", // green
};

// 1. Subset Resolved Tokens dari agy-opencode (identik opencode v2 zr)
const theme = isLight
  ? {
      bgBase: "#ffffff",
      bgRaised: "#f2f2f2",
      bgRaisedHigh: "#eeeeee",
      bgDialog: "#fafafa",
      textBase: "#101010",
      textMuted: "#808080",
      accent: MODE_ACCENTS[agyMode],
      success: "#62ec62",
      warning: "#d68c27",
      error: "#ec6262",
      diffAddBg: "#d5e5d5",
      diffAddFg: "#1e725c",
    }
  : {
      bgBase: "#080808",
      bgRaised: "#141414",
      bgRaisedHigh: "#202020",
      bgDialog: "#141414",
      textBase: "#ffffff",
      textMuted: "#808080",
      accent: MODE_ACCENTS[agyMode],
      success: "#9ee77a",
      warning: "#f5a742",
      error: "#ef6c6c",
      diffAddBg: "#20303b",
      diffAddFg: "#4fd6be",
    };

const rgb = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const fg = (hex, s) => {
  if (isMono) return s;
  const [r, g, b] = rgb(hex);
  return `\x1b[38;2;${r};${g};${b}m${s}\x1b[0m`;
};
const bg = (hex, s) => {
  if (isMono) return s;
  const [r, g, b] = rgb(hex);
  return `\x1b[48;2;${r};${g};${b}m${s}\x1b[0m`;
};
const paint = (fgHex, bgHex, s) => {
  if (isMono) return s;
  const [fr, fg_, fb] = rgb(fgHex);
  const [br, bg_, bb] = rgb(bgHex);
  return `\x1b[38;2;${fr};${fg_};${fb};48;2;${br};${bg_};${bb}m${s}\x1b[0m`;
};

// 2. 3D Shadowed Logo AGY CLI (LOGO_AGY_FULL: 14 + 1 + 10 = 25 cols)
const LOGO_AGY_LEFT = [
  "              ",
  "\u2588\u2580\u2580\u2588 \u2588\u2580\u2580\u2580 \u2588__\u2588",
  "\u2588^^\u2588 \u2588_^\u2588 \u2580^^\u2588",
  "\u2580~~\u2580 \u2580\u2580\u2580\u2580 \u2584\u2584\u2584\u2580",
];
const LOGO_AGY_RIGHT = [
  "     \u2584   \u2584",
  "\u2588\u2580\u2580\u2580 \u2588   \u2588",
  "\u2588___ \u2588__ \u2588",
  "\u2580\u2580\u2580\u2580 \u2580\u2580\u2580 \u2580",
];

function renderShadowLine(line, fgHex, shadowHex) {
  if (isMono) return line.replace(/[_^~]/g, " ");
  let out = "";
  for (const ch of line) {
    if (ch === "_") out += paint(fgHex, shadowHex, " ");
    else if (ch === "^") out += paint(fgHex, shadowHex, "\u2580");
    else if (ch === "~") out += paint(shadowHex, theme.bgBase, "\u2580");
    else out += paint(fgHex, theme.bgBase, ch);
  }
  return out;
}

// 3. Octant Spinner (block-soft-slide + fallback ASCII)
const SLIDE_FRAMES = isMono
  ? ["-", "\\", "|", "/"]
  : ["\u{1FBE6}", "\u{1FBE6}", "\u{1FBE6}", "\u{1FBE6}", "\u{1FBE6}", "\u{1FBE7}", "\u{1FBE7}", "\u{1FBE7}", "\u{1FBE7}", "\u{1FBE7}"];
const SLIDE_LEVELS = [0.55, 0.85, 1, 0.85, 0.55, 0.55, 0.85, 1, 0.85, 0.55];

function blendHex(bgHex, fgHex, t) {
  const [br, bg_, bb] = rgb(bgHex);
  const [fr, fg_, fb] = rgb(fgHex);
  const mix = (a, b) => Math.round(a + (b - a) * t).toString(16).padStart(2, "0");
  return `#${mix(br, fr)}${mix(bg_, fg_)}${mix(bb, fb)}`;
}

function fitText(text, maxWidth) {
  if (maxWidth <= 0) return "";
  if (text.length <= maxWidth) return text;
  if (maxWidth <= 3) return text.slice(0, maxWidth);
  return text.slice(0, maxWidth - 3) + "...";
}

function renderFrame(tick) {
  const rawCols = Math.max(20, process.stdout.columns || Number(process.env.COLUMNS) || 80);
  const frameCols = Math.min(rawCols, 96);
  const marginX = rawCols < 44 ? 2 : 6;
  const promptW = Math.min(75, Math.max(16, frameCols - marginX));
  const padX = rawCols < 44 ? 1 : 2;
  const innerW = Math.max(8, promptW - 1 - padX * 2); // left-only border (┃) seperti chunk-kd7kaknr.js
  const indent = " ".repeat(Math.max(0, Math.floor((frameCols - promptW) / 2)));

  const lines = [];
  lines.push("");

  // Logo AGY CLI (25 cols full; compact jika rawCols < 29 atau --mono)
  if (isMono || rawCols < 29) {
    const label = fitText(isMono ? "[A] AGY CLI (mono)" : "\u25aa AGY CLI", rawCols);
    const logoIndent = " ".repeat(Math.max(0, Math.floor((frameCols - label.length) / 2)));
    lines.push(logoIndent + fg(theme.textBase, label));
  } else {
    const logoIndent = " ".repeat(Math.max(0, Math.floor((frameCols - 25) / 2)));
    for (let i = 0; i < 4; i++) {
      lines.push(
        logoIndent +
          renderShadowLine(LOGO_AGY_LEFT[i], theme.textMuted, theme.bgRaised) +
          paint(theme.textBase, theme.bgBase, " ") +
          renderShadowLine(LOGO_AGY_RIGHT[i], theme.textBase, theme.bgRaised),
      );
    }
  }
  lines.push("");

  // Toast preview (zIndex: 2600, SplitBorder kiri+kanan, background.raised.high)
  const toastBar = isMono ? "|" : "\u2503";
  const maxToastInner = Math.max(6, Math.min(58, promptW - 2));
  const toastRaw = ` ${isMono ? "OK" : "\u2713"} Theme loaded: agy-opencode (${isLight ? "light" : "dark"}) ${isMono ? "-" : "\u00b7"} agy v1.6.4 `;
  const toastText = fitText(toastRaw, maxToastInner);
  const toastTotalW = toastText.length + 2;
  lines.push(
    indent +
      " ".repeat(Math.max(0, promptW - toastTotalW)) +
      paint(theme.success, theme.bgRaisedHigh, toastBar) +
      paint(theme.textBase, theme.bgRaisedHigh, toastText) +
      paint(theme.success, theme.bgRaisedHigh, toastBar),
  );
  lines.push("");

  // Prompt Box: border kiri-saja (┃) warna mode AGY + permukaan raised + Half-Block Optical Cap (╹ + ▀)
  const vBar = isMono ? "|" : "\u2503";
  const capLeft = isMono ? "+" : "\u2579";
  const capFill = isMono ? "-" : "\u2580";
  const pad = " ".repeat(padX);
  const promptText = fitText("Ask AGY anything... (try /model, /effort, /mode, or @file)", innerW).padEnd(innerW, " ");
  const blankInner = " ".repeat(innerW);

  lines.push(
    indent +
      paint(theme.accent, theme.bgRaised, vBar) +
      paint(theme.textMuted, theme.bgRaised, `${pad}${promptText}${pad}`),
  );
  lines.push(
    indent +
      paint(theme.accent, theme.bgRaised, vBar) +
      paint(theme.textBase, theme.bgRaised, `${pad}${blankInner}${pad}`),
  );
  lines.push(
    indent +
      paint(theme.accent, theme.bgBase, capLeft) +
      paint(theme.bgRaised, theme.bgBase, capFill.repeat(promptW - 1)),
  );

  // Prompt Footer (pengukuran lebar eksak tanpa overflow pada terminal sempit)
  const sep = isMono ? "-" : "\u00b7";
  const idx = tick % SLIDE_FRAMES.length;
  const spinChar = SLIDE_FRAMES[idx];
  const spinColor = blendHex(theme.bgBase, theme.accent, SLIDE_LEVELS[idx % SLIDE_LEVELS.length]);
  const spinner = fg(spinColor, spinChar);
  const leftAgent = agyMode;
  const leftModel = ` ${sep} Gemini Neon (High) ${sep} high`;
  const rightPlain = `tab mode ${sep} ctrl+p commands`;
  const footerBudget = Math.max(8, promptW - 1);
  const fullLeftWidth = 1 + 1 + leftAgent.length + leftModel.length; // spinner selalu 1 sel terminal (walau UTF-16 surrogate pair length === 2)

  let footerContent;
  if (fullLeftWidth + 2 + rightPlain.length <= footerBudget) {
    const gap = footerBudget - fullLeftWidth - rightPlain.length;
    footerContent =
      `${spinner} ${fg(theme.textBase, leftAgent)}${fg(theme.textMuted, leftModel)}` +
      " ".repeat(gap) +
      fg(theme.textMuted, rightPlain);
  } else {
    const fittedModel = fitText(leftModel, Math.max(0, footerBudget - 2 - leftAgent.length));
    footerContent = `${spinner} ${fg(theme.textBase, fitText(leftAgent, Math.max(1, footerBudget - 2)))}${fg(theme.textMuted, fittedModel)}`;
  }
  lines.push(`${indent} ${footerContent}`);
  lines.push("");

  // Diff & Tool Pill Preview (menggunakan rawCols > 120 agar breakpoint split diff benar-benar aktif)
  const diffMode = rawCols > 120 ? "split" : "unified";
  const toolPrefix = isMono ? "<- Edit" : "\u2190 Edit";
  const toolHeader = fitText(`${toolPrefix} src/agy-bridge.ts (${diffMode} diff)`, promptW);
  lines.push(
    `${indent}${fg(theme.textMuted, toolPrefix)}${fg(theme.textBase, toolHeader.slice(toolPrefix.length))}`,
  );
  if (diffMode === "split") {
    const colW = Math.floor((promptW - 1) / 2);
    const leftCol = fitText(" - 14  mode: 'plan', effort: 'medium'", colW).padEnd(colW, " ");
    const rightCol = fitText(` + 14  mode: '${agyMode}', effort: 'high'`, promptW - colW - 1).padEnd(promptW - colW - 1, " ");
    lines.push(
      indent +
        paint(theme.error, theme.bgRaised, leftCol) +
        paint(theme.textMuted, theme.bgBase, isMono ? "|" : "\u2502") +
        paint(theme.diffAddFg, theme.diffAddBg, rightCol),
    );
  } else {
    const diffLine = fitText(` + 14  mode: '${agyMode}', effort: 'high' // agy acp --stdio`, promptW).padEnd(promptW, " ");
    lines.push(`${indent}${paint(theme.diffAddFg, theme.diffAddBg, diffLine)}`);
  }
  lines.push("");

  return lines.join("\n");
}

if (isStatic) {
  process.stdout.write(renderFrame(2) + "\n");
} else {
  let tick = 0;
  process.stdout.write("\x1b[?25l");
  const draw = () => {
    process.stdout.write("\x1b[H\x1b[2J" + renderFrame(tick++));
  };
  draw();
  const timer = setInterval(draw, 100);
  process.stdout.on("resize", draw);
  const cleanup = () => {
    clearInterval(timer);
    process.stdout.off("resize", draw);
    process.stdout.write("\x1b[?25h\n");
    process.exit(0);
  };
  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
}
```
