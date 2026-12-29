// Dev only: fills every cache a chat screen reads (thread, model, composer toggles) so the real screen never reads the
// database and draws exactly the frame's state.

import { useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MS_PER_SECOND } from "@/lib/constants/magic-numbers";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { DbChat, DbMessage, MessageErrorCode, MessageRole, MessageStatus } from "@/lib/db/types";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asChatId, asMessageId, type ChatId, type MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import type { BranchParent } from "@/modules/chat/hooks/useGetBranchParent";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import type { CloudModel, ModelDetails } from "@/modules/models/api/models";
import {
  COMPLETION_CAPABILITY,
  THINKING_CAPABILITY,
  TOOLS_CAPABILITY,
} from "@/modules/models/constants";
import { useOnDevicePreparingStore } from "@/modules/models/stores/onDevicePreparing.store";

const PREVIEW_MODEL_BYTES = 1_600_000_000;
export const NOW = 1_800_000_000_000;

export interface ChatSeed {
  chatId: ChatId;
  data: UseChatData;
  extras?: ReadonlyMap<MessageId, MessageExtras>;
  parent?: BranchParent;
  // Null leaves the chat without a model, as a fresh install with no catalogue does.
  model: string | null;
  isSearchOn?: boolean;
  isThinkingOn?: boolean;
  // What an on-device model can do; a cloud model can always search and think here.
  capabilities?: readonly string[];
}

// Pins the value and answers any refetch with it, so an invalidation can never fall through to the empty database.
export function pin<T>(client: QueryClient, key: QueryKey, value: T): void {
  client.setQueryData(key, value);
  client.setQueryDefaults(key, { staleTime: Infinity, queryFn: (): T => value });
}

export function seedChat(client: QueryClient, seed: ChatSeed): void {
  const { chatId, model } = seed;
  pin(client, queryKeys.chat(chatId), seed.data);
  pin(client, queryKeys.messageExtras(chatId), seed.extras ?? new Map());
  if (seed.parent !== undefined) pin(client, queryKeys.chatParent(chatId), seed.parent);
  pin(client, queryKeys.chatModel(chatId), model);
  pin(client, queryKeys.chatComposerModes(chatId), {
    thinkEnabled: seed.isThinkingOn ?? false,
    webSearchEnabled: seed.isSearchOn ?? true,
  });
  if (model === null) {
    pin<CloudModel[]>(client, queryKeys.cloudModels(), []);
    return;
  }
  if (isOnDeviceModelName(model)) {
    pin<CloudModel[]>(client, queryKeys.cloudModels(), [{ name: "glm-5.3" }]);
    pin<OnDeviceModelInfo[]>(client, queryKeys.onDeviceInstalled(), [
      { model, bytes: PREVIEW_MODEL_BYTES, capabilities: [...(seed.capabilities ?? [COMPLETION_CAPABILITY])] },
    ]);
    return;
  }
  pin<CloudModel[]>(client, queryKeys.cloudModels(), [{ name: model }]);
  pin<ModelDetails>(client, queryKeys.modelDetails(model), {
    capabilities: [COMPLETION_CAPABILITY, TOOLS_CAPABILITY, THINKING_CAPABILITY],
    contextLength: null,
  });
}

export interface TurnSpec {
  role: MessageRole;
  content: string;
  status?: MessageStatus;
  errorCode?: MessageErrorCode;
  model?: string;
  thinking?: string;
  thinkingSeconds?: number;
  hasSentWithWebSearch?: boolean;
  hasSentWithThink?: boolean;
  versionIndex?: number;
  versionCount?: number;
}

export function messageOf(chatId: ChatId, id: number, spec: TurnSpec): DbMessage {
  const isUser = spec.role === "user";
  return {
    id: asMessageId(id),
    chatId,
    role: spec.role,
    content: spec.content,
    thinking: spec.thinking ?? null,
    model: isUser ? null : (spec.model ?? "glm-5.3"),
    createdAt: NOW + id,
    updatedAt: NOW + id,
    thinkingTimeStart: spec.thinking !== undefined ? NOW : null,
    thinkingTimeEnd:
      spec.thinking !== undefined && spec.thinkingSeconds !== undefined
        ? NOW + spec.thinkingSeconds * MS_PER_SECOND
        : null,
    status: spec.status ?? "complete",
    errorCode: spec.errorCode ?? null,
    webSearchFailed: false,
    sentWithThink: spec.hasSentWithThink ?? false,
    sentWithWebSearch: spec.hasSentWithWebSearch ?? false,
    // The frames draw a search that ran, so the user row carries the mark the app reads for one.
    hasReadWeb: spec.hasSentWithWebSearch ?? false,
    versionIndex: spec.versionIndex ?? 0,
    versionCount: spec.versionCount ?? 1,
  };
}

export function chatOf(id: ChatId, model: string | null): DbChat {
  return {
    id,
    title: "Preview",
    createdAt: NOW,
    updatedAt: NOW,
    syncedAt: null,
    model,
    thinkEnabled: false,
    webSearchEnabled: true,
    parentChatId: null,
    parentMessageId: null,
  };
}

export function extrasOf(partial: Partial<MessageExtras>): MessageExtras {
  return {
    sources: [],
    memoryChanges: [],
    errorResetAt: null,
    stepStarts: [],
    ...partial,
  };
}

export interface LiveSpec {
  isStreaming?: boolean;
  isReasoning?: boolean;
  tool?: { name: string; query: string };
  preparing?: string;
}

export interface SeededProps {
  name: string;
  turns: readonly TurnSpec[];
  model?: string | null;
  extras?: ReadonlyMap<MessageId, MessageExtras>;
  live?: LiveSpec;
  // The composer's Thinking pill, which shows only while it is on.
  isThinkingOn?: boolean;
  isSearchOn?: boolean;
  // What an on-device model can do (a cloud one can search and think).
  capabilities?: readonly string[];
  draft?: string;
  // Lands on the latest turn, as a chat opens, instead of the first one most frames draw.
  isAtEnd?: boolean;
  children?: ReactNode;
}

// Seeds the caches and the live stores before the first render so the real screen never reads the database.
export function useSeed({ name, turns, model = "glm-5.3", extras, live, isThinkingOn = false, isSearchOn = true, capabilities }: SeededProps): ChatId {
  const queryClient = useQueryClient();
  const chatId = asChatId(`preview-${name}`);
  useState(() => {
    const data: UseChatData = {
      chat: chatOf(chatId, model),
      messages: turns.map((spec, i) => messageOf(chatId, i + 1, spec)),
      attachmentsByMessage: new Map(),
    };
    seedChat(queryClient, {
      chatId,
      data,
      model,
      isThinkingOn,
      isSearchOn,
      ...(extras !== undefined ? { extras } : {}),
      ...(capabilities !== undefined ? { capabilities } : {}),
    });
    return null;
  });
  const liveRef = useRef(live);
  useEffect(() => {
    const spec = liveRef.current;
    const store = useStreamingStore.getState();
    const controller = new AbortController();
    if (spec?.isStreaming === true) store.startStream(chatId, controller);
    if (spec?.isReasoning === true) store.setReasoning(chatId, true);
    if (spec?.tool !== undefined) store.setToolActivity(chatId, spec.tool);
    const preparing = spec?.preparing;
    // The composer warms the model on mount and clears the flag when that settles, so the frame's state is held.
    const unsubscribe =
      preparing === undefined
        ? undefined
        : useOnDevicePreparingStore.subscribe((state) => {
            if (state.model === null) state.setModel(preparing);
          });
    if (preparing !== undefined) useOnDevicePreparingStore.getState().setModel(preparing);
    return (): void => {
      unsubscribe?.();
      useStreamingStore.getState().endStream(chatId, controller);
      useOnDevicePreparingStore.getState().setModel(null);
    };
  }, [chatId]);
  return chatId;
}
