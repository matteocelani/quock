// Keeps the menu bar true to the window and answers it. The thread and the composer take their own commands first
// (commandRegistry); what is left is the window's.

import { useCallback, useMemo } from "react";
import { runMacCommand } from "@/components/mac/commandRegistry";
import type { AccountCommandId } from "@/components/mac/mainToolbar";
import { macMenuBar, type MacCommandId } from "@/components/mac/menuBar";
import { useLocalModelActions } from "@/components/mac/models/useLocalModelActions";
import { readThinkingItem, thinkingItems } from "@/components/mac/thinkingMenu";
import type { MacAccount } from "@/components/mac/useMacAccount";
import { CHANNELS, useHoldMacMenus, useMacAppCommands } from "@/components/mac/useMacAppCommands";
import { useMacModelMenu } from "@/components/mac/useMacModelMenu";
import { macShell } from "@/lib/mac/macShell";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { MAC_DEFAULT_TEXT_SIZE, macTextStep, useMacPrefsStore } from "@/lib/stores/macPrefs.store";
import { isMainHeld, isModelsHeld, useMacWindowStore, type AppWindow } from "@/lib/stores/macWindow.store";
import { asChatId, type ChatId } from "@/lib/types/ids";
import { useChatActions } from "@/modules/chat/hooks/useChatActions";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useChatFacts } from "@/modules/chat/hooks/useChatFacts";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useChatThinking } from "@/modules/chat/hooks/useChatThinking";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import { useIsModelReplying } from "@/modules/chat/hooks/useOllamaWait";
import { useWebSearchBlock } from "@/modules/chat/hooks/useSendBlock";
import { useOllamaRunsStore } from "@/modules/chat/stores/ollamaRuns.store";
import { pendingDeletes, usePendingDeleteStore } from "@/modules/chat/stores/pendingDelete.store";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useHasToolsCapability } from "@/modules/models/hooks/useModelCapabilities";
import { useListLoadedModels, useRefreshLoadedAfterReply } from "@/modules/models/hooks/useOllamaModels";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

const NO_CHAT = asChatId("");

export interface UseMacMenuBarArgs {
  // The first run lies over the window, with the menus it needs.
  isCovered: boolean;
  chatId: ChatId | null;
  account: Pick<MacAccount, "signIn" | "askToSignOut">;
  newChat: () => void;
  stepChat: (step: 1 | -1) => void;
  searchChats: () => void;
  deleteChat: (chatId: ChatId) => void;
}

export function useMacMenuBar(args: UseMacMenuBarArgs): void {
  const { isCovered, chatId, account, newChat, stepChat, searchChats, deleteChat } = args;
  const known = chatId ?? NO_CHAT;
  const facts = useChatFacts(chatId);
  const isStreaming = useIsStreaming(known);
  const { data: chats } = useChats();
  const chat = chats?.find((row) => row.id === chatId);
  const { model, setForCurrentChat } = useChatModel(chatId);
  const modelMenu = useMacModelMenu({ selectedName: model?.name ?? null, onSelect: setForCurrentChat, isManageShown: false });
  const thinking = useChatThinking(known, model?.name);
  const { webSearchEnabled } = useChatComposerModes(known, model?.name);
  const hasTools = useHasToolsCapability(model?.name);
  const searchBlock = useWebSearchBlock(model?.name);
  const { status } = useOllamaConnection();
  const { data: loaded } = useListLoadedModels();
  const isReplying = useIsModelReplying(model?.name ?? "");
  useRefreshLoadedAfterReply(useOllamaRunsStore((s) => s.runs.length));
  const { unload } = useLocalModelActions();
  const unloadable = loaded?.some((row) => row.model === model?.name) === true && !isReplying ? (model?.name ?? null) : null;
  const canUndoDelete = usePendingDeleteStore((s) => s.hiddenIds.length > 0);
  const isTyping = useMacWindowStore((s) => s.sidebarFocus !== "list");
  const canCommandRow = useMacModelsStore((s) => s.canCommandRow);
  const canFilterModels = useMacModelsStore((s) => s.hasFilter);
  const front = useMacWindowStore((s) => s.frontWindow);
  const isMainBusy = useMacWindowStore(isMainHeld);
  const isModelsBusy = useMacWindowStore(isModelsHeld);
  const textSize = useMacPrefsStore((s) => s.textSize);
  const actions = useChatActions();
  const runAppCommand = useMacAppCommands();
  const isPinned = chat?.isPinned === true;
  const groups = useMemo(
    () =>
      macMenuBar({
        isFirstRun: false,
        front,
        isMainHeld: isMainBusy,
        isModelsHeld: isModelsBusy,
        canCommandRow,
        canFilterModels,
        isOllamaRunning: status === "running",
        isTyping,
        canAttach: true,
        hasText: facts.hasUserMessage,
        isStreaming,
        ...facts,
        isPinned,
        hasOtherChats: (chats?.length ?? 0) > 1,
        canUndoDelete,
        canEnlarge: macTextStep(textSize, 1) !== null,
        canShrink: macTextStep(textSize, -1) !== null,
        isDefaultSize: textSize === MAC_DEFAULT_TEXT_SIZE,
        modelItems: modelMenu.items,
        thinkingItems: thinkingItems(thinking.options, thinking.level),
        canSearch: hasTools && searchBlock !== "cloudOff",
        isSearchOn: webSearchEnabled && searchBlock === null,
        unloadName: unloadable === null ? null : formatModelName(unloadable),
        channelItems: CHANNELS,
      }),
    [
      canCommandRow,
      canFilterModels,
      canUndoDelete,
      chats?.length,
      facts,
      front,
      hasTools,
      isMainBusy,
      isModelsBusy,
      isPinned,
      isStreaming,
      isTyping,
      modelMenu.items,
      searchBlock,
      status,
      textSize,
      thinking.level,
      thinking.options,
      unloadable,
      webSearchEnabled,
    ],
  );
  const run = useCallback(
    (id: string, window?: AppWindow): void => {
      if (runMacCommand(id) || runAppCommand(id)) return;
      const level = readThinkingItem(id);
      if (level !== null) {
        thinking.setLevel(level.level);
        return;
      }
      const resize = (next: ReturnType<typeof macTextStep>): void => {
        if (next !== null) useMacPrefsStore.getState().setTextSize(next);
      };
      // A command that shows something needs the window, which may be closed.
      const inWindow = (show: () => void) => (): void => {
        macShell.openMain();
        show();
      };
      // What both windows have goes to the one it was asked in.
      const isInModels = (window ?? useMacWindowStore.getState().frontWindow) === "models";
      const models = useMacModelsStore.getState();
      const commands: Partial<Record<MacCommandId | AccountCommandId, () => void>> = {
        signIn: account.signIn,
        signOut: account.askToSignOut,
        newChat: inWindow(newChat),
        searchChats: isInModels ? models.focusFilter : inWindow(searchChats),
        showModels: macShell.openModels,
        manageModels: macShell.openModels,
        downloadModel: isInModels ? () => models.openDownload("models") : inWindow(() => models.openDownload("main")),
        modelDetails: () => models.setRowCommand("details"),
        deleteModel: () => models.setRowCommand("delete"),
        previousChat: inWindow(() => stepChat(-1)),
        nextChat: inWindow(() => stepChat(1)),
        undoDelete: () => {
          const last = usePendingDeleteStore.getState().hiddenIds.at(-1);
          if (last !== undefined) pendingDeletes.undo(last);
        },
        actualSize: () => resize(MAC_DEFAULT_TEXT_SIZE),
        bigger: () => resize(macTextStep(textSize, 1)),
        smaller: () => resize(macTextStep(textSize, -1)),
        unloadModel: () => {
          if (unloadable !== null) unload(unloadable);
        },
        ...(chatId === null
          ? {}
          : {
              shareChat: () => actions.share(chatId),
              togglePin: () => actions.setPinned(chatId, !isPinned),
              rename: () => {
                macShell.setSidebarVisible(true);
                useMacWindowStore.getState().setRenaming(chatId);
              },
              deleteChat: () => deleteChat(chatId),
            }),
      };
      const command = commands[id as MacCommandId | AccountCommandId];
      if (command !== undefined) command();
      else modelMenu.onItemPress(id);
    },
    [
      account,
      actions,
      chatId,
      deleteChat,
      isPinned,
      modelMenu,
      newChat,
      runAppCommand,
      searchChats,
      stepChat,
      textSize,
      thinking,
      unload,
      unloadable,
    ],
  );
  useHoldMacMenus(groups, run, !isCovered);
}
