import { macMenuBar, type MacMenuState } from "@/components/mac/menuBar";
import type { MacMenuItem } from "@/lib/mac/types";

const IDLE_CHAT: MacMenuState = {
  isReady: true,
  isInFront: true,
  view: "chat",
  canCommandRow: false,
  isOllamaRunning: true,
  isTyping: false,
  canAttach: true,
  hasText: true,
  isStreaming: false,
  hasUserMessage: true,
  hasReply: true,
  hasFinishedReply: true,
  hasPreviousVersion: false,
  hasNextVersion: false,
  isPinned: false,
  hasOtherChats: true,
  canUndoDelete: false,
  canEnlarge: true,
  canShrink: true,
  isDefaultSize: true,
  modelItems: [{ id: "model:local:qwen3:4b", title: "qwen3:4b" }],
  thinkingItems: [{ id: "think:auto", title: "Automatic" }],
  canSearch: true,
  isSearchOn: false,
  unloadName: null,
  channelItems: [{ id: "link:github", title: "GitHub" }],
};

function flat(items: readonly MacMenuItem[]): MacMenuItem[] {
  return items.flatMap((item) => [item, ...flat(item.children ?? [])]);
}

function commandsOf(state: Partial<MacMenuState> = {}): Map<string, MacMenuItem> {
  const items = macMenuBar({ ...IDLE_CHAT, ...state }).flatMap((group) => flat(group.items));
  return new Map(items.flatMap((item) => (item.id === undefined ? [] : [[item.id, item]])));
}

describe("macMenuBar", () => {
  it("gives every key combination to one command only", () => {
    const keys = [...commandsOf().values()]
      .filter((item) => item.key !== undefined)
      .map((item) => `${[...(item.modifiers ?? [])].sort().join("+")}+${item.key}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keeps the same commands whatever the state, only dimming them", () => {
    const ids = [...commandsOf({ modelItems: [], thinkingItems: [] }).keys()];
    const firstRun = [...commandsOf({ isReady: false, modelItems: [], thinkingItems: [] }).keys()];
    expect(firstRun).toEqual(ids);
  });

  it("leaves only Settings, Help and the window on first run", () => {
    const enabled = [...commandsOf({ isReady: false }).values()].filter((item) => item.isDisabled !== true);
    expect(enabled.map((item) => item.id)).toEqual([
      "settings",
      "openMain",
      "help",
      "github",
      "rate",
      "shareApp",
      "privacyPolicy",
      "terms",
      "link:github",
    ]);
  });

  it("offers Stop while a reply runs, and nothing that rewrites the chat", () => {
    const commands = commandsOf({ isStreaming: true });
    expect(commands.get("stop")?.isDisabled).toBeUndefined();
    for (const id of ["retry", "editLast", "branch"]) expect(commands.get(id)?.isDisabled).toBe(true);
  });

  it("leaves ⌘⌫ to a field that is being typed in", () => {
    expect(commandsOf({ isTyping: true }).get("deleteChat")?.key).toBeUndefined();
    expect(commandsOf().get("deleteChat")?.key).toBe("delete");
  });

  it("stops the chat's own commands in the Models view", () => {
    const commands = commandsOf({ view: "models" });
    for (const id of ["stop", "retry", "togglePin", "deleteChat", "openModelMenu"])
      expect(commands.get(id)?.isDisabled).toBe(true);
    expect(commands.get("showModels")?.isChecked).toBe(true);
  });

  it("commands a model only while one is selected in the Models view", () => {
    const isOn = (state: Parameters<typeof commandsOf>[0]): boolean[] =>
      ["modelDetails", "deleteModel"].map((id) => commandsOf(state).get(id)?.isDisabled !== true);
    expect(isOn({ view: "models", canCommandRow: true })).toEqual([true, true]);
    expect(isOn({ view: "models" })).toEqual([false, false]);
    expect(isOn({ view: "chat", canCommandRow: true })).toEqual([false, false]);
  });
});
