# Product Requirements Document (PRD) — AGY CLI New Skin

> **Dokumen Kebutuhan Produk** — Mendefinisikan cakupan, target pengguna, persyaratan fungsional & non-fungsional, arsitektur modul, roadmap implementasi, strategi QA, serta risiko untuk membangun *skin* / *design system* terminal editorial bagi **AGY CLI**, mengacu 1:1 pada spesifikasi teknis terverifikasi di [design.md](file:///c:/Users/farre/Downloads/agy%20cli%20new%20skin/design.md).

## Metadata Dokumen

| Properti | Nilai |
| --- | --- |
| **Nama Produk** | `agyui` (AGY CLI New Skin) |
| **Versi PRD** | `1.1.0` |
| **Versi Paket** | `v0.3.6` (single source of truth di `package.json` / `src/core/version.ts`) |
| **Status** | Finalized — Implemented & Verified (`typecheck` + default & `CI=true` test suite passing) |
| **Target CLI Host** | `agy.exe` `v1.6.4` (`C:\Users\farre\AppData\Local\agy\bin\agy.exe`, integrasi `agy acp --stdio` & `stream-json`) |
| **Runtime & UI Stack** | **Node.js `v24` + Ink `v8` (React 19 + Yoga Flexbox + TypeScript)** |
| **Referensi Desain Utama** | [design.md](file:///c:/Users/farre/Downloads/agy%20cli%20new%20skin/design.md) |
| **Baseline Visual Reference** | `@opencode/cli` `v2.6.7` (`opencode.exe`, PE32+ x64, `273,401,224` bytes) |
| **SHA-256 Baseline** | `0cdf1fac4df2697fee155a193063796b4c5fa95ab52afa68599c948c88f3482e` |
| **REA Evidence ID** | `ev_d0f52d13c4c7410aa0fc8694dbcad1704f783fce0e3a1de19717b195f2b02257` |

---

## 1. Ringkasan Eksekutif & Latar Belakang

### 1.1 Pernyataan Masalah (Problem Statement)
Antarmuka CLI tradisional dan TUI generik kerap menghadapi empat kelemahan utama:
1. **Visual bising dan kaku** — Penggunaan kotak garis tipis penuh (`┌─┐│└─┘`) di setiap elemen membuat layar terasa penuh sesak dan mengurangi keterbacaan konten utama (respons AI, kode, diff).
2. **Hilangnya *native scrollback*** — Aplikasi TUI *alt-screen* murni memutuskan hubungan dengan *scrollback buffer* terminal sehingga pengguna kehilangan kemudahan scroll, pencarian teks (`Ctrl+F`), dan seleksi copy-paste bawaan emulator.
3. **Degradasi buruk pada lingkungan terbatas** — Banyak TUI rusak (karakter *overflow*, simbol *tofu*/kotak kosong, atau warna kontras rendah) ketika dijalankan di pane sempit (`< 80` kolom), terminal 256-warna, SSH/CI, atau tanpa Nerd Font.
4. **Kelelahan visual saat proses panjang** — Spinner braille atau animasi kecepatan konstan yang terus berkedip agresif mengganggu fokus ketika LLM berpikir atau menjalankan *tool* selama puluhan detik.

### 1.2 Visi & Solusi Produk
**AGY CLI New Skin** adalah *editorial terminal UI design system* yang menggantikan gaya kotak tradisional dengan pengalaman terminal modern, tenang, dan adaptif. Implementasi mengadopsi lima pilar inti dari [design.md](file:///c:/Users/farre/Downloads/agy%20cli%20new%20skin/design.md):
1. **Borderless Raised Surfaces** — Hirarki elevasi dibangun lewat tangga luminansi permukaan (`base` → `raised.base` → `raised.high` → `raised.max`), bukan garis kotak penuh.
2. **Heavy Left Accent & Half-Block Optical Padding** — Garis vertikal tebal (`┃`) pada sisi aksen dan karakter *half-block* (`▀`, `▄`, `╹`) memberi *padding* optik setengah-baris agar proporsi kotak terasa presisi.
3. **Perceptual OKLCH/OKLab Color Engine** — Skala warna 9-step (`100`–`900`), *gamut clamping* OKLCH, kontras WCAG 2.1, adaptasi tema `system`, dan kuantisasi 256-warna berbasis jarak terboboti OKLab (`2·ΔL² + Δa² + Δb²`).
4. **1×1 Octant Adaptive Motion** — Spinner sub-piksel `1×1` berbasis Unicode Legacy Computing Octants/Sextants dengan *adaptive pacing* yang melambat mulus setelah 30 detik.
5. **Dual-Frontend & Graceful Degradation** — Mendukung mode **Fullscreen Alt-Screen**, **Mini Split-Footer** (*native scrollback*), dan **Mono Pure-ASCII** (`7-bit ASCII`) dalam satu sistem token terpadu.

---

## 2. Tujuan, Non-Tujuan & Metrik Keberhasilan (Goals, Non-Goals & KPIs)

### 2.1 Goals (G1–G8)

| ID | Tujuan | Deskripsi Ringkas |
| --- | --- | --- |
| **G1** | **3 Mode Frontend Terpadu** | Menyediakan Fullscreen Alt-Screen TUI (`agyui`), Mini Split-Footer (`agyui --mini`, `footerHeight: 4`) dengan *native scrollback*, dan mode `mono` pure-ASCII (`agyui --mono`, `[A]`) yang berbagi token & logika inti yang sama (termasuk transisi runtime `/mini`). |
| **G2** | **Semantic Color & Theme Engine** | Menerapkan sistem token 9-step (`100`–`900`) untuk tema default `agy-opencode` (alias `opencode`, Dark & Light), surface overrides (`@dialog`, `@footer`), 35 tema bawaan + tema JSON kustom, serta mesin warna OKLCH/WCAG/OKLab. |
| **G3** | **Signature Visual Primitives** | Menghadirkan `SplitBorder` (`┃`), *Half-Block Optical Padding* (`▀`/`▄`/`╹`), logo pixel-art pelangi Antigravity `"A"` (`12×5` half-block rows di `AgyLogo.tsx` & `preview.mjs`), serta matriks logo blok 3D (`LOGO_AGY_FULL` / `LOGO_AGY_COMPACT` / `LOGO_OPENCODE_*`) sebagai identitas visual khas. |
| **G4** | **Responsive Multi-Pane Layout & Slots** | Menjamin tata letak responsif pada Home, Session, dan Mini dengan *breakpoint* `> 120` col, Right Pane multi-mode (`sidebar`/`panel`/`terminal`), 9 lapis `zIndex`, dan 9 UI Plugin Slots. |
| **G5** | **Micro-Interactions & Sonic Attention** | Menerapkan 20 preset spinner `1×1` + *adaptive pacing*, `title_shimmer` `60 FPS`, ikon geometris tanpa Nerd Font, dan 5 trigger audio notifikasi perhatian. |
| **G6** | **Standalone Preview & Testability** | Menyediakan *harness* `preview.mjs` zero-dependency yang dapat diuji secara otomatis pada matriks lebar × mode (`--light`, `--mono`, `--mode=auto|plan|accept-edits`) serta mudah diverifikasi di TTY nyata. |
| **G7** | **Integrasi Non-Invasif ke AGY CLI v1.6.4** | Menghubungkan seluruh tampilan OpenCode-style ke `agy.exe` `v1.6.4` melalui protokol resmi `agy acp --stdio` (JSON-RPC 2.0), fallback `stream-json` (NDJSON), dan *control-plane CLI queries* (`models`, `agents`, `conversations`, `agentview`, `usage`, `mcp`, `plugin`, `server`). |
| **G8** | **Interaksi Kursor Mouse Menyeluruh** | Memastikan setiap elemen UI interaktif di mode Fullscreen (Home, Session, `PromptBox`, Sidebar, Transcript, serta seluruh overlay/modal) dapat dioperasikan dengan kursor mouse melalui SGR 1006 (*hover*, klik, Shift/right-click, & *scroll wheel*), dengan opsi `/mouse off` / `--no-mouse` untuk seleksi drag native dan preservasi *native scrollback* pada mode `--mini`. |

### 2.2 Non-Goals (NG1–NG6)

| ID | Non-Tujuan | Alasan |
| --- | --- | --- |
| **NG1** | Mengubah backend LLM / orchestrator / *agent loop* | Proyek ini berfokus pada lapisan presentasi & interaksi terminal (UI skin), bukan logika inferensi AI. |
| **NG2** | Membangun GUI desktop atau web Electron | Target produk murni CLI/terminal berbasis ANSI/OpenTUI. |
| **NG3** | Mewajibkan Nerd Font untuk ikon inti | Ikon status, tool, dan onboarding harus menggunakan Unicode standar + fallback ASCII agar *zero-config* di terminal mana pun. |
| **NG4** | Menonaktifkan *native scrollback* pada mode `mini` | Menjaga *scrollback*, pencarian, dan seleksi bawaan terminal adalah nilai jual utama mode Mini Split-Footer. |
| **NG5** | Mengubah protokol MCP atau mekanisme eksekusi *tool* | Skin hanya merender status, diff, permission, dan form dari *event* yang sudah ada. |
| **NG6** | Memodifikasi atau mem-patch binary `agy.exe` | Seluruh skin berjalan sebagai *frontend wrapper* eksternal di atas *transport* resmi `acp --stdio` dan `stream-json`. |

### 2.3 Success Metrics / KPIs

| Metrik | Target Keberhasilan | Metode Pengukuran |
| --- | --- | --- |
| **Zero Horizontal Overflow** | `0` baris melebihi lebar kolom terminal pada rentang `24..140` col (`{24, 38, 44, 50, 80, 120, 140}`) | Pengujian otomatis `preview.mjs --static` lintas 21 kombinasi lebar × mode |
| **Pure-ASCII Compliance (`--mono`)** | `0` karakter non-ASCII (`> 0x7E` di luar kontrol `\t\r\n`) | Regex audit pada output stripped-ANSI mode `--mono` |
| **Token Resolution Integrity** | `100%` resolusi pada 6 kombinasi `mode × surface` (`dark/light` × `base/dialog/footer`), `0` unresolved `$ref`, `0` *stack overflow* akibat circular alias | Suite unit test `tokens.ts` (termasuk pengujian *cycle detection*) |
| **Color Math Stability** | `0` output `NaN` pada `#000000`, `#ffffff`, dan input *out-of-gamut* di `color-engine.ts` | Suite unit test `color-engine.ts` |
| **Frame Rate & Smoothness** | Target `30 FPS`, maksimum `60 FPS` (shimmer & animasi aktif) | Profiling loop render OpenTUI / timer interval |
| **Aksesibilitas Kontras** | Memenuhi rasio kontras **WCAG 2.1** untuk pasangan teks utama/muted terhadap permukaan kanvas | Audit otomatis via fungsi contrast ratio `color-engine.ts` |
| **Clean Terminal Exit** | `100%` pemulihan kursor (`\x1b[?25h`) dan pembersihan listener/timer pada `SIGINT`/`SIGTERM` | Smoke test keluar paksa di TTY nyata & simulasi sinyal |

---

## 3. Target Pengguna & Personas

| Persona | Lingkungan Terminal | Kebutuhan Utama | Pain Points Saat Ini |
| --- | --- | --- | --- |
| **1. Power Developer (TrueColor Wide Terminal)** | Windows Terminal, WezTerm, Ghostty, Kitty (`> 120` col, TrueColor, font modern) | *Split diff* berdampingan, *auto-sidebar* (`42` col), *embedded PTY terminal* di right pane, visual editorial bersih & animasi `title_shimmer` halus. | Kotak TUI berlapis yang penuh garis mengganggu pembacaan kode & diff; spinner kasar melelahkan mata pada sesi coding panjang. |
| **2. Split-Pane / Tmux / SSH Engineer** | Tmux, screen, pane IDE sempit (`44–80` col), koneksi SSH jarak jauh | Mode **Mini Split-Footer** (`footerHeight: 4`) yang menjaga *native scrollback*, *diff* `unified` yang otomatis adaptif, *padding* responsif (`width < 44 ? 1 : 2`), dan copy-paste mulus. | Alt-screen memutus history terminal dan copy-paste native; header/footer panjang terpotong atau *wrap* berantakan di pane sempit. |
| **3. Legacy / CI / Accessibility User** | Terminal 256-warna, Windows Console lama, output log CI, pengguna sensitif gerak | Kuantisasi warna OKLab 256-color otomatis, mode `--mono` pure-ASCII (`+-|`, `[A]`), mode `animations: false` (`[⋯]` / `DIM`), dan ikon geometris tanpa Nerd Font. | Simbol *tofu*/rusak, warna pudar atau tak terbaca pada palet 256-warna, serta animasi berkedip konstan tanpa opsi *reduced motion*. |

---

## 4. Persyaratan Fungsional (Functional Requirements)

### FR-01 — Dual-Frontend, Mode `mono` & 9 UI Plugin Slots
- **Prioritas:** `P0`
- **Referensi Desain:** `design.md` §1 (`frontend-modes.ts`)
- **Spesifikasi Kebutuhan:**
  1. **Fullscreen Alt-Screen (`agyui`, `FULLSCREEN_RENDERER_CONFIG`):** `screenMode: "alt-screen"`, `clearOnShutdown: true`, `mono: false`.
  2. **Mini Split-Footer (`agyui --mini`, `MINI_SPLIT_FOOTER_CONFIG`):** `screenMode: "split-footer"`, `footerHeight: 4`, `externalOutputMode: "capture-stdout"`, `consoleMode: "disabled"`, `clearOnShutdown: false`, `mono: false`. Output stream dicetak ke *native scrollback* melalui `writeToScrollback`. Mendukung toggle runtime `/mini` (`\x1b[?1049l` / `\x1b[?1049h`) yang disinkronkan ke `cli.tsx` saat keluar/`SIGINT`/`SIGTERM`.
  3. **Mono Pure-ASCII (`agyui --mono`):** Transliterasi seluruh karakter non-ASCII (`> 0x7E`) ke 7-bit ASCII via `monoSanitize` menggunakan `PREFIX_ASCII_MAP` dan `GENERAL_ASCII_MAP`, border menggunakan `ASCII_BORDER_CHARS` (`+`, `-`, `|`), dan header Mini menggunakan `formatMiniHeader` (`brand` default `"agy mini"`, prefix `[A]`) dengan pemangkasan path adaptif (`…/dir/tail` atau `.../dir/tail`).
  4. **9 UI Plugin Slots (Fullscreen TUI):** `app`, `home.footer`, `prompt.footer`, `prompt.footer.status`, `prompt.footer.file`, `session.composer.top`, `session.panel`, `sidebar.content`, `sidebar.footer`.
- **Acceptance Criteria (AC):**
  - Mode `alt-screen` membersihkan buffer saat keluar; mode `split-footer` menyisakan riwayat percakapan di *native scrollback* terminal dengan area composer terkunci `4` baris.
  - `monoSanitize` menghasilkan `0` karakter di luar `[\t\n\x20-\x7e]` untuk seluruh simbol tabel (`→`, `←`, `✱`, `⚙`, `✖`, `✗`, `◈`, `◉`, `⟳`, `·`, `—`, `…`, `↑`, `↓`, `☐`, `☑`, `─`, `│`, `┃`).
  - `formatMiniHeader` tidak pernah mengembalikan `label.length + metadata.length > width` saat `width >= 0`.
  - Seluruh 9 nama slot terdaftar dan dapat diisi ekstensi tanpa memodifikasi komponen shell inti.

### FR-02 — Design Token System, 35 Built-in Themes & Perceptual Color Engine
- **Prioritas:** `P0`
- **Referensi Desain:** `design.md` §2 (`tokens.ts`, `color-engine.ts`)
- **Spesifikasi Kebutuhan:**
  1. **Skala 9-Step Hue (`100`–`900`):** Tema default `agy-opencode` (`AGY_OPENCODE_THEME`, alias `OPENCODE_THEME_V2`) identik 1:1 dengan palet `opencode` v2 (`zr`) untuk Dark (`neutral.900 = #080808`, `neutral.700 = #141414`, `neutral.600 = #202020`, `neutral.500 = #303030`, `blue.400 = #7699fe`) dan Light (`neutral.900 = #ffffff`, `neutral.700 = #f2f2f2`, `neutral.600 = #eeeeee`, `neutral.500 = #e6e6e6`, `blue.400 = #6c8ffe`).
  2. **Semantic Tokens & Surface Overrides:** Mendukung `background.*`, `text.*` (dengan fallback runtime `text.faint` → `text.muted`), `action`, `formfield`, `feedback`, `diff`, `syntax`, `markdown`, serta override permukaan `@dialog` dan `@footer`.
  3. **Custom Override & Cycle Protection:** `resolveTheme` menerima parameter `customOverride` parsial; `getByPath` menggunakan `seen`-set untuk melempar error bersih pada kasus `Circular token reference` maupun `Circular hue alias` tanpa *stack overflow*.
  4. **Katalog 35 Built-in Themes + Custom JSON:** `32` tema di `Pe` ditambah `opencode` (`agy-opencode`), `opencode-classic`, dan `system`, serta pemuat file JSON tema kustom.
  5. **Color Math Engine (`color-engine.ts`):** Konversi OKLCH ↔ sRGB dengan *gamut clamping*, kalkulasi rasio kontras WCAG 2.1, tema adaptif `system` (deteksi luminansi `0.299R + 0.587G + 0.114B > 0.5` + *12-step neutral ramp* dengan penjagaan terhadap pembagian nol pada `#000000`/`#ffffff`), serta kuantisasi 256-warna berbasis jarak terboboti OKLab (`2·ΔL² + Δa² + Δb²`).
- **Acceptance Criteria (AC):**
  - Semua 6 kombinasi `mode × surface` (`dark/light` × `base/dialog/footer`) ter-resolve 100% menjadi nilai warna valid tanpa tersisa token `$` (seperti `$hue.*` atau `$text.*`).
  - Kasus siklus alias seperti `hue.accent: "$hue.interactive"` dan `hue.interactive: "$hue.accent"` melempar error eksplisit (bukan `RangeError: Maximum call stack size exceeded`).
  - `customOverride` parsial (misal menimpa `@dialog.background.base`) hanya memodifikasi cabang yang ditarget tanpa merusak token lain.
  - `generateSystemNeutralRamp` pada `#000000` dan `#ffffff` (mode dark maupun light) menghasilkan 12 warna RGB *finite* di `[0, 1]` tanpa `NaN`.

### FR-03 — Signature Visual Primitives & Brand Identity
- **Prioritas:** `P0`
- **Referensi Desain:** `design.md` §3 (`primitives.ts`, `PromptBox.tsx`)
- **Spesifikasi Kebutuhan:**
  1. **Border Primitives:** `EMPTY_BORDER` (`_E`, semua sisi kosong/spasi) dan `SPLIT_BORDER` (`Za`, `border: ["left", "right"]`, `vertical: "┃"`).
  2. **Prompt Box, Plan & Build UX & Optical Bottom Cap (`PromptBox.tsx`):** Kotak utama `be` hanya memakai `border: ["left"]` dengan `bottomLeft: "╹"` yang diwarnai sesuai `--mode` AGY (`auto`/`Build`: `blue`, `plan`/`Plan`: `purple`, `accept-edits`: `green`), mendukung toggle cepat **`Tab`** antara **`Build`** (`auto`) dan **`Plan`** (`plan`), perintah **`/plan`** & **`/build`**, serta *clickable Plan handoff bar* saat di mode Plan. Membungkus area input (`background.raised.base`), diikuti *nested cap* `yt` (`height: 1`, `border: ["left"]`, `vertical: "╹"`) yang membungkus `xt` (`height: 1`, `border: ["bottom"]`, `horizontal: "▀"`) untuk menciptakan *padding* optik setengah-baris.
  3. **Identitas Logo Antigravity (`AgyLogo.tsx` & `primitives.ts`):** Tampilan utama (`AgyLogo.tsx` dan `preview.mjs`) merender **logo pixel-art pelangi Antigravity `"A"`** (`12×5` baris *half-block* `▀`/`▄` bergradasi warna) dengan degradasi kompak `< 14` col (`▪ AGY`) dan mode `--mono` (`[A]`). Modul `src/core/primitives.ts` tetap menyimpan matriks logo blok 3D (`LOGO_AGY_FULL` `25` col, `LOGO_AGY_COMPACT`, serta baseline `LOGO_OPENCODE_FULL` / `LOGO_OPENCODE_COMPACT`) dengan 3 marker kontrol (`_`, `^`, `~`) dan dukungan hex **3-digit maupun 6-digit** di `renderLogoLineAnsi`.
  4. **Degradasi Logo:** Otomatis turun ke mode kompak/label saat terminal `width < 14` (pixel mark `"A"`) atau `width < 29` (logo blok `25` col), serta `--mono` (`[A]`).
- **Acceptance Criteria (AC):**
  - `renderLogoLineAnsi("█", "#fff", "#000")` memancarkan kode ANSI TrueColor `38;2;255;255;255` (bukan salah parse ke `#000fff`).
  - Di layar `PromptBox`, sisi kanan tidak memiliki border garis, sisi kiri memakai `┃` berwarna aksen agent, dan baris penutup membentuk sudut `╹▀` sejajar secara optik.
  - Pada lebar terminal `< 42` atau `--mono`, logo tidak terpotong atau *wrap* ke baris baru.

### FR-04 — Layout 3 Layar, Responsive Breakpoints & Z-Index Stack
- **Prioritas:** `P0`
- **Referensi Desain:** `design.md` §4 (`layout.ts`)
- **Spesifikasi Kebutuhan:**
  1. **Home Screen:** Terpusat secara vertikal (`flexGrow: 1` atas/bawah), Prompt `maxWidth: 75` col, *padding* horizontal responsif `width < 44 ? 1 : 2`, dan slot `home.footer`.
  2. **Session Screen:**
     - **Sidebar:** Lebar default `42` col (`gE = 42`), di-*clamp* pada rentang `[5..72]` dan `<= totalWidth - 44`. Menampilkan informasi AGY (`agy usage` kuota + sparkline, status `agy mcp` / `agy plugin`, status `agy server`, dan file termodifikasi).
     - **Min Main Content Width:** `width >= sidebar + 64`.
     - **Right Pane Multi-Mode:** Mendukung pergantian antara `sidebar`, `panel` (termasuk tampilan `agy agentview`), dan `terminal` (*embedded PTY terminal*).
     - **Panel Inline Threshold (`PANEL_INLINE_THRESHOLD = 108`):** Di bawah `108` col, right pane (`info`/`agents`/`shell`) otomatis beralih ke mode **fullscreen** (menyembunyikan composer utama, menampilkan kontrol **`esc`** yang dapat diklik pada *tab bar*, mendukung keluar via **`Esc`**/`Ctrl+B`, dan otomatis mengalah sementara saat **`PermissionDock`** aktif agar pengguna tidak pernah terblokir). Saat terminal melebar kembali ke `>= 108` col, layout kembali ke *inline side-by-side*.
     - **Wide Breakpoint (`> 120` col):** Mengaktifkan *auto-sidebar* (`session.sidebar === "auto"`) dan mengalihkan diff viewer dari `unified` ke `split`.
  3. **Mini Split-Footer:** Area sticky footer tetap setinggi `4` baris (`De = 4`) di atas *native scrollback*.
  4. **Hierarki 9 Lapis Z-Index:**
     - `1` — Sticky Header / Diff File Bar
     - `1000` — Prompt Composer (`Home`)
     - `2000` — Inline Form / Question / Permission Overlay
     - `2400` — Transparent Click-Outside Backdrop
     - `2500` — Context Palette / Secondary Overlay
     - `2600` — Toast Notification (`oH`), Popover (`go`) & Diff File Menu
     - `3000` — Modal Dialog (`lH`)
     - `5000` — Bottom Floating Status Banner
     - `10000` — Data Migration Progress Banner & Reconnection Modal
- **Acceptance Criteria (AC):**
  - Fungsi layout di `layout.ts` menghasilkan mode `split` hanya saat lebar efektif `> 120` col, dan `unified` pada `<= 120` col.
  - Lebar sidebar tidak pernah melanggar batas `[5..72]` maupun menyisakan ruang konten utama `< 44` col (atau `< sidebar + 64` pada *auto-sidebar*).
  - Urutan tumpukan `zIndex` konsisten tepat dengan 9 nilai binary (`1`, `1000`, `2000`, `2400`, `2500`, `2600`, `3000`, `5000`, `10000`).

### FR-05 — Overlay Components: Modal Dialog, Toast & Popover
- **Prioritas:** `P0`
- **Referensi Desain:** `design.md` §4.3–§4.4 (`Overlays.tsx`)
- **Spesifikasi Kebutuhan:**
  1. **`ModalDialog` (`lH`):** `zIndex: 3000`, backdrop scrim menggunakan `RGBA.fromInts(0, 0, 0, 150)` (~59% gelap, bukan string CSS invalid), posisi vertikal `paddingTop = centered ? 0 : height / 4`, preset lebar `medium: 60` / `large: 88` / `xlarge: 116` (di-*clamp* `terminal.width - 2`), memakai surface override `@dialog`, dan judul memakai `attributes={TextAttributes.BOLD}`.
  2. **`ToastNotification` (`oH`):** `zIndex: 2600`, posisi `top: 1, right: 2`, `border: ["left", "right"]` dengan `SPLIT_BORDER.customBorderChars` (`┃`), `maxWidth: min(60, w - 6)`, *inner surface* `background.raised.high`, teks pesan `fg: text.base`, *auto-dismiss* `5000ms` yang berhenti saat *mouse hover* (*hover-to-pause*), serta indikator `pendingCount` antrean toast dan tombol aksi (`› Label` / `x`).
  3. **`Popover` (`go`):** `zIndex: 2600`, `width: 42`, `bottom: 1, left: -1`, `padding: [1, 2]`, `background.raised.base`.
- **Acceptance Criteria (AC):**
  - Scrim modal dirender semi-transparan (`alpha = 150 / 255`), tidak pernah jatuh menjadi hitam solid 100%.
  - Toast memakai border tebal `┃` di kiri & kanan (bukan `│` tipis) dan tidak tertukar posisinya dengan Migration Banner (`zIndex: 10000`, `border: ["left"]`).
  - Saat `ModalDialog` terbuka di atas `ToastNotification` maupun `Popover`, modal selalu berada di depan (`3000 > 2600`).

### FR-06 — Motion Engine: 1×1 Octant Spinners & Title Shimmer
- **Prioritas:** `P1`
- **Referensi Desain:** `design.md` §5.1–§5.2 & §5.5 (`motion.ts`)
- **Spesifikasi Kebutuhan:**
  1. **Generator Octant (`Vx`):** Memetakan seluruh `256` nilai bitmask 8-bit (`0..255`, grid `2×4` dalam `1` sel) ke blok Unicode 16.0 Legacy Computing Supplement (`U+1CD00`) beserta `26` *exception codepoints* (`U+2580–259F`, `U+1FBE6`/`U+1FBE7`, dsb.).
  2. **20 Preset Spinner:** Mencakup preset default `block-soft-slide` (10 frame octant + alpha breathing `[0.55, 0.85, 1.0, 0.85, 0.55, ...]`), `seed` (`▪` cosine breathing 40-frame + 80-frame cubic intro), `seed-settle` (`once: true`), `dots`, `arcs`, `quadrants`, `line`, serta seluruh preset blok/geometris lain dari `design.md`.
  3. **Adaptive Pacing Curve:** Setelah `elapsed > 30000ms`, kecepatan melambat mulus menggunakan integral polinomial `d³ - d⁴/2` (`seed`: `1.25× → 0.50×`; preset blok seperti `block-soft-sweep`/`block-low-comet`: `1.20× → 0.96×`). Menangani nilai `elapsedMs` negatif secara aman.
  4. **Title Shimmer (`title_shimmer`):** Periode sapuan `1200ms` (`Vj`), *blend fade* `240ms` (`G1t`), *arrival cross-fade* `450ms` (`$j`) dengan *feather* `4` kolom (`y2`), Perlin quintic *smootherstep*, *parabolic ease-in-out*, dan pita komet asimetris (`lead: 4`, `trail: 18`) pada `60 FPS`.
  5. **Reduced Motion Fallback:** Saat `animations: false`, `title_shimmer` jatuh ke atribut `DIM` dan spinner/running state memakai fallback statis (`▪` atau `[⋯]`).
- **Acceptance Criteria (AC):**
  - `Vx(mask)` menghasilkan tepat `256` karakter unik untuk `mask` `0..255`.
  - Total preset terdaftar adalah `20`, dengan `seed-settle` berhenti di frame akhir (`complete === true`) karena `once: true`.
  - Kecepatan efektif `seed` pada `t = 60000ms` lebih lambat dibandingkan `t = 5000ms` sesuai rasio `0.50×` vs `1.25×`.
  - Perhitungan lebar tampilan terminal untuk glyph octant *surrogate pair* (`\u{1FBE6}`, `\u{1FBE7}`) dihitung sebagai `1` sel (bukan `2` dari `.length` UTF-16).

### FR-07 — Minimal Geometric Iconography & Sonic Attention Design
- **Prioritas:** `P1`
- **Referensi Desain:** `design.md` §5.3–§5.5 (`motion.ts`)
- **Spesifikasi Kebutuhan:**
  1. **Katalog Ikon Geometris (`ICONS`):** Wajib menyediakan `✓` (`U+2713`), `×` (`U+00D7`), `✕` (`U+2715`, dismiss), `✗` (`U+2717`), `↻` (`U+21BB`), `●` (`U+25CF`), `⦿` (`U+29BF`), `○` (`U+25CB`), `▪` (`U+25AA`), `▫` (`U+25AB`), `⬖` (`U+2B16`, onboarding), `•` (`U+2022`), `⋯` (`U+22EF`, reduced motion), `← Edit`, `# Wrote` / `# Created`, `!`, dan `?`, masing-masing dengan padanan fallback `mono` (`OK`/`*`, `x`, `!`, `o`, `[A]`, `-`, `[...]`, `<- Edit`).
  2. **5 Audio Attention Triggers:**
     - `default` / `done` → `bip-bop-01-ga21wr3r.mp3` (`4,574 B`)
     - `question` → `bip-bop-03-kgfd4rq4.mp3` (`4,186 B`)
     - `permission` → `staplebops-06-rz29m246.mp3` (`4,971 B`)
     - `error` → `nope-03-2z8weyjw.mp3` (`3,820 B`)
     - `subagent_done` → `yup-01-30ecpeh9.mp3` (`4,418 B`)
  3. **Kontrol Audio:** Dipicu hanya bila `attention.sound` aktif, dengan volume di-*clamp* pada rentang `[0, 1]` via `attention.volume`.
- **Acceptance Criteria (AC):**
  - Seluruh ikon di `ICONS` (termasuk `⬖`, `✕`, `⋯`) memiliki entri Unicode dan fallback ASCII non-kosong.
  - Sound dispatcher memetakan 6 event (`default`, `done`, `question`, `permission`, `error`, `subagent_done`) ke 5 aset yang benar dan bersifat *no-op* aman bila `attention.sound === false` atau audio backend tidak tersedia.

### FR-08 — Rich Content Rendering & Zero-Dependency Preview Harness
- **Prioritas:** `P1` (`preview.mjs`) / `P2` (rich content renderers penuh)
- **Referensi Desain:** `design.md` §6 (`preview.mjs`) & ringkasan kapabilitas §1/§4
- **Spesifikasi Kebutuhan:**
  1. **Standalone Preview (`preview.mjs`):** Berjalan langsung dengan `node preview.mjs` tanpa `npm install`; mendukung flag `--light`, `--mono`, `--mode=auto|plan|accept-edits`, dan `--static`; membaca `process.stdout.columns || Number(process.env.COLUMNS) || 80`; merespons `resize` terminal; menggunakan lebar mentah `> 120` untuk mengaktifkan preview *split diff* (bukan nilai yang sudah di-*clamp*); menampilkan logo `LOGO_AGY_FULL` (`25` col) dan aksen warna mode AGY; serta memulihkan kursor `\x1b[?25h` saat `SIGINT`/`SIGTERM`.
  2. **Rich Content Integration (Target Fase Lanjutan):** Dukungan *syntax highlighting* Tree-sitter, *Markdown grid table* (`cellPaddingX: 1`), renderer Unicode LaTeX/Math & diagram Mermaid, serta *Braille sparkline* (`23` kolom).
- **Acceptance Criteria (AC):**
  - `node preview.mjs --static` dengan `COLUMNS=140` menampilkan `(split diff)` dan dengan `COLUMNS=50..120` menampilkan `(unified diff)`.
  - `--mode=plan` menerapkan aksen ungu (`#a383e2` dark / `#9d78df` light) dan `--mode=accept-edits` menerapkan aksen hijau (`#9ee77a` dark / `#62ec62` light).
  - `node preview.mjs --mono --static` tidak memancarkan escape warna ANSI maupun karakter non-ASCII.
  - Saat diuji pada 7 lebar terminal (`24`, `38`, `44`, `50`, `80`, `120`, `140`) × mode (`dark`, `--light`, `--mono`, `--mode=*`), tidak ada satu pun baris yang melebihi `columns`.

### FR-09 — Integrasi Backend AGY CLI (`agy-bridge.ts`)
- **Prioritas:** `P0`
- **Referensi Desain:** `design.md` §1.4 (`agy-bridge.ts`)
- **Spesifikasi Kebutuhan:**
  1. **Transport Utama & Fallback:** Mendukung *spawn* non-invasif `agy acp --stdio` (JSON-RPC 2.0 ACP) sebagai transport utama dan `agy -p --input-format stream-json --output-format stream-json` (NDJSON bidirectional) sebagai transport fallback.
  2. **Pemetaan Argumen Resmi `agy.exe` v1.6.4:** `buildAgyAcpArgs` dan `buildAgyStreamJsonArgs` harus meneruskan opsi sesi dengan tepat (`--mode`, `--effort`, `--model`, `--agent`, `--add-dir`, `--conversation`, `--continue`, `--project`, `--sandbox`, `--dangerously-skip-permissions`, `--server` / `--no-server`).
  3. **Aksen Mode & Badge Keamanan:** `AGY_MODE_ACCENT` memetakan `auto` → `blue`, `plan` → `purple`, `accept-edits` → `green`; `AGY_FLAG_BADGES` memetakan `--sandbox` → `orange` dan `--dangerously-skip-permissions` → `red` (`unsafe`).
  4. **Parser Event Defensif & Pemetaan Audio:** `parseAgyNdjsonLine` mengonversi baris NDJSON ke *discriminated union* `AgyUiEvent` (`text_delta`, `reasoning_delta`, `tool_start`, `tool_diff`, `permission_request`, `usage_update`, `turn_done`, `error`) dengan pengembalian `null` yang aman untuk baris kosong/JSON rusak; `mapAgyEventToSound` memetakan `turn_done` → `done`, `permission_request` → `permission`, dan `error` → `error`.
  5. **Control-Plane CLI Queries & Slash Commands:** Menggunakan subcommand resmi `agy models`, `agy agents`, `agy conversations`, `agy agentview`, `agy usage`, `agy mcp`, `agy plugin`, dan `agy server` untuk mengisi modal selector (termasuk **MCP modal** interaktif dengan toggle connect/disconnect via `Space`/klik), command palette, sidebar, serta perintah `/agents`, `/plugins`, `/server`, dan `/doctor`.
  6. **Flag Sesi End-to-End di `src/cli.tsx`:** Mendukung `--agent`, `--add-dir` (repeatable), `--conversation` (alias `--resume`/`-r`), `--project`, `--server`, `--no-server`, `-v`/`--version` (tersinkron dengan `package.json`), dan `-h`/`--help`.
- **Acceptance Criteria (AC):**
  - `buildAgyAcpArgs` selalu diawali `["acp", "--stdio"]` dan meneruskan `--add-dir`, `--agent`, `--sandbox`, `--dangerously-skip-permissions` tanpa flag duplikat/salah.
  - `buildAgyStreamJsonArgs` selalu diawali `["-p", "--input-format", "stream-json", "--output-format", "stream-json"]` dan meneruskan `--server` (`attach`) atau `--no-server` (`embedded`) secara akurat.
  - `parseAgyNdjsonLine` tidak pernah melempar *exception* pada input string kosong atau JSON korup, serta mem-parse seluruh 8 tipe `AgyUiEvent` dengan benar.

### FR-10 — Interaksi Kursor Mouse Menyeluruh (Universal Mouse Interactivity, SGR 1006)
- **Prioritas:** `P0`
- **Referensi Implementasi:** `src/core/mouse.ts`, `src/core/composer.ts`, `src/components/PromptBox.tsx`, `src/components/Sidebar.tsx`, `src/App.tsx`
- **Prinsip Utama:** **Setiap elemen UI interaktif di mode Fullscreen wajib dapat berinteraksi penuh dengan kursor mouse** (*hover* dengan umpan balik visual, klik kiri, Shift+klik / klik kanan kontekstual, dan *scroll wheel*) dengan koordinat presisi berbasis pengukuran layout Yoga (`measureElement`) agar tetap akurat di dimensi terminal ganjil maupun setelah *resize*. Setiap kontrol, widget, atau *bar* interaktif baru yang ditambahkan di masa depan wajib langsung mendukung interaksi kursor mouse secara *default*.
- **Cakupan Wajib:**
  1. **`PromptBox` (Home & Session):**
     - **Area input (*text box*):** *hover* menyorot permukaan latar (`raised.high`), *half-block cap* (`▀`), dan teks *placeholder* (`bold` pada `--mono`); klik memfokuskan composer (keluar dari `shell`/`find`), membuka pratinjau *chip* `[Pasted N lines]` jika terkena *chip*, dan memindahkan kursor teks tepat ke `(row, col)` visual yang diklik (termasuk baris kosong & *hard-wrap*); *scroll wheel* pada input multi-baris menggerakkan kursor secara vertikal.
     - **Footer `PromptBox`:** seluruh kontrol — `▪ mode` (termasuk awalan ikon/indikator), `model`, `effort`, `tab mode`, dan `ctrl+p commands` — memiliki *hit-span*, *hover highlight* (`accentColor` / `inverse` pada `--mono`), dan aksi klik (`cycleMode()`, Model Picker, Effort Picker, Command Palette).
  2. **Sidebar & Right Pane:** tab (`info`, `agents`, `shell`, `^]`), judul sesi (`/sessions`), segmen terpisah `mode` / `effort` / `diff`, `model`, `transport`, `thinking` (*toggle* visibilitas), `context` (rincian penggunaan), header & bucket `Quota` + *hover* sampel titik sparkline Braille, header & item `MCP`, daftar `Modified` files (klik melampirkan `@path`, Shift+klik / klik kanan membuka pratinjau `git diff`), daftar percakapan di tab `agents` (hover, klik resume, *scroll wheel*), dan area `shell` (klik fokus & *scroll wheel*).
  3. **Transcript & Konten Kaya:** *scroll wheel* berbasis baris (*non-yanking sticky scroll* saat sedang membaca ke atas), klik & *drag* jalur *scrollbar* vertikal 1-kolom, *hover* & klik *pill* `↓ New messages` / `[scrolled -NL]` untuk kembali ke bawah, *badge* klik `[#N copy]` pada header setiap blok kode, *footer* diff yang dapat di-*expand*/*collapse*, serta *chip* `▸ Thinking · Ctrl+O` / header `▾ Thinking` yang dapat di-*toggle*.
  4. **Overlay, Popover, Find Bar, Bottom Status Bar, Antrean & Banner:** `ModalPicker` (termasuk live preview `/theme`, *hover*, *scroll wheel*, klik opsi, *hover* & klik `esc` atau di luar modal untuk menutup), `ShortcutsModal` & `PreviewModal` (*scroll wheel*, *hover* & klik tutup/luar, serta klik `e expand inline` pada pratinjau *paste*), `AutocompletePopover` (hover & klik item `/` / `@` / argumen), `PermissionDock` (hover & klik tombol `[1]`–`[N]`), *chip* `Queued (N)` (*hover* & klik mengembalikan prompt terbaru ke composer), `Find` bar `Ctrl+F` (*hover* & klik input, `Enter/n next`, `N prev`, `Esc close`), *bottom status bar* (*hover* & klik `git`, `cwd`, `theme`, `transport`, `diff`, `update`), `ToastNotification` (*hover-to-pause* & klik untuk menutup tanpa *click-through*), dan banner *preflight* `[dismiss]` (tanpa menggeser koordinat Sidebar).
  5. **Kompatibilitas, Keamanan Stream & *Escape Hatch*:**
     - Pelacakan SGR 1006 (`\x1b[?1000h\x1b[?1003h\x1b[?1006h`) hanya aktif pada mode **Fullscreen** (mode `--mini` tetap menjaga *native scrollback*).
     - Urutan escape SGR dicegat di `attachStdinInterceptor` sebelum masuk ke `useInput` Ink agar tidak ada fragmen `[<...` yang bocor ke input prompt, modal, atau shell.
     - Pelacakan mouse wajib dimatikan bersih (`\x1b[?1006l\x1b[?1003l\x1b[?1000l`) saat keluar, `SIGINT`/`SIGTERM`, membuka editor eksternal (`$EDITOR`), berpindah ke `--mini`, maupun saat `/mouse off` / `--no-mouse` diaktifkan.
     - Paritas keyboard penuh dan kepatuhan *pure 7-bit ASCII* pada mode `--mono` tetap terjaga.
- **Acceptance Criteria (AC):**
  - Pada layar **Home** maupun **Session** — termasuk dimensi terminal ganjil (mis. `119×27`) — *hover* dan klik pada *text box*, `mode` (`plan`), `model`, `effort`, *badge* keamanan, `tab mode`, dan `ctrl+p commands` tepat sasaran tanpa pergeseran koordinat.
  - Seluruh elemen interaktif di Sidebar (termasuk saat banner *preflight* tampil), Transcript (termasuk *drag* scrollbar, *toggle* thinking chip/header), `PermissionDock`, `AutocompletePopover`, `Queued`, `Find` bar, *bottom status bar*, banner *preflight*, `ToastNotification` (*hover-to-pause* & klik tutup tanpa *click-through*), dan seluruh Modal (`ModalPicker`, `ShortcutsModal`, `PreviewModal` + `e expand inline`) merespons *hover*, klik, dan *scroll wheel* sesuai cakupan di atas.
  - `0` fragmen escape mouse (`[<...`) bocor ke teks prompt, modal, atau input shell.
  - Saat `/mouse off`, `--no-mouse`, `--mini`, keluar normal, atau `SIGINT`/`SIGTERM`, `DISABLE_SGR_MOUSE` dikirim dengan bersih dan seleksi *drag* native terminal kembali berfungsi.

---

## 5. Persyaratan Non-Fungsional (NFR-01 s.d. NFR-05)

| ID | Kategori | Persyaratan |
| --- | --- | --- |
| **NFR-01** | **Performa** | Loop render menargetkan `30 FPS` dan membatasi puncak di `60 FPS` (termasuk `title_shimmer`). Tidak boleh ada *memory leak* dari `setInterval`, *resize listener*, atau *offscreen buffer* yang tidak dibersihkan saat unmount/exit. |
| **NFR-02** | **Kompatibilitas Terminal** | Berjalan baik di Windows Terminal, WezTerm, Ghostty, Kitty, Alacritty, iTerm2, `tmux`, dan SSH. Degradasi warna berlangsung mulus: TrueColor (`24-bit`) → OKLab 256-color → `--mono` (`7-bit ASCII`). |
| **NFR-03** | **Aksesibilitas** | Pasangan teks primer/muted memenuhi standar kontras **WCAG 2.1**. Menyediakan mode `animations: false` (*reduced motion*), mode `--mono`, paritas navigasi keyboard lengkap (`Esc`, `Tab`, `Ctrl+P`, panah / `j`/`k`) tanpa ketergantungan mouse, serta dukungan interaksi kursor mouse menyeluruh (`FR-10`) yang dapat dimatikan lewat `/mouse off` / `--no-mouse`. |
| **NFR-04** | **Keandalan & Edge-Case Safety** | Menjamin *zero horizontal overflow* pada lebar `20..140+` col, perlindungan terhadap `NaN` di seluruh *color math*, deteksi *circular alias* pada token resolver, serta pemulihan kursor terminal (`\x1b[?25h`) dan penonaktifan pelacakan SGR mouse (`\x1b[?1006l\x1b[?1003l\x1b[?1000l`) saat exit normal maupun sinyal interupsi (`SIGINT`/`SIGTERM`). |
| **NFR-05** | **Ekstensibilitas & Maintainability** | Memisahkan modul logika pure-TS (`frontend-modes.ts`, `tokens.ts`, `color-engine.ts`, `primitives.ts`, `layout.ts`, `motion.ts`) dari komponen JSX renderer (`PromptBox.tsx`, `Overlays.tsx`). Tema kustom berbasis JSON dan UI diperluas melalui 9 UI Plugin Slots terdokumentasi. |

---

## 6. Arsitektur Modul & Roadmap Implementasi

### 6.1 Pemetaan Modul Proyek

| Modul | Layer | Tanggung Jawab Utama | FR Terkait |
| --- | --- | --- | --- |
| `src/core/frontend-modes.ts` | Core / Runtime | Konfigurasi `alt-screen` & `split-footer`, `ASCII_BORDER_CHARS`, `monoSanitize`, `formatMiniHeader` (`brand` `"agy mini"`, `[A]`) | FR-01 |
| `src/core/agy-bridge.ts` | Core / Backend Bridge | Adapter non-invasif `agy.exe` v1.6.4 (`buildAgyAcpArgs`, `buildAgyStreamJsonArgs`, `parseAgyNdjsonLine`, `AGY_MODE_ACCENT`, `mapAgyEventToSound`, `runAgyTurnStream`) | FR-09 |
| `src/core/tokens.ts` | Design System | Tema default `agy-opencode` (alias `opencode` v2, 9-step `dark`/`light`), `BUILT_IN_THEMES` (35 tema), resolver token, fallback `text.faint`, `@dialog`/`@footer`, `customOverride`, *cycle guard* | FR-02 |
| `src/core/color-engine.ts` | Design System | OKLCH ↔ sRGB + gamut clamping, WCAG 2.1 contrast, `generateSystemNeutralRamp` aman `NaN`, OKLab 256-color quantizer, `blendHex` | FR-02, NFR-02, NFR-03 |
| `src/core/primitives.ts` | Visual Primitives | `EMPTY_BORDER`, `SPLIT_BORDER`, `INK_SPLIT_BORDER_STYLE`, `INK_PROMPT_BORDER_STYLE`, `LOGO_AGY_FULL` (`25` col) / `LOGO_AGY_COMPACT` + baseline `h9`/`c1`, `renderLogoLineAnsi` | FR-03 |
| `src/core/layout.ts` | Layout Engine | Konstanta dimensi (`75`, `42`, `108`, `120`, `60/88/116`, `De=4`), breakpoint, `shouldRenderRightPaneFullscreen`, Z-index stack 9 lapis, modal math | FR-04 |
| `src/core/text-width.ts` | Core / Display Width | Pengukuran lebar sel terminal & pemangkasan *grapheme-safe* (`Intl.Segmenter` + RGI/ZWJ/VS16 emoji + East Asian wide) selaras Ink v8 | FR-04, FR-08, NFR-04 |
| `src/core/version.ts` | Core / Metadata | *Single source of truth* `APP_VERSION` dari `package.json` untuk CLI (`--version`) dan UI (`/doctor`) | FR-09 |
| `src/core/motion.ts` | Motion & Assets | `octantGlyph` (`Vx`), 20 spinner presets + adaptive pacing, `title_shimmer`, `ICONS` (`⬖`, `✕`, `⋯`), sound dispatcher | FR-06, FR-07 |
| `src/core/mouse.ts` | Core / Interaction | Parser & interceptor SGR 1006 (`attachStdinInterceptor` + `StringDecoder("utf8")`), siklus hidup `ENABLE_SGR_MOUSE`/`DISABLE_SGR_MOUSE`, serta *hit-testing* presisi untuk `PromptBox` footer, Sidebar (termasuk kontrol `esc` fullscreen), `ModalPicker`, `PermissionDock`, `AutocompletePopover`, dan *scrollbar* transkrip | FR-10, NFR-04 |
| `src/components/AgyLogo.tsx` | UI Component (Ink / React) | Renderer logo pixel-art pelangi Antigravity `"A"` (`12×5` half-block rows) dengan degradasi otomatis `< 14` col / `--mono` (`[A]`) | FR-03 |
| `src/components/Spinner.tsx` | UI Component (Ink / React) | Spinner `1×1` octant dengan *glow blending* (`blendHex`) & *reduced-motion* fallback | FR-06 |
| `src/components/PromptBox.tsx` | UI Component (Ink / React) | Komponen prompt kiri-saja (`borderLeft` `┃`) + half-block optical cap `╹▀` + footer responsif | FR-03, FR-04 |
| `src/components/Overlays.tsx` | UI Component (Ink / React) | `ModalDialog` (`60`/`88`/`116`), `ToastNotification` (`SplitBorder` `┃` kiri+kanan), `Popover` (`42` col) | FR-04, FR-05 |
| `src/App.tsx` | UI Shell (Ink / React) | Shell Fullscreen Home/Session + Mini Split-Footer (`<Static>` scrollback), Command Palette (`Ctrl+P`), Sidebar (`Ctrl+B`), live mode switch (`Tab`) | FR-01, FR-04, FR-09 |
| `src/cli.tsx` | CLI Entrypoint | Parsing argumen (`--mini`, `--light`, `--mono`, `--mode`, `--model`, `--effort`, `--agent`, `--add-dir`, `--resume`/`--conversation`, `--project`, `--server`/`--no-server`, `--sandbox`, `--dangerously-skip-permissions`, `-v`/`--version`), tracking alt-screen live & cleanup sinyal `SIGINT`/`SIGTERM` | FR-01, FR-09, NFR-04 |
| `preview.mjs` | Dev / QA Harness | Demo zero-dependency standalone (`--light`, `--mono`, `--mode=*`, `--static`, split diff `> 120`, resize & cleanup) | FR-08, NFR-04 |

### 6.2 Roadmap Implementasi (Milestones M1–M5)

| Milestone | Fokus | Deliverable Utama | Exit Criteria |
| --- | --- | --- | --- |
| **M1** | Foundation & Color/Token Engine | Scaffold proyek TS (`Node.js v24 + Ink`), implementasi `frontend-modes.ts`, `tokens.ts`, `color-engine.ts`, dan katalog 35 tema + loader JSON | Semua unit test token (6 kombinasi `mode × surface`, cycle error, `customOverride`) dan color math (0 `NaN`, WCAG, OKLab) lolos 100%. |
| **M2** | Primitives, Motion, Backend Bridge & Preview | Implementasi `primitives.ts`, `layout.ts`, `motion.ts`, `agy-bridge.ts`, dan `preview.mjs` | 256 octants unik, 20 spinner presets lolos, `title_shimmer` akurat (`1200ms`), `agy-bridge.ts` lolos unit test argumen & NDJSON parser, dan `preview.mjs` lolos matriks lebar × mode (`--mode=*`, 0 overflow, 0 non-ASCII di `--mono`). |
| **M3** | Ink Components, ACP Wiring & 9 Slots | Implementasi `AgyLogo.tsx`, `Spinner.tsx`, `PromptBox.tsx`, `Overlays.tsx`, `App.tsx`, `cli.tsx`, terhubung ke `agy` (`stream-json` & ACP) serta registrasi 9 UI Plugin Slots | `npm run typecheck` (`tsc --noEmit` terhadap `ink` + `react`) bersih tanpa error; `npm test` lolos 100%; navigasi keyboard & streaming AGY terverifikasi. |
| **M4** | Mini Split-Footer, Rich Renderers & Sonic Audio | Mode `split-footer` (`footerHeight: 4` + *native scrollback*), Tree-sitter, Markdown grid table, Unicode Math/Mermaid, Braille sparkline, dan 5 audio trigger MP3 | Native scrollback utuh di mode `mini`; audio trigger ter-gate oleh `attention.sound`/`volume`; mode `mono` men-sanitize seluruh elemen kaya. |
| **M5** | Live TTY QA Matrix & Release | Pengujian visual & interaktif pada emulator target (Windows Terminal, WezTerm, Ghostty/Kitty, `tmux`), audit font octant, verifikasi resize & exit sinyal | Checklist visual TTY hijau pada seluruh emulator utama, dokumentasi penggunaan & konfigurasi tema kustom siap rilis. |

---

## 7. Strategi Pengujian & Matriks Verifikasi (QA Plan)

### 7.1 Unit & Edge-Case Tests
- **Token Resolver (`tokens.ts`):**
  - Resolusi lengkap 6 kombinasi `mode × surface` (`dark/light` × `base/dialog/footer`) tanpa token `$` tersisa.
  - Fallback runtime `text.faint` → `text.muted`.
  - Override parsial `@dialog` melalui `customOverride`.
  - Penanganan error bersih untuk `Circular token reference` dan `Circular hue alias`.
- **Color Engine (`color-engine.ts`):**
  - Round-trip OKLCH ↔ sRGB dan *gamut clamping* pada warna *out-of-gamut*.
  - Verifikasi rasio kontras WCAG 2.1.
  - Quantizer OKLab 256-color untuk input hex dark/light.
  - `generateSystemNeutralRamp` pada `#000000` & `#ffffff` (dark & light) menghasilkan nilai *finite* tanpa `NaN`.
- **Primitives, Motion & Layout:**
  - `renderLogoLineAnsi` untuk hex 3-digit & 6-digit.
  - `Vx(mask)` menghasilkan `256` glyph unik.
  - `20` preset spinner (`seed-settle` `once: true`, *adaptive pacing* `> 30000ms`, input `elapsedMs` negatif).
  - `title_shimmer` periode `1200ms`, `blend`, dan `arrivalMs`.
  - `ICONS` berisi `⬖`, `✕`, `⋯` beserta fallback `mono`.
  - `monoSanitize` & `formatMiniHeader` (termasuk `brand` `"agy mini"` & `[A]`) tidak pernah melampaui lebar target.
  - `layout.ts` clamping batas sidebar `[5..72]`, threshold panel `108`, dan wide breakpoint `> 120`.
- **Backend Bridge (`agy-bridge.ts`):**
  - `buildAgyAcpArgs` dan `buildAgyStreamJsonArgs` memetakan seluruh flag resmi `agy.exe` v1.6.4 secara presisi.
  - `parseAgyNdjsonLine` aman mengembalikan `null` untuk baris kosong/JSON tidak valid dan memetakan seluruh tipe `AgyUiEvent`.
  - `mapAgyEventToSound` memetakan `turn_done`, `permission_request`, dan `error` dengan benar.
- **Mouse Interactivity (`mouse.ts` & Live SGR):**
  - Parsing SGR 1006 (`parseSgrMouseInput`, `extractSgrMouseEvents`, `isMouseEscapeChunk`) dan pencegahan kebocoran fragmen `[<...` ke input teks.
  - Akurasi *hit-testing* untuk area input & footer `PromptBox` (`resolveCursorPosAtVisualPos`, `mode`, `model`, `effort`, `tab_mode`, `commands`), `Sidebar`, `ModalPicker`, `PermissionDock`, `AutocompletePopover`, dan *scrollbar* transkrip.
  - Uji interaktif SGR langsung pada layar **Home** dan **Session** (termasuk dimensi terminal ganjil seperti `119×27`) yang memverifikasi *hover highlight*, penempatan kursor klik tengah-teks, pergantian mode/tab/model, serta kepatuhan `--mono` ASCII.

### 7.2 Matriks Lebar × Mode (`preview.mjs`)

| Lebar (`COLUMNS`) | Dark (Default) | Light (`--light`) | Mono (`--mono`) | `--mode=plan` / `--mode=accept-edits` | Ekspektasi Kunci |
| :---: | :---: | :---: | :---: | :---: | --- |
| `24`, `38` | Pass | Pass | Pass | Pass | Logo compact (`< 29`), `padX = 1` (`< 44`), unified diff, `0` overflow |
| `44`, `50` | Pass | Pass | Pass | Pass | `padX = 2`, footer dipangkas rapi tanpa overflow, unified diff |
| `80` | Pass | Pass | Pass | Pass | Logo pelangi `"A"` (`12×5`) pada dark/light (`[A]` pada `--mono`), unified diff, toast `┃` kiri+kanan |
| `120` | Pass | Pass | Pass | Pass | Batas atas unified diff (`<= 120`), `0` overflow |
| `140` | Pass | Pass | Pass | Pass | **`(split diff)`** aktif (`> 120`), aksen `#a383e2` (`plan`) / `#9ee77a` (`accept-edits`), `0` overflow |

### 7.3 Typecheck & Live TTY Visual Checklist
- [x] Jalankan `npm run typecheck` (`tsc --noEmit`) terhadap `ink` v8 dan `react` v19 (memverifikasi seluruh file `src/**/*.ts(x)` & `tests/**/*.ts`).
- [ ] Uji visual `node preview.mjs` secara interaktif di Windows Terminal / WezTerm: cek perataan optik `╹▀`, kilau spinner octant (`\u{1FBE6}`/`\u{1FBE7}`), dan kontras mode `--light`.
- [ ] Uji *live resize* jendela terminal melewati batas `44`, `108`, dan `120` kolom.
- [ ] Uji keluar dengan `Ctrl+C` (`SIGINT`) dan pastikan kursor terminal kembali terlihat (`\x1b[?25h`).

---

## 8. Risiko, Ketergantungan & Mitigasi

| Risiko / Ketergantungan | Dampak | Mitigasi |
| --- | --- | --- |
| **Dukungan font Unicode 16.0 Legacy Computing (`U+1CD00+`, `U+1FBE6`, `U+1FBE7`)** | Spinner octant tampil sebagai kotak kosong (*tofu*) atau lebar sel tidak akurat di font lama. | Rekomendasikan font modern (Cascadia Code / JetBrains Mono / Ghostty / Kitty); sediakan fallback otomatis ke preset aman (`dots`, `small-toggle`, `quadrant-orbit`) atau mode `--mono`. |
| **Overhead rekonsiliasi React / Yoga pada FPS tinggi (Ink)** | Animasi cepat (`60 FPS`) atau output streaming masif dapat meningkatkan penggunaan CPU di terminal lambat. | Batasi timer spinner di `40–120ms`, gunakan Ink `<Static>` di mode `--mini` agar baris lama tidak di-rerender ulang, dan sediakan opsi `animations: false`. |
| **Dukungan `backgroundColor` & TrueColor pada emulator lama di Ink** | Permukaan `raised` (`#141414` / `#202020`) bisa ter-quantize atau kurang kontras di terminal non-TrueColor. | Gunakan *OKLab 256-color quantizer* (`color-engine.ts`) dan sediakan fallback `--mono` yang menonaktifkan warna latar sepenuhnya. |
| **Perbedaan perilaku Kitty Keyboard & OSC 11 di `tmux` / Windows Console** | Deteksi mode dark/light otomatis (`system` theme) atau kombinasi modifier keyboard gagal/tidak akurat. | Sediakan fallback eksplisit ke tema default `agy-opencode` dark/light (`--light`/config), flag manual `mono`, dan binding keyboard standar non-Kitty. |
| **Perubahan skema event ACP / `stream-json` pada versi `agy.exe` mendatang** | Parsing streaming delta, diff, atau permission gagal menampilkan update di TUI. | Gunakan parser defensif (`parseAgyNdjsonLine` mengembalikan `null` alih-alih *crash*), isolasi kontrak di `agy-bridge.ts`, dan sediakan fallback tampilan teks mentah + log diagnostik. |
| **Fallback `process.stdout.columns` pada lingkungan non-TTY (pipe/CI)** | `columns` bernilai `undefined` sehingga perhitungan layout atau diff mode salah. | Gunakan `process.stdout.columns \|\| Number(process.env.COLUMNS) \|\| 80` dan clamp minimum `20` kolom; deteksi non-TTY untuk menonaktifkan animasi interaktif bila diperlukan. |
| **Perbedaan dukungan styling lanjutan Ink vs OpenTUI** | Ink tidak menyediakan scrim alfa semi-transparan (`RGBA(0,0,0,150)`) atau shader `ColorMatrix` native. | Terapkan *focus isolation* visual pada `ModalDialog` menggunakan permukaan `@dialog` kontras tinggi (`#141414` dark / `#fafafa` light) dan border `classic` pada mode `--mono`. |

---

## 9. Keputusan Produk (Final Terkunci — 0 Pertanyaan Terbuka)

### 9.1 Keputusan yang Sudah Ditetapkan (Hasil `/grill-me`)
1. **Runtime & Stack UI:** **Node.js `v24` + Ink `v8` (React 19 + Yoga Flexbox + TypeScript)** — mainstream, ringan tanpa runtime Bun tambahan maupun native Zig DLL.
2. **Integrasi Backend AGY (`agy.exe` `v1.6.4`):** **Persistent ACP stdio (`agy acp --stdio`, JSON-RPC 2.0)** melalui `src/core/acp-client.ts` sebagai transport utama (sesi multi-turn, streaming delta/tool/diff, & dialog permission interaktif `session/request_permission`), dilengkapi fallback **NDJSON `stream-json`** (`agy-bridge.ts`), seluruh flag sesi (`--agent`, `--add-dir`, `--conversation`, `--project`, `--server`, `--no-server`), dan *control-plane queries* (`agy models`, `agy agents`, `agy usage --json`, `agy conversations list`, `agy mcp list`, `agy plugin list`, `agy server status` di `agy-control.ts`).
3. **Prioritas Delivery Frontend:** **Fullscreen Alt-Screen TUI** sebagai mode default (Home centered → Session + Sidebar `42` col auto `> 120`, otomatis fullscreen `< 108` col sesuai `PANEL_INLINE_THRESHOLD` + Modal/Toast), dengan **`--mini`** (Mini Split-Footer `<Static>` native scrollback, mendukung toggle runtime `/mini`) dan **`--mono`** (`7-bit ASCII` `[A]`) tersedia sebagai mode sekunder.
4. **Cakupan Fitur v1 (Full OpenCode Parity):** Command Palette (`Ctrl+P`), **Plan & Build UX** (`Build`=`auto`, `Plan`=`plan`, `Tab` toggle, `/plan`, `/build`, clickable Plan handoff bar), live Model Picker (`agy models`), Effort selector (`none..max`), 35+ Theme Switcher, **MCP interactive modal** (`Space`/klik connect/disconnect), Markdown + Syntax-Highlighted Code Blocks + Grid Tables + Unicode Math/Mermaid ringan + Split/Unified Diff Viewer (`> 120` col), Inline Permission Dock (`Allow once` / `Always` / `Reject`), Autocomplete Popover (`/` slash commands & `@` workspace files), Live Sidebar Widgets (`title_shimmer`, `agy usage` + Braille sparkline, `agy mcp`, modified files `+N -M`), Session History Switcher (`agy conversations`), Right Pane Multi-Mode (`sidebar` / `agentview` / `shell`), kontrol diagnostik (`/agents`, `/plugins`, `/server`, `/doctor`), dan 9 UI Plugin Slots.
5. **Right Pane Terminal & Scroll:** **Pure-JS Integrated Shell Runner** (`child_process`) di Right Pane + keyboard scroll (`PgUp`/`PgDn`) — tanpa risiko build native `node-pty` di Windows.
6. **Katalog Tema & Brand:** **35 tema bawaan lengkap** (diekstrak persis dari `opencode.exe` `v2.6.7` ke `themes-data.json` + normalizer `themes.ts`) + custom JSON theme loader (`~/.config/agyui/themes/*.json`, dengan fallback baca legacy `~/.config/agy-tui/themes/*.json`), default **`agy-opencode`** (alias `opencode`), serta **logo pixel-art pelangi Antigravity `"A"`** (`12×5` half-block rows; matriks blok 3D `LOGO_AGY_FULL` tetap tersedia di `primitives.ts`).
7. **Notifikasi & Audio:** **Opt-in (nonaktif secara default, `sound: false`)** via `/sound`, `--sound`, atau config; mendukung notifikasi terminal/OS (OSC 9 / OSC 99 + bell `\x07`) dan opsional playback audio kustom lokal di Windows tanpa menyalin MP3 pihak ketiga.
8. **Distribusi & Config Persisten:** Command global **`agyui`** (`v0.3.6`, via `bin/agyui.mjs` + `npm link`, dengan *signal forwarding* `SIGINT`/`SIGTERM`) agar dapat dijalankan dari direktori proyek mana saja; config persisten disimpan di **`~/.config/agyui/config.json`** dan tema kustom di **`~/.config/agyui/themes/*.json`** (path lama `~/.config/agy-tui/` dipertahankan sebagai fallback baca legacy).
9. **Interaksi Kursor Mouse Menyeluruh (`FR-10`):** Seluruh elemen UI interaktif di mode **Fullscreen** (Home & Session — termasuk *text box*, `mode`/`model`/`effort`/`tab mode`/`ctrl+p commands`, Sidebar, Transcript, *badge* `[#N copy]`, diff, `Queued`, banner *preflight*, dan seluruh modal/popover) wajib mendukung interaksi kursor mouse via SGR 1006 berbasis pengukuran layout Yoga, dengan *escape hatch* `/mouse off` / `--no-mouse` serta preservasi *native scrollback* pada mode `--mini`.

### 9.2 Keputusan Terbuka yang Tersisa
- **0 tersisa.** Seluruh cabang desain v1 telah terkunci dan diimplementasikan.
