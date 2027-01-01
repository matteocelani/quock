import React from "react";
import type { ThinkLevel } from "@/lib/db/chatModesRepository";
import type { ChatId } from "@/lib/types/ids";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { thinkFor, type ThinkOption, thinkOptions } from "@/modules/chat/lib/thinkLevel";
import { useGetOllamaModel } from "@/modules/models/hooks/useOllamaModels";

export interface UseChatThinkingResult {
  // Empty hides the control.
  options: readonly ThinkOption[];
  // Null is automatic, also when the chat's level is one this model lacks.
  level: ThinkLevel | null;
  setLevel: (level: ThinkLevel | null) => void;
}

const NO_VALUES: readonly ThinkLevel[] = [];

// The Mac's Thinking menu for one chat. Empty off the Mac, where Thinking stays on or off.
export function useChatThinking(chatId: ChatId, modelName: string | undefined): UseChatThinkingResult {
  const values = useGetOllamaModel(modelName).data?.thinking ?? NO_VALUES;
  const { thinkLevel, setThinkLevel } = useChatComposerModes(chatId, modelName);
  return React.useMemo(
    () => ({ options: thinkOptions(values), level: thinkFor(thinkLevel, values), setLevel: setThinkLevel }),
    [setThinkLevel, thinkLevel, values],
  );
}
