// Per-chat streaming state: which chats are mid-stream and their AbortControllers. Replaces the previous `StreamingProvider` + useReducer. Mutations rebuild the Set/Map so selective subscribers (e.g. `useIsStreaming(chatId)`) re-render only when their target id flips.

import { create } from "zustand";
import type { ChatId } from "@/lib/types/ids";

// Surfaced while an agentic tool runs mid-stream so the assistant row can show "Searching for {query}…". `query` doubles as the fetched URL for web_fetch.
export interface ToolActivity {
  name: string;
  query: string;
}

// A reply that has the downloaded-model engine, or waits for it: there is one engine, and it writes one reply at a time.
interface EngineTurn {
  chatId: ChatId;
  controller: AbortController;
}

// Replies ended by a sign-out or a wipe, not by a person's Stop: nobody is there to take a draft back.
const endedForAll = new WeakSet<AbortController>();
export function wasEndedForAll(controller: AbortController): boolean {
  return endedForAll.has(controller);
}

// Replies written in the cloud, which end with the account. Those of a model on this device do not need one.
const cloudReplies = new WeakSet<AbortController>();
export function noteCloudReply(controller: AbortController): void {
  cloudReplies.add(controller);
}

interface StreamingState {
  streamingChatIds: ReadonlySet<ChatId>;
  // Every turn from its tap, so one that is still starting can be aborted too; streamingChatIds follows once it shows.
  abortControllers: ReadonlyMap<ChatId, AbortController>;
  toolActivity: ReadonlyMap<ChatId, ToolActivity>;
  // Chats whose model is producing REASONING right now, as opposed to answer tokens. Volatile by nature: it flips many
  // times inside one turn, and nothing outside the live UI has any use for it.
  reasoningChatIds: ReadonlySet<ChatId>;
  // In the order the engine serves them, so the first is the one being written.
  engineTurns: readonly EngineTurn[];
  registerTurn: (chatId: ChatId, controller: AbortController) => void;
  startStream: (chatId: ChatId, controller: AbortController) => void;
  // Only the chat's current stream can end it: one that was replaced and finishes late changes nothing.
  endStream: (chatId: ChatId, controller: AbortController) => void;
  setToolActivity: (chatId: ChatId, activity: ToolActivity | null) => void;
  setReasoning: (chatId: ChatId, isReasoning: boolean) => void;
  joinEngine: (chatId: ChatId, controller: AbortController) => void;
  leaveEngine: (controller: AbortController) => void;
  abort: (chatId: ChatId) => void;
  abortAll: () => void;
  abortCloud: () => void;
}

export const useStreamingStore = create<StreamingState>((set, get) => ({
  streamingChatIds: new Set<ChatId>(),
  abortControllers: new Map<ChatId, AbortController>(),
  toolActivity: new Map<ChatId, ToolActivity>(),
  reasoningChatIds: new Set<ChatId>(),
  engineTurns: [],
  registerTurn: (chatId, controller): void => {
    set((s) => ({ abortControllers: new Map(s.abortControllers).set(chatId, controller) }));
  },
  startStream: (chatId, controller): void => {
    const streamingChatIds = new Set(get().streamingChatIds);
    streamingChatIds.add(chatId);
    const abortControllers = new Map(get().abortControllers);
    abortControllers.set(chatId, controller);
    set({ streamingChatIds, abortControllers });
  },
  endStream: (chatId, controller): void => {
    if (get().abortControllers.get(chatId) !== controller) return;
    const streamingChatIds = new Set(get().streamingChatIds);
    streamingChatIds.delete(chatId);
    const abortControllers = new Map(get().abortControllers);
    abortControllers.delete(chatId);
    const toolActivity = new Map(get().toolActivity);
    toolActivity.delete(chatId);
    const reasoningChatIds = new Set(get().reasoningChatIds);
    reasoningChatIds.delete(chatId);
    set({
      streamingChatIds,
      abortControllers,
      toolActivity,
      reasoningChatIds,
    });
  },
  setReasoning: (chatId, isReasoning): void => {
    const isCurrent = get().reasoningChatIds.has(chatId);
    if (isCurrent === isReasoning) return;
    const reasoningChatIds = new Set(get().reasoningChatIds);
    if (isReasoning) reasoningChatIds.add(chatId);
    else reasoningChatIds.delete(chatId);
    set({ reasoningChatIds });
  },
  setToolActivity: (chatId, activity): void => {
    const toolActivity = new Map(get().toolActivity);
    if (activity === null) {
      toolActivity.delete(chatId);
    } else {
      toolActivity.set(chatId, activity);
    }
    set({ toolActivity });
  },
  joinEngine: (chatId, controller): void => {
    set((s) => ({ engineTurns: [...s.engineTurns, { chatId, controller }] }));
  },
  leaveEngine: (controller): void => {
    set((s) => ({ engineTurns: s.engineTurns.filter((turn) => turn.controller !== controller) }));
  },
  abort: (chatId): void => {
    const controller = get().abortControllers.get(chatId);
    if (!controller) return;
    controller.abort();
    get().endStream(chatId, controller);
  },
  abortAll: (): void => {
    [...get().abortControllers].forEach(([chatId, controller]) => {
      endedForAll.add(controller);
      get().abort(chatId);
    });
  },
  abortCloud: (): void => {
    [...get().abortControllers].forEach(([chatId, controller]) => {
      if (!cloudReplies.has(controller)) return;
      endedForAll.add(controller);
      get().abort(chatId);
    });
  },
}));
