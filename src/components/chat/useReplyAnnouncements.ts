// VoiceOver hears what sighted people see change in a live reply, spoken without moving focus (70-system behaviour
// spec): thinking, a web tool running, the reply finishing or failing. A failure also plays its haptic.

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { AccessibilityInfo } from "react-native";
import { getReplyNotice, toolStatusLine } from "@/components/chat/replyCopy";
import { readReplyNoticeWords, replyBlockReason } from "@/components/mac/thread/replyNoticeWords";
import { noteReplyFailure } from "@/components/mac/useAnnounced";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { REPLY_EXTRAS_SETTLE_MS } from "@/modules/chat/constants";
import { useIsReasoning } from "@/modules/chat/hooks/useIsReasoning";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { DbMessage } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";

const TRAILING_ELLIPSIS = /…$/;

export function useReplyAnnouncements(chatId: ChatId, tail: DbMessage | undefined, extras: MessageExtras | undefined): void {
  const queryClient = useQueryClient();
  const haptics = useHaptics();
  const isStreaming = useIsStreaming(chatId);
  const isReasoning = useIsReasoning(chatId);
  const activity = useStreamingStore((s) => s.toolActivity.get(chatId));
  // Read when the stream ends, not subscribed to: the tail changes on every token.
  const tailRef = useRef<DbMessage | undefined>(tail);
  tailRef.current = tail;
  const extrasRef = useRef<MessageExtras | undefined>(extras);
  extrasRef.current = extras;
  // "Thinking" once per reply: a model that reasons between tool rounds would otherwise repeat it.
  const hasAnnouncedThinkingRef = useRef<boolean>(false);
  useEffect(() => {
    if (!isReasoning || hasAnnouncedThinkingRef.current) return;
    hasAnnouncedThinkingRef.current = true;
    AccessibilityInfo.announceForAccessibility("Thinking");
  }, [isReasoning]);
  useEffect(() => {
    if (activity === undefined) return;
    const line = toolStatusLine(activity.name, activity.query);
    AccessibilityInfo.announceForAccessibility(`${line.label} ${line.target.replace(TRAILING_ELLIPSIS, "")}`);
  }, [activity]);
  // Only a stream seen ending here speaks: opening a chat on an old error or answer stays quiet.
  const wasStreamingRef = useRef<boolean>(isStreaming);
  useEffect(() => {
    const wasStreaming = wasStreamingRef.current;
    wasStreamingRef.current = isStreaming;
    if (isStreaming) {
      if (!wasStreaming) hasAnnouncedThinkingRef.current = false;
      return undefined;
    }
    const last = tailRef.current;
    if (!wasStreaming || last === undefined || last.role !== "assistant") return undefined;
    if (last.status === "complete") {
      AccessibilityInfo.announceForAccessibility("Reply finished");
      return undefined;
    }
    if (last.status !== "error") return undefined;
    // A usage limit is a limit, not a fault: it plays Warning, every other failure plays Error.
    if (last.errorCode === "subscription") haptics.warning();
    else haptics.error();
    // The Mac's card has its own words, some from what Ollama said of the failure, which lands just after the reply ends.
    if (IS_MAC_BUILD) {
      noteReplyFailure(replyBlockReason(last));
      const timer = setTimeout(
        () => AccessibilityInfo.announceForAccessibility(readReplyNoticeWords(queryClient, last, extrasRef.current)),
        REPLY_EXTRAS_SETTLE_MS,
      );
      return (): void => clearTimeout(timer);
    }
    const notice = getReplyNotice(last.errorCode, {
      model: last.model,
      resetAt: extrasRef.current?.errorResetAt ?? null,
      isOnDevice: isOnDeviceModelName(last.model ?? ""),
    });
    AccessibilityInfo.announceForAccessibility(`${notice.title} ${notice.detail}`);
    return undefined;
  }, [isStreaming, haptics, queryClient]);
}
