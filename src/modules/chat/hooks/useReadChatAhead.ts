// Has the chat's on-device model read the notes about the user and the earlier turns while the next message is typed,
// so the send waits for the new words alone. From the field's focus on: a chat that is only looked at costs nothing.

import { useEffect } from "react";
import { AppState } from "react-native";
import { useDb } from "@/lib/contexts/DbContext";
import { engineOf } from "@/lib/onDevice/localEngines";
import { subscribeOnDeviceIdle } from "@/lib/onDevice/onDeviceEngine";
import { subscribeOnDevicePullEnd } from "@/lib/onDevice/onDeviceLLM";
import type { ChatId } from "@/lib/types/ids";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useIsMemoryOn } from "@/modules/chat/hooks/useIsMemoryOn";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import { readOnDeviceOpening } from "@/modules/chat/lib/chatOpening";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import {
  useHasConfirmedToolsCapability,
  useHasThinkingCapability,
  useHasVisionCapability,
} from "@/modules/models/hooks/useModelCapabilities";

export function useReadChatAhead(chatId: ChatId, isWriting: boolean): void {
  const { messages, attachments, memory } = useDb();
  const { sendModel } = useChatModel(chatId);
  const modelName = sendModel?.name;
  const hasVision = useHasVisionCapability(modelName);
  const hasConfirmedTools = useHasConfirmedToolsCapability(modelName);
  const hasThinking = useHasThinkingCapability(modelName);
  // The send's own rule: with other notes than the send's, nothing read here would be reused.
  const isMemoryEnabled = useIsMemoryOn(modelName);
  const { thinkEnabled } = useChatComposerModes(chatId);
  const think = thinkEnabled && hasThinking;
  // A reply being written is not in the database whole yet; once it is, this reads again.
  const isStreaming = useIsStreaming(chatId);
  const isOn = isWriting && !isStreaming;
  useEffect(() => {
    const engine = isOn && modelName ? engineOf(modelName) : null;
    if (!modelName || !engine?.canReadAhead) return;
    let isLeft = false;
    const read = async (): Promise<void> => {
      try {
        const turns = await readOnDeviceOpening(
          { messages, attachments, memory },
          chatId,
          { hasVision, isMemoryEnabled, hasConfirmedTools },
        );
        if (isLeft || turns.length === 0) return;
        await engine.prepare(modelName, { turns, think });
      } catch (err) {
        // Best effort: the send reads whatever is missing.
        console.warn("useReadChatAhead: read failed", err);
      }
    };
    // Asked again after what refuses or drops it: another chat's reply, an install, a stay in the background. The engine
    // skips what it has already read.
    const idle = subscribeOnDeviceIdle((): void => void read());
    const pullEnd = subscribeOnDevicePullEnd((): void => void read());
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") void read();
    });
    void read();
    return (): void => {
      isLeft = true;
      idle.remove();
      pullEnd.remove();
      appState.remove();
    };
  }, [
    attachments,
    chatId,
    hasConfirmedTools,
    hasVision,
    isMemoryEnabled,
    isOn,
    memory,
    messages,
    modelName,
    think,
  ]);
}
