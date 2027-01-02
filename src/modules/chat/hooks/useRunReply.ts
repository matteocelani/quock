// Runs one reply: picks who answers it, adds the memory block and the tool set, and hands it all to the pipeline.

import { useQueryClient } from "@tanstack/react-query";
import React from "react";
import type { ApiClient } from "@/lib/api/client";
import { deriveMessageErrorCode, markSaidOnReply } from "@/lib/api/errors";
import { useApi } from "@/lib/contexts/ApiContext";
import { useDb } from "@/lib/contexts/DbContext";
import type { ThinkLevel } from "@/lib/db/chatModesRepository";
import type { DbMessage } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import { resolveWebClient, useResolveClient } from "@/lib/ollama/resolveClient";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import type { Turn } from "@/modules/chat/hooks/useTurn";
import type { AutoTitleChat } from "@/modules/chat/hooks/useUpdateChatAutoTitle";
import { useUpdateReplyUnread } from "@/modules/chat/hooks/useUpdateReplyUnread";
import { addMemory, type ReplayedHistory } from "@/modules/chat/lib/chatOpening";
import { withModelInstructions } from "@/modules/chat/lib/ollamaReply";
import { runStream, type StreamSeed } from "@/modules/chat/lib/streamPipeline";
import { chooseTools } from "@/modules/chat/lib/tools";
import { readTurnNeeds } from "@/modules/chat/lib/turnRoute";
import { usePausedReplyStore } from "@/modules/chat/stores/pausedReply.store";
import { noteCloudReply, useStreamingStore } from "@/modules/chat/stores/streaming.store";

export interface UseRunReplyArgs {
  chatId: ChatId;
  thinkLevel: ThinkLevel | null | undefined;
  isMemoryEnabled: boolean;
  hasConfirmedTools: boolean;
  autoTitle: AutoTitleChat;
}

export type RunReply = (
  turn: Turn,
  modelName: string,
  assistantId: MessageId,
  history: ReplayedHistory,
  think: boolean | undefined,
  isWebOn: boolean,
  seed?: StreamSeed,
) => Promise<void>;

export function useRunReply({
  chatId,
  thinkLevel,
  isMemoryEnabled,
  hasConfirmedTools,
  autoTitle,
}: UseRunReplyArgs): RunReply {
  const { client: cloudClient } = useApi();
  const resolveClient = useResolveClient();
  const { messages, memory, extras } = useDb();
  const queryClient = useQueryClient();
  const markReplyUnread = useUpdateReplyUnread();
  // Action references from the store are stable across renders, so reading them via selectors churns no deps.
  const setPausedReply = usePausedReplyStore((s) => s.set);
  const endStream = useStreamingStore((s) => s.endStream);
  const setToolActivity = useStreamingStore((s) => s.setToolActivity);
  const setReasoning = useStreamingStore((s) => s.setReasoning);
  const joinEngine = useStreamingStore((s) => s.joinEngine);
  const leaveEngine = useStreamingStore((s) => s.leaveEngine);
  // The Mac may refuse to send at all (the cloud switched off, another account). The reply says so, in place.
  const pickClient = React.useCallback(
    async (modelName: string, assistantId: MessageId, isContinuation: boolean): Promise<ApiClient> => {
      try {
        return resolveClient(modelName);
      } catch (err) {
        const outcome: Pick<DbMessage, "status" | "errorCode"> = {
          status: isContinuation ? "interrupted" : "error",
          errorCode: deriveMessageErrorCode(err),
        };
        await messages.update(assistantId, outcome);
        queryClient.setQueryData<UseChatData>(queryKeys.chat(chatId), (prev) =>
          prev === undefined
            ? prev
            : { ...prev, messages: prev.messages.map((m) => (m.id === assistantId ? { ...m, ...outcome } : m)) },
        );
        // A half answer stays one to go on from, and its row says nothing of this: the caller does.
        throw isContinuation ? err : markSaidOnReply(err);
      }
    },
    [chatId, messages, queryClient, resolveClient],
  );
  return React.useCallback<RunReply>(
    async (turn, modelName, assistantId, history, think, isWebOn, seed) => {
      if (!isLocalModelName(modelName)) noteCloudReply(turn.controller);
      const client = await pickClient(modelName, assistantId, seed !== undefined);
      const needs = await readTurnNeeds(client, queryClient, modelName, think, thinkLevel);
      const { messages: wireMessages, canEditMemory } = await addMemory(
        history,
        memory,
        isMemoryEnabled,
        hasConfirmedTools,
      );
      turn.handOver();
      await runStream(
        {
          client,
          webClient: resolveWebClient(cloudClient, client),
          chatId,
          messages,
          queryClient,
          extras,
          controller: turn.controller,
          endStream,
          setToolActivity,
          setReasoning,
          onReplyFinished: (): void => void markReplyUnread(chatId),
          onReplyPaused: (hasText): void => setPausedReply(chatId, { id: assistantId, hasText }),
          joinEngine,
          leaveEngine,
        },
        modelName,
        assistantId,
        withModelInstructions(wireMessages, needs.instructions),
        needs.think,
        chooseTools(isWebOn, canEditMemory),
        canEditMemory ? { store: memory, hasUntrustedContext: history.hasUntrustedContext } : undefined,
        seed,
      );
      // Not awaited, and after every run so a first reply that landed on Retry or Continue gets titled too; the hook checks that a title is due.
      void autoTitle.generate(chatId, modelName, client);
    },
    [
      autoTitle,
      chatId,
      cloudClient,
      endStream,
      extras,
      hasConfirmedTools,
      isMemoryEnabled,
      joinEngine,
      leaveEngine,
      markReplyUnread,
      memory,
      messages,
      pickClient,
      queryClient,
      setPausedReply,
      setReasoning,
      setToolActivity,
      thinkLevel,
    ],
  );
}
