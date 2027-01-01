// The Mac menu bar, built from what the window can do now. Every command is always listed; one that cannot run is
// dimmed, so the menus never change shape. The same ids come back from the toolbar and from MacShell's onCommand.

import type { MacMenuGroup, MacMenuItem, MacModifier } from "@/lib/mac/types";

export type MacCommandId =
  | "settings"
  | "newChat"
  | "attachFiles"
  | "downloadModel"
  | "shareChat"
  | "undoDelete"
  | "copyLastReply"
  | "searchChats"
  | "showChat"
  | "showModels"
  | "actualSize"
  | "bigger"
  | "smaller"
  | "stop"
  | "retry"
  | "editLast"
  | "branch"
  | "previousVersion"
  | "nextVersion"
  | "togglePin"
  | "rename"
  | "previousChat"
  | "nextChat"
  | "deleteChat"
  | "openModelMenu"
  | "toggleSearch"
  | "unloadModel"
  | "manageModels"
  | "openMain"
  | "help"
  | "github"
  | "rate"
  | "shareApp"
  | "privacyPolicy"
  | "terms";

export interface MacMenuState {
  // False on first run: nothing but Settings, Help and the system's own commands answers.
  isReady: boolean;
  view: "chat" | "models";
  isOllamaRunning: boolean;
  isTyping: boolean;
  canAttach: boolean;
  hasText: boolean;
  isStreaming: boolean;
  hasUserMessage: boolean;
  hasReply: boolean;
  hasFinishedReply: boolean;
  hasPreviousVersion: boolean;
  hasNextVersion: boolean;
  isPinned: boolean;
  hasOtherChats: boolean;
  canUndoDelete: boolean;
  canEnlarge: boolean;
  canShrink: boolean;
  isDefaultSize: boolean;
  // The composer's own menus, item for item.
  modelItems: readonly MacMenuItem[];
  thinkingItems: readonly MacMenuItem[];
  canSearch: boolean;
  isSearchOn: boolean;
  // The chat's model while it is in memory and idle.
  unloadName: string | null;
  channelItems: readonly MacMenuItem[];
}

const CMD: readonly MacModifier[] = ["cmd"];
const CMD_SHIFT: readonly MacModifier[] = ["cmd", "shift"];

interface CommandOptions {
  key?: string;
  modifiers?: readonly MacModifier[];
  isEnabled?: boolean;
  isChecked?: boolean;
}

function command(id: MacCommandId, title: string, options: CommandOptions = {}): MacMenuItem {
  const { key, modifiers, isEnabled = true, isChecked } = options;
  return {
    id,
    title,
    ...(key !== undefined ? { key, modifiers: modifiers ?? CMD } : {}),
    ...(isEnabled ? {} : { isDisabled: true }),
    ...(isChecked !== undefined ? { isChecked } : {}),
  };
}

function section(...children: readonly MacMenuItem[]): MacMenuItem {
  return { isSection: true, children };
}

export function macMenuBar(state: MacMenuState): MacMenuGroup[] {
  const { isReady } = state;
  const isInChat = isReady && state.view === "chat";
  const isIdle = isInChat && !state.isStreaming;
  return [
    { menu: "app", items: [command("settings", "Settings…", { key: "," })] },
    {
      menu: "file",
      items: [
        command("newChat", "New Chat", { key: "n", isEnabled: isReady }),
        section(
          command("attachFiles", "Attach Files…", {
            key: "a",
            modifiers: CMD_SHIFT,
            isEnabled: isInChat && state.canAttach,
          }),
          command("downloadModel", "Download a Model…", {
            key: "d",
            modifiers: CMD_SHIFT,
            isEnabled: isReady && state.isOllamaRunning,
          }),
        ),
        section(command("shareChat", "Share Chat…", { isEnabled: isInChat && state.hasText })),
      ],
    },
    {
      menu: "edit",
      isAtEnd: true,
      items: [
        command("undoDelete", "Undo Delete Chat", { isEnabled: state.canUndoDelete }),
        command("copyLastReply", "Copy Last Reply", {
          key: "c",
          modifiers: CMD_SHIFT,
          isEnabled: isInChat && state.hasFinishedReply,
        }),
        command("searchChats", "Search Chats", { key: "f", isEnabled: isReady }),
      ],
    },
    {
      menu: "view",
      items: [
        section(
          command("showChat", "Chat", { key: "1", isEnabled: isReady, isChecked: isInChat }),
          command("showModels", "Models", { key: "2", isEnabled: isReady, isChecked: isReady && !isInChat }),
        ),
        section(
          command("actualSize", "Actual Size", { key: "0", isEnabled: isReady && !state.isDefaultSize }),
          command("bigger", "Bigger", { key: "+", isEnabled: isReady && state.canEnlarge }),
          command("smaller", "Smaller", { key: "-", isEnabled: isReady && state.canShrink }),
        ),
      ],
    },
    {
      menu: "chat",
      title: "Chat",
      items: [
        command("stop", "Stop", { key: ".", isEnabled: isInChat && state.isStreaming }),
        section(
          command("retry", "Retry Last Reply", { key: "r", isEnabled: isIdle && state.hasReply }),
          command("editLast", "Edit Last Message", {
            key: "e",
            modifiers: CMD_SHIFT,
            isEnabled: isIdle && state.hasUserMessage,
          }),
          command("branch", "Branch from Last Reply", {
            key: "b",
            modifiers: CMD_SHIFT,
            isEnabled: isIdle && state.hasFinishedReply,
          }),
          command("previousVersion", "Previous Version", {
            key: "[",
            modifiers: ["alt", "cmd"],
            isEnabled: isIdle && state.hasPreviousVersion,
          }),
          command("nextVersion", "Next Version", {
            key: "]",
            modifiers: ["alt", "cmd"],
            isEnabled: isIdle && state.hasNextVersion,
          }),
        ),
        section(
          command("togglePin", state.isPinned ? "Unpin" : "Pin", {
            key: "p",
            modifiers: CMD_SHIFT,
            isEnabled: isInChat && state.hasUserMessage,
          }),
          command("rename", "Rename…", { isEnabled: isInChat && state.hasUserMessage }),
        ),
        section(
          command("previousChat", "Previous Chat", {
            key: "tab",
            modifiers: ["ctrl", "shift"],
            isEnabled: isReady && state.hasOtherChats,
          }),
          command("nextChat", "Next Chat", {
            key: "tab",
            modifiers: ["ctrl"],
            isEnabled: isReady && state.hasOtherChats,
          }),
        ),
        // A text field needs the same keys to delete to the start of its line.
        section(
          command("deleteChat", "Delete Chat", {
            key: "delete",
            isEnabled: isInChat && state.hasUserMessage && !state.isTyping,
          }),
        ),
      ],
    },
    {
      menu: "model",
      title: "Model",
      items: [
        command("openModelMenu", "Choose Model…", { key: "m", modifiers: CMD_SHIFT, isEnabled: isInChat }),
        ...(isInChat ? state.modelItems : []),
        section(
          state.thinkingItems.length > 0 && isInChat
            ? { title: "Thinking", children: state.thinkingItems }
            : { title: "Thinking", isDisabled: true },
          command("toggleSearch", "Search the Web", {
            key: "f",
            modifiers: CMD_SHIFT,
            isEnabled: isInChat && state.canSearch,
            isChecked: state.canSearch && state.isSearchOn,
          }),
        ),
        section(
          command(
            "unloadModel",
            state.unloadName === null ? "Unload from Memory" : `Unload ${state.unloadName} from Memory`,
            { isEnabled: isInChat && state.unloadName !== null },
          ),
          command("manageModels", "Manage Models…", { isEnabled: isReady }),
        ),
      ],
    },
    { menu: "window", isAtEnd: true, items: [command("openMain", "Quock")] },
    {
      menu: "help",
      items: [
        command("help", "Quock Help"),
        command("github", "Quock on GitHub"),
        section(command("rate", "Rate Quock"), command("shareApp", "Share Quock…")),
        section(command("privacyPolicy", "Privacy Policy"), command("terms", "Terms of Service")),
        section({ title: "Ollama Channels", children: state.channelItems }),
      ],
    },
  ];
}
