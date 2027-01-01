// The Mac menu bar, built from what the windows can do now. Every command is always listed; one that cannot run is
// dimmed, so the menus never change shape. The same ids come back from the toolbar and from MacShell's onCommand.

import type { MacMenuState } from "@/components/mac/menuBarState";
import { offersDownload } from "@/components/mac/modelMenu";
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
  | "modelDetails"
  | "deleteModel"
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
  const isReady = !state.isFirstRun && !state.isMainHeld;
  const isModelsInFront = state.front === "models";
  const isInChat = isReady && state.front === "main";
  const isInModels = !state.isFirstRun && !state.isModelsHeld && isModelsInFront;
  // What both windows have goes to the one in front, and to the main one from anywhere else.
  const isEitherReady = isModelsInFront ? isInModels : isReady;
  const canStepChat = isReady && !isModelsInFront && state.hasOtherChats;
  const canCommandRow = isInModels && state.canCommandRow;
  const modelItems = isInChat ? state.modelItems : [];
  const canDownload = isEitherReady && state.isOllamaRunning;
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
            isEnabled: canDownload,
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
        command("searchChats", isModelsInFront ? "Filter Models" : "Search Chats", {
          key: "f",
          isEnabled: isEitherReady && (!isModelsInFront || state.canFilterModels),
        }),
      ],
    },
    {
      menu: "view",
      items: [
        section(
          command("actualSize", "Actual Size", { key: "0", isEnabled: isEitherReady && !state.isDefaultSize }),
          command("bigger", "Bigger", { key: "+", isEnabled: isEitherReady && state.canEnlarge }),
          command("smaller", "Smaller", { key: "-", isEnabled: isEitherReady && state.canShrink }),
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
            isEnabled: canStepChat,
          }),
          command("nextChat", "Next Chat", {
            key: "tab",
            modifiers: ["ctrl"],
            isEnabled: canStepChat,
          }),
        ),
        // A text field needs the same keys to delete to the start of its line, so they are ours only outside one.
        section(
          command("deleteChat", "Delete Chat", {
            ...(isInChat && !state.isTyping ? { key: "delete" } : {}),
            isEnabled: isInChat && state.hasUserMessage,
          }),
        ),
      ],
    },
    {
      menu: "model",
      title: "Model",
      items: [
        command("openModelMenu", "Choose Model…", { key: "m", modifiers: CMD_SHIFT, isEnabled: isInChat }),
        ...modelItems,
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
          // Of the row selected in the Models window, where ⌘⌫ is theirs.
          command("modelDetails", "Show Details", { key: "i", isEnabled: canCommandRow }),
          command("deleteModel", "Delete Model…", { ...(isInModels ? { key: "delete" } : {}), isEnabled: canCommandRow }),
        ),
        section(
          // Their keys are in File and in Window; a download is listed once.
          ...(offersDownload(modelItems) ? [] : [command("downloadModel", "Download a Model…", { isEnabled: canDownload })]),
          command("manageModels", "Manage Models…", { isEnabled: !state.isFirstRun }),
        ),
      ],
    },
    // design: 70-menus.mac.html#Mac · Menu bar · Window
    {
      menu: "window",
      isAtEnd: true,
      items: [
        command("openMain", "Quock", { key: "1", isChecked: state.front === "main" }),
        command("showModels", "Models", { key: "2", isEnabled: !state.isFirstRun, isChecked: isModelsInFront }),
      ],
    },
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
