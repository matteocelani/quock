// Dev only: fills every cache a chat screen reads (thread, model, composer toggles) so the real screen never reads the
// database and draws exactly the frame's state.

import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import type { BranchParent } from "@/modules/chat/hooks/useGetBranchParent";
import type { CloudModel } from "@/modules/models/api/models";
import {
  COMPLETION_CAPABILITY,
  THINKING_CAPABILITY,
  TOOLS_CAPABILITY,
} from "@/modules/models/constants";

const PREVIEW_MODEL_BYTES = 1_600_000_000;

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
function pin<T>(client: QueryClient, key: QueryKey, value: T): void {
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
  pin<string[]>(client, queryKeys.modelCapabilities(model), [
    COMPLETION_CAPABILITY,
    TOOLS_CAPABILITY,
    THINKING_CAPABILITY,
  ]);
}
