import { macMenuBar } from "@/components/mac/menuBar";
import type { MacMenuState } from "@/components/mac/menuBarState";
import type { MacMenuItem } from "@/lib/mac/types";

const IDLE_CHAT: MacMenuState = {
  isFirstRun: false,
  front: "main",
  isMainHeld: false,
  isModelsHeld: false,
  canCommandRow: false,
  canFilterModels: true,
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
    const firstRun = [...commandsOf({ isFirstRun: true, modelItems: [], thinkingItems: [] }).keys()];
    expect(firstRun).toEqual(ids);
  });

  it("leaves only Settings, Help and the window on first run", () => {
    const enabled = [...commandsOf({ isFirstRun: true }).values()].filter((item) => item.isDisabled !== true);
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

  const isOn = (id: string, state: Partial<MacMenuState>): boolean => commandsOf(state).get(id)?.isDisabled !== true;
  const CHAT_ONLY = ["attachFiles", "shareChat", "copyLastReply", "retry", "togglePin", "rename", "deleteChat", "openModelMenu"];

  it("lists the two windows with their keys, and checks the one in front", () => {
    const windows = (front: MacMenuState["front"]): unknown[] =>
      ["openMain", "showModels"].map((id) => commandsOf({ front }).get(id)).map((item) => [item?.title, item?.key, item?.isChecked]);
    expect(windows("main")).toEqual([["Quock", "1", true], ["Models", "2", false]]);
    expect(windows("models")).toEqual([["Quock", "1", false], ["Models", "2", true]]);
    expect(windows("settings")).toEqual([["Quock", "1", false], ["Models", "2", false]]);
    const view = macMenuBar(IDLE_CHAT).find((group) => group.menu === "view");
    expect(flat(view?.items ?? []).flatMap((item) => item.id ?? [])).toEqual(["actualSize", "bigger", "smaller"]);
  });

  it("stops what needs a chat while Models is in front, and still starts one", () => {
    const state = { front: "models" } as const;
    for (const id of [...CHAT_ONLY, "previousChat", "nextChat"]) expect([id, isOn(id, state)]).toEqual([id, false]);
    expect(commandsOf({ ...state, isStreaming: true }).get("stop")?.isDisabled).toBe(true);
    for (const id of ["newChat", "downloadModel", "searchChats", "openMain"]) expect([id, isOn(id, state)]).toEqual([id, true]);
    expect(commandsOf(state).get("searchChats")?.title).toBe("Filter Models");
    expect(commandsOf().get("searchChats")?.title).toBe("Search Chats");
  });

  it("filters only what has a filter, and sizes the text of either window", () => {
    expect(isOn("searchChats", { front: "models", canFilterModels: false })).toBe(false);
    expect(isOn("searchChats", { canFilterModels: false })).toBe(true);
    const sizes = (state: Partial<MacMenuState>): boolean[] =>
      ["actualSize", "bigger", "smaller"].map((id) => isOn(id, { isDefaultSize: false, ...state }));
    expect(sizes({ front: "models", isMainHeld: true })).toEqual([true, true, true]);
    expect(sizes({ front: "models", isModelsHeld: true })).toEqual([false, false, false]);
    expect(sizes({ isMainHeld: true })).toEqual([false, false, false]);
  });

  it("offers a download in Model once, with its key left in File", () => {
    const downloads = (modelItems: MacMenuState["modelItems"]): unknown[] => {
      const model = macMenuBar({ ...IDLE_CHAT, modelItems }).find((group) => group.menu === "model");
      return flat(model?.items ?? []).filter((item) => item.title === "Download a Model…").map((item) => item.key);
    };
    expect(downloads(IDLE_CHAT.modelItems)).toEqual([undefined]);
    expect(downloads([{ isSection: true, children: [{ id: "modelAction:downloadModel", title: "Download a Model…" }] }])).toEqual([undefined]);
    expect(commandsOf({ isOllamaRunning: false }).get("downloadModel")?.isDisabled).toBe(true);
  });

  it("commands a model only while one is selected in the Models window", () => {
    const rowCommands = (state: Partial<MacMenuState>): boolean[] => ["modelDetails", "deleteModel"].map((id) => isOn(id, state));
    expect(rowCommands({ front: "models", canCommandRow: true })).toEqual([true, true]);
    expect(rowCommands({ front: "models" })).toEqual([false, false]);
    expect(rowCommands({ front: "main", canCommandRow: true })).toEqual([false, false]);
    expect(rowCommands({ front: "settings", canCommandRow: true })).toEqual([false, false]);
    expect(commandsOf({ front: "models" }).get("deleteModel")?.key).toBe("delete");
    expect(commandsOf().get("deleteModel")?.key).toBeUndefined();
  });

  it("holds only the commands of the window a sheet is in", () => {
    for (const id of [...CHAT_ONLY, "newChat", "searchChats", "downloadModel"])
      expect([id, isOn(id, { isMainHeld: true })]).toEqual([id, false]);
    const models = { front: "models", canCommandRow: true } as const;
    expect(["searchChats", "downloadModel", "deleteModel"].map((id) => isOn(id, { ...models, isMainHeld: true }))).toEqual([true, true, true]);
    expect(isOn("newChat", { ...models, isMainHeld: true })).toBe(false);
    expect(["searchChats", "downloadModel", "deleteModel"].map((id) => isOn(id, { ...models, isModelsHeld: true }))).toEqual([false, false, false]);
    expect(isOn("newChat", { ...models, isModelsHeld: true })).toBe(true);
  });
});
