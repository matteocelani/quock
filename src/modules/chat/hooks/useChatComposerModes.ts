// Per-chat sticky composer toggles (think + web search) persisted on the chat row, mirroring the model pin.
// A dedicated modes-only query keeps the composer off the heavy `chat(id)` entry's per-token re-renders.

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDb } from "@/lib/contexts/DbContext";
import type { ThinkLevel } from "@/lib/db/chatModesRepository";
import { isMac } from "@/lib/device/idiom";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { WEB_SEARCH_DEFAULT_ON } from "@/lib/constants/magic-numbers";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import type { ChatId } from "@/lib/types/ids";

interface ComposerModes {
  thinkEnabled: boolean;
  webSearchEnabled: boolean;
  // Read on the Mac only.
  thinkLevel?: ThinkLevel | null;
  isLocalSearchOn?: boolean;
}

export interface UseChatComposerModesResult {
  thinkEnabled: boolean;
  // On the Mac, for the model named: search starts off for one that runs there.
  webSearchEnabled: boolean;
  // The Mac's choice in place of `thinkEnabled`; null leaves it to the model.
  thinkLevel: ThinkLevel | null;
  // False while the modes still show the defaults, before the chat row is read.
  isLoaded: boolean;
  setThinkEnabled: (enabled: boolean) => void;
  setWebSearchEnabled: (enabled: boolean) => void;
  setThinkLevel: (level: ThinkLevel | null) => void;
}

// Mirrors the row default, so the globe reads right before the chat row resolves and for a chat that has no row.
const MODES_DEFAULT: ComposerModes = {
  thinkEnabled: false,
  webSearchEnabled: WEB_SEARCH_DEFAULT_ON,
};

export function useChatComposerModes(
  chatId: ChatId,
  modelName?: string,
): UseChatComposerModesResult {
  const { chats, chatModes } = useDb();
  const isLocalSearch = isMac() && modelName !== undefined && isLocalModelName(modelName);
  const queryClient = useQueryClient();
  // staleTime Infinity (same guard as useChatModel): the setters below patch this cache, so a mount refetch
  // must not re-read the DB and revert an optimistic flip before its write commits.
  const { data: modes = MODES_DEFAULT, isSuccess: isLoaded } = useQuery<ComposerModes>({
    queryKey: queryKeys.chatComposerModes(chatId),
    queryFn: async (): Promise<ComposerModes> => {
      const chat = await chats.get(chatId);
      return {
        thinkEnabled: chat?.thinkEnabled ?? false,
        webSearchEnabled: chat?.webSearchEnabled ?? WEB_SEARCH_DEFAULT_ON,
        ...(isMac() ? await chatModes.get(chatId) : {}),
      };
    },
    staleTime: Infinity,
  });

  // Optimistic flip then persist; on failure revert only the field(s) this call changed (functional merges),
  // so a concurrent toggle of the other field is never clobbered by an in-flight rollback.
  const patch = React.useCallback(
    (next: Partial<ComposerModes>, persist: () => Promise<void>): void => {
      const key = queryKeys.chatComposerModes(chatId);
      // staleTime stops refetches, not the first fetch: a read issued at mount can resolve after this write and put
      // the old value back, which with the new default lands on the permissive side.
      queryClient.cancelQueries({ queryKey: key }).catch((err: unknown) => {
        console.warn("useChatComposerModes: failed to cancel in-flight read", err);
      });
      const before =
        queryClient.getQueryData<ComposerModes>(key) ?? MODES_DEFAULT;
      const revert: Partial<ComposerModes> = {};
      if (next.thinkEnabled !== undefined) {
        revert.thinkEnabled = before.thinkEnabled;
      }
      if (next.webSearchEnabled !== undefined) {
        revert.webSearchEnabled = before.webSearchEnabled;
      }
      if (next.thinkLevel !== undefined) revert.thinkLevel = before.thinkLevel ?? null;
      if (next.isLocalSearchOn !== undefined) revert.isLocalSearchOn = before.isLocalSearchOn ?? false;
      queryClient.setQueryData<ComposerModes>(key, (c) => ({
        ...(c ?? MODES_DEFAULT),
        ...next,
      }));
      void persist().catch((err: unknown) => {
        console.error("useChatComposerModes: failed to persist mode", err);
        queryClient.setQueryData<ComposerModes>(key, (c) => ({
          ...(c ?? MODES_DEFAULT),
          ...revert,
        }));
      });
    },
    [chatId, queryClient],
  );

  const setThinkEnabled = React.useCallback(
    (enabled: boolean): void => {
      patch({ thinkEnabled: enabled }, () =>
        chats.setThinkEnabled(chatId, enabled),
      );
    },
    [chatId, chats, patch],
  );
  const setWebSearchEnabled = React.useCallback(
    (enabled: boolean): void => {
      if (isLocalSearch) {
        patch({ isLocalSearchOn: enabled }, () => chatModes.setLocalSearch(chatId, enabled));
        return;
      }
      patch({ webSearchEnabled: enabled }, () =>
        chats.setWebSearchEnabled(chatId, enabled),
      );
    },
    [chatId, chatModes, chats, isLocalSearch, patch],
  );
  const setThinkLevel = React.useCallback(
    (level: ThinkLevel | null): void => {
      patch({ thinkLevel: level }, () => chatModes.setThinkLevel(chatId, level));
    },
    [chatId, chatModes, patch],
  );
  const webSearchEnabled = isLocalSearch ? modes.isLocalSearchOn === true : modes.webSearchEnabled;
  const thinkLevel = modes.thinkLevel ?? null;

  return React.useMemo<UseChatComposerModesResult>(
    () => ({
      thinkEnabled: modes.thinkEnabled,
      webSearchEnabled,
      thinkLevel,
      isLoaded,
      setThinkEnabled,
      setWebSearchEnabled,
      setThinkLevel,
    }),
    [
      modes.thinkEnabled,
      webSearchEnabled,
      thinkLevel,
      isLoaded,
      setThinkEnabled,
      setWebSearchEnabled,
      setThinkLevel,
    ],
  );
}
