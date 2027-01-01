// What the Mac menu bar is built from.

import type { MacMenuItem } from "@/lib/mac/types";
import type { AppWindow } from "@/lib/stores/macWindow.store";

export interface MacMenuState {
  // Nothing but Settings, Help and the system's own commands answers, and there is no Models window.
  isFirstRun: boolean;
  // What acts on a page waits for its window.
  front: AppWindow | "none";
  // A sheet has that window until it is answered.
  isMainHeld: boolean;
  isModelsHeld: boolean;
  // An installed model is selected in the Models window.
  canCommandRow: boolean;
  // The Models window shows a table to filter.
  canFilterModels: boolean;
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

export function firstRunMenuState(channelItems: readonly MacMenuItem[]): MacMenuState {
  return {
    isFirstRun: true,
    front: "main",
    isMainHeld: false,
    isModelsHeld: false,
    canCommandRow: false,
    canFilterModels: false,
    isOllamaRunning: false,
    isTyping: false,
    canAttach: false,
    hasText: false,
    isStreaming: false,
    hasUserMessage: false,
    hasReply: false,
    hasFinishedReply: false,
    hasPreviousVersion: false,
    hasNextVersion: false,
    isPinned: false,
    hasOtherChats: false,
    canUndoDelete: false,
    canEnlarge: false,
    canShrink: false,
    isDefaultSize: true,
    modelItems: [],
    thinkingItems: [],
    canSearch: false,
    isSearchOn: false,
    unloadName: null,
    channelItems,
  };
}
