// autocomplete.ts
// Deteksi trigger `/` slash command & `@` file mention + fuzzy filtering untuk AutocompletePopover

export interface AutocompleteItem {
  id: string;
  label: string;
  description?: string;
  insertText: string;
  kind: "command" | "file" | "arg";
}

export interface AutocompleteState {
  trigger: "/" | "@";
  query: string;
  replaceStart: number;
  replaceEnd: number;
  items: AutocompleteItem[];
}

export interface SlashCommandEntry {
  name: string;
  description: string;
}

export interface SlashArgCandidate {
  value: string;
  description?: string;
}

export type SlashArgProviderMap = Record<string, () => SlashArgCandidate[]>;

function fuzzyScore(haystack: string, query: string): number {
  if (!query) return 100;
  const h = haystack.toLowerCase();
  const q = query.toLowerCase();
  if (h === q) return 1000;
  if (h.startsWith(q)) return 500 - (h.length - q.length);
  const idx = h.indexOf(q);
  if (idx >= 0) return 250 - idx;
  // Subsequence match
  let qi = 0;
  for (let hi = 0; hi < h.length && qi < q.length; hi++) {
    if (h[hi] === q[qi]) qi++;
  }
  return qi === q.length ? 50 : -1;
}

/** Hitung kandidat autocomplete untuk input PromptBox */
export function computeAutocomplete(
  input: string,
  commands: SlashCommandEntry[],
  files: string[],
  maxItems = 8,
  argProviders?: SlashArgProviderMap,
): AutocompleteState | null {
  if (!input) return null;

  // 1. Slash command hanya aktif di awal prompt (sebelum spasi pertama)
  if (input.startsWith("/") && !/\s/.test(input)) {
    const query = input.slice(1);
    const ranked = commands
      .map((cmd) => {
        const cleanName = cmd.name.startsWith("/") ? cmd.name : `/${cmd.name}`;
        const score = Math.max(
          fuzzyScore(cleanName.slice(1), query),
          fuzzyScore(cmd.description, query) - 80,
        );
        return { cmd, cleanName, score };
      })
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score || a.cleanName.localeCompare(b.cleanName))
      .slice(0, maxItems)
      .map(
        ({ cmd, cleanName }): AutocompleteItem => ({
          id: `cmd:${cleanName}`,
          label: cleanName,
          description: cmd.description,
          insertText: cleanName,
          kind: "command",
        }),
      );

    if (ranked.length === 0) return null;
    return {
      trigger: "/",
      query,
      replaceStart: 0,
      replaceEnd: input.length,
      items: ranked,
    };
  }

  // 1b. Inline slash-command argument autocomplete (e.g. `/theme tok`, `/effort h`, `/diff s`)
  if (argProviders && !input.includes("\n")) {
    const argMatch = /^(\/[a-zA-Z0-9_-]+)\s+([^\s\n]*)$/.exec(input);
    if (argMatch) {
      const cmd = argMatch[1].toLowerCase();
      const argQuery = argMatch[2] ?? "";
      const provider = argProviders[cmd];
      if (provider) {
        const candidates = provider();
        const ranked = candidates
          .map((cand) => {
            const score = Math.max(
              fuzzyScore(cand.value, argQuery),
              cand.description ? fuzzyScore(cand.description, argQuery) - 80 : -1,
            );
            return { cand, score };
          })
          .filter((x) => x.score >= 0)
          .sort((a, b) => b.score - a.score || a.cand.value.localeCompare(b.cand.value))
          .slice(0, maxItems)
          .map(
            ({ cand }): AutocompleteItem => ({
              id: `arg:${cmd}:${cand.value}`,
              label: cand.value,
              description: cand.description,
              insertText: cand.value,
              kind: "arg",
            }),
          );
        if (ranked.length > 0) {
          return {
            trigger: "/",
            query: argQuery,
            replaceStart: input.length - argQuery.length,
            replaceEnd: input.length,
            items: ranked,
          };
        }
      }
    }
  }

  // 2. `@` file mention di akhir token saat ini (diawali start-of-string atau whitespace)
  const atMatch = /(^|\s)@([^\s@]*)$/.exec(input);
  if (atMatch) {
    const query = atMatch[2] ?? "";
    const replaceStart = input.length - query.length - 1;
    const ranked = files
      .map((f) => ({ f, score: fuzzyScore(f, query) }))
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score || a.f.localeCompare(b.f))
      .slice(0, maxItems)
      .map(
        ({ f }): AutocompleteItem => ({
          id: `file:${f}`,
          label: `@${f}`,
          insertText: `@${f} `,
          kind: "file",
        }),
      );

    if (ranked.length === 0) return null;
    return {
      trigger: "@",
      query,
      replaceStart,
      replaceEnd: input.length,
      items: ranked,
    };
  }

  return null;
}

/** Terapkan pilihan autocomplete ke string input */
export function applyAutocompleteItem(
  input: string,
  state: AutocompleteState,
  item: AutocompleteItem,
): string {
  return input.slice(0, state.replaceStart) + item.insertText + input.slice(state.replaceEnd);
}
