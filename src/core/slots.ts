// slots.ts
// Registry 9 UI Plugin Slots Fullscreen TUI (terverifikasi dari design.md §1.2)

import type React from "react";

export const UI_PLUGIN_SLOTS = [
  "app",
  "home.footer",
  "prompt.footer",
  "prompt.footer.status",
  "prompt.footer.file",
  "session.composer.top",
  "session.panel",
  "sidebar.content",
  "sidebar.footer",
] as const;

export type UiPluginSlotName = (typeof UI_PLUGIN_SLOTS)[number];

export interface SlotContext {
  terminalWidth: number;
  terminalHeight: number;
  mode: string;
  model: string;
  effort: string;
  themeName: string;
  mono: boolean;
}

export type SlotRenderer = (ctx: SlotContext) => React.ReactNode;

export interface SlotRegistry {
  register(slot: UiPluginSlotName, id: string, renderer: SlotRenderer): () => void;
  get(slot: UiPluginSlotName): Array<{ id: string; render: SlotRenderer }>;
  listSlots(): readonly UiPluginSlotName[];
}

export function createSlotRegistry(): SlotRegistry {
  const map = new Map<UiPluginSlotName, Map<string, SlotRenderer>>();
  for (const name of UI_PLUGIN_SLOTS) {
    map.set(name, new Map());
  }

  return {
    register(slot, id, renderer) {
      const bucket = map.get(slot);
      if (!bucket) return () => {};
      bucket.set(id, renderer);
      return () => {
        bucket.delete(id);
      };
    },
    get(slot) {
      const bucket = map.get(slot);
      if (!bucket) return [];
      return [...bucket.entries()].map(([id, render]) => ({ id, render }));
    },
    listSlots() {
      return UI_PLUGIN_SLOTS;
    },
  };
}
