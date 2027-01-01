// Per-chat model: the NAME pinned to a chat (persisted in `chats.model`), falling back to the global default (useSelectedModel) when the chat has none. A dedicated model-only query keeps the composer + badge from re-rendering on every streamed token of the heavy `chat(id)` entry.

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { CloudModel } from "@/modules/models/api/models";
import {
  findAvailableModel,
  isCloudChoiceUnavailable,
  useAvailableModels,
} from "@/modules/models/hooks/useAvailableModels";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import { isMac } from "@/lib/device/idiom";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asChatId, type ChatId } from "@/lib/types/ids";

// Placeholder key for the no-chat case; the query is disabled there, so it never reaches the DB.
const NO_CHAT = asChatId("");

export interface UseChatModelResult {
  model: CloudModel | null;
  // What a send may use: `model` once it is this chat's own, null before that. Until the pin is read, `model` is the
  // default, which may be a cloud one for a local chat.
  sendModel: CloudModel | null;
  // The on-device model this chat is pinned to once it was removed from the phone; null otherwise.
  removedName: string | null;
  // What the chat is pinned to, found or not; undefined until it is read. Names the model a notice is about, so on the
  // Mac a chat with no pin gives the default somebody chose when that one cannot be listed.
  pinnedName: string | null | undefined;
  // False until the chat's pin is read and, when there is one, the models it names are listed: a send before that
  // would go to the default instead of the chat's own model.
  isResolved: boolean;
  setForCurrentChat: (model: CloudModel) => void;
}

// `chatId` is nullable because the header outlives the chat under it: while a new chat is being created there is no row
// to read a pin from, and the badge has to keep showing the model that chat will be born with — the global default.
export function useChatModel(chatId: ChatId | null): UseChatModelResult {
  const { chats } = useDb();
  const queryClient = useQueryClient();
  const { data: cloudModels } = useAvailableModels();
  const { model: defaultModel } = useSelectedModel();
  const { data: installed } = useListInstalledOnDeviceModels();
  const isOllamaRunning = useOllamaStore((s) => s.phase === "running");
  // Model-only read: the payload is the pinned NAME (or null), so this subscription
  // only re-renders when the pin itself changes, never on the chat's streaming traffic.
  const { data: pinnedName } = useQuery<string | null>({
    queryKey: queryKeys.chatModel(chatId ?? NO_CHAT),
    enabled: chatId !== null,
    queryFn: async (): Promise<string | null> => {
      if (chatId === null) return null;
      const chat = await chats.get(chatId);
      return chat?.model ?? null;
    },
    // The pin only changes through setForCurrentChat / the first-send lock, which both patch this cache, so staleTime Infinity stops a mount refetch from re-reading the DB and reverting an optimistic pick before its write commits.
    staleTime: Infinity,
  });
  const pinnedModel = React.useMemo<CloudModel | null>(() => {
    if (!pinnedName || !cloudModels) return null;
    return findAvailableModel(pinnedName, cloudModels);
  }, [cloudModels, pinnedName]);
  // A removed on-device model must not hand its chat to a cloud default, which would replay the on-device turns there.
  const isPinHeldBack =
    !!pinnedName &&
    !!cloudModels &&
    (isLocalModelName(pinnedName) ||
      isCloudChoiceUnavailable(pinnedName, cloudModels));
  // An Ollama that is not answering has not removed anything.
  const isLocalListKnown = !isMac() || (isOllamaRunning && installed !== undefined);
  const storedName = useSettingsStore((s) => s.selectedModelName);
  const isDefaultMissing = isMac() && pinnedName === null && defaultModel === null;
  const wantedName = isDefaultMissing ? storedName : pinnedName;
  const isHeldBack = (isPinHeldBack && pinnedModel === null) || isDefaultMissing;
  const removedName =
    isHeldBack && wantedName && isLocalModelName(wantedName) && isLocalListKnown ? wantedName : null;
  const isDefaultGone = isDefaultMissing && removedName !== null;
  const setForCurrentChat = React.useCallback(
    (model: CloudModel): void => {
      // No chat to pin to yet: the caller wanted the default, which is a different hook's business.
      if (chatId === null) return;
      // The deleted default would be missing from every new chat to come, so what replaces it here replaces it for all.
      if (isDefaultGone) useSettingsStore.getState().setSelectedModelName(model.name);
      // Flip the cache first so the badge + composer update instantly, then persist so the
      // pin survives restarts. The optimistic value hides latency; the DB is the source of truth.
      const previous = queryClient.getQueryData<string | null>(
        queryKeys.chatModel(chatId),
      );
      queryClient.setQueryData(queryKeys.chatModel(chatId), model.name);
      void chats.setModel(chatId, model.name).catch((err: unknown) => {
        // Roll the cache back so it never disagrees with the DB when the write fails.
        console.error("useChatModel: failed to persist chat model", err);
        queryClient.setQueryData(queryKeys.chatModel(chatId), previous ?? null);
      });
    },
    [chatId, chats, isDefaultGone, queryClient],
  );
  const isResolved = chatId !== null && pinnedName !== undefined && (pinnedName === null || cloudModels !== undefined);
  const model = pinnedModel ?? (isPinHeldBack ? null : defaultModel);
  return React.useMemo<UseChatModelResult>(
    () => ({
      model,
      sendModel: isResolved ? model : null,
      removedName,
      pinnedName: wantedName,
      isResolved,
      setForCurrentChat,
    }),
    [model, removedName, wantedName, isResolved, setForCurrentChat],
  );
}
