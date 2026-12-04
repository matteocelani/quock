// Assistant chat row; picks its surface off `message.status` so the bubble stays in one slot across the lifecycle.

import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { useToast } from "@/lib/hooks/useToast";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Share, Text, View } from "react-native";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import Globe from "lucide-react-native/icons/globe";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import { Button } from "@/components/ui/Button";
import { Markdown } from "@/components/ui/Markdown";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { SearchHitHighlight } from "@/components/chat/SearchHitHighlight";
import { VersionPager } from "@/components/chat/VersionPager";
import { MemoryNote } from "@/components/chat/MemoryNote";
import { ReplyActions } from "@/components/chat/ReplyActions";
import { SourcesRow } from "@/components/chat/SourcesRow";
import { SourcesSheet } from "@/components/chat/SourcesSheet";
import {
  isPagerShown,
  stepVersionIndex,
} from "@/modules/chat/lib/messageVersions";
import { StreamingCursor } from "@/components/chat/StreamingCursor";
import { ReplyNotice } from "@/components/chat/ReplyNotice";
import {
  PreparingIndicator,
  SearchingIndicator,
} from "@/components/chat/ReplyStatus";
import { ThinkingBlock } from "@/components/chat/ThinkingBlock";
import { ThinkingIndicator } from "@/components/chat/ThinkingIndicator";
import { useIsReasoning } from "@/modules/chat/hooks/useIsReasoning";
import { useIsStreamSilent } from "@/modules/chat/hooks/useIsStreamSilent";
import { useRevealedContent } from "@/modules/chat/hooks/useRevealedContent";
import { useUndoMemoryChange } from "@/modules/chat/hooks/useUndoMemoryChange";
import { useSwitchToOnDevice } from "@/modules/models/hooks/useSwitchToOnDevice";
import { COPIED_CONFIRM_MS } from "@/modules/chat/constants";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { DbMemoryChange, DbMessage } from "@/lib/db/types";
import { isOnDeviceModelName, isOnDeviceSupported } from "@/lib/onDevice/onDeviceLLM";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import { useOnDevicePreparingStore } from "@/modules/models/stores/onDevicePreparing.store";
import { useUIStore } from "@/lib/stores/ui.store";
import type { ReplyNoticeAction } from "@/components/chat/replyCopy";
import type { AnchorRect } from "@/lib/types/geometry";
import type { MessageId } from "@/lib/types/ids";

export interface AssistantMessageProps {
  message: DbMessage;
  isStreaming: boolean;
  anchorSpace: React.RefObject<View | null>;
  onRegenerate?: (assistantMessageId: MessageId) => void;
  onRetry?: (assistantMessageId: MessageId) => void;
  onFork?: (assistantMessageId: MessageId) => void;
  // Pages between the kept versions of a retried reply; the pager shows only when there is more than one.
  onSelectVersion?: (assistantMessageId: MessageId, index: number) => void;
  // Passed only to the last row: a continuation appends, so it is meaningful only where the conversation ends.
  onContinue?: (assistantMessageId: MessageId) => void;
  // Sources, memory lines and run facts saved with this reply.
  extras?: MessageExtras;
  // The turn this reply answers, which Edit Message on a declined card puts back in the composer.
  precedingUser?: DbMessage | null;
  // The latest earlier reply, which Branch on a too-long card carries less from.
  branchFromId?: MessageId | null;
  onNewChat?: () => void;
  // Opens the reasoning block before any touch; only a frame preview passes it.
  initialThinking?: { isOpen: boolean; openStep: number | null };
  // The term a search hit opened this reply on: the paragraph holding it gets the hit's wash.
  searchHitTerm?: string;
}

// The globe 6 before its note; the Continue or Retry chip 10 before "Interrupted".
const NOTE_GAP = 6;
const CHIP_ROW_GAP = 10;

// Dev previews only: stands in for an iPhone that runs on-device models, which the simulator cannot. Null in the app.
export const devPreviewOnDeviceSupport: { current: boolean | null } = { current: null };

const renderSearchHit = (children: React.ReactNode): React.ReactElement => (
  <SearchHitHighlight variant="block">{children}</SearchHitHighlight>
);

interface FailedReplyNoticeProps {
  message: DbMessage;
  resetAt: number | null;
  handlers: Partial<Record<ReplyNoticeAction, () => void>>;
}

// Its own component so only a failed row reads the model lists the usage-limit card's switch needs.
function FailedReplyNotice({ message, resetAt, handlers }: FailedReplyNoticeProps): React.ReactElement {
  const switchToOnDevice = useSwitchToOnDevice(message.chatId);
  const withSwitch = useMemo(() => ({ ...handlers, useOnDevice: switchToOnDevice }), [handlers, switchToOnDevice]);
  return (
    <ReplyNotice
      code={message.errorCode}
      handlers={withSwitch}
      model={message.model}
      resetAt={resetAt}
      isOnDevice={isOnDeviceModelName(message.model ?? "")}
      canUseOnDevice={devPreviewOnDeviceSupport.current ?? isOnDeviceSupported()}
    />
  );
}

// Non-fatal note on a landed bubble: the web search failed (auth/network) but the model still answered, so the user knows the reply wasn't grounded in a search.
function WebSearchFailedNote(): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center" style={{ gap: NOTE_GAP }}>
      <Globe size={iconSize.sm} color={colors.destructive} strokeWidth={strokeWidth.bold} />
      <Text className="font-sans text-footnote text-label-secondary">
        Web search was unavailable for this reply.
      </Text>
    </View>
  );
}

// design: 20-conversation.html#Conversation · markdown
function AssistantMessageImpl({
  message,
  isStreaming,
  anchorSpace,
  onRegenerate,
  onRetry,
  onFork,
  onSelectVersion,
  onContinue,
  extras,
  precedingUser = null,
  branchFromId = null,
  onNewChat,
  initialThinking,
  searchHitTerm,
}: AssistantMessageProps): React.ReactElement {
  const colors = useThemeColors();
  // Mid-stream web-tool status for this chat (cleared between rounds); shown only on the streaming row.
  const toolActivity = useStreamingStore((s) =>
    s.toolActivity.get(message.chatId),
  );
  // Retry, Branch and Share stay dim while any reply of the chat is being written.
  const isChatBusy = useStreamingStore((s) =>
    s.streamingChatIds.has(message.chatId),
  );
  const preparingModel = useOnDevicePreparingStore((s) => s.model);
  const openExcerptMenu = useUIStore((s) => s.openExcerptMenu);
  const toast = useToast();
  const router = useRouter();
  const openMemory = useCallback((): void => {
    router.push("/settings/memory");
  }, [router]);
  const startEdit = useEditMessageStore((s) => s.startEdit);
  const undoMemory = useUndoMemoryChange(message.chatId);
  // Scoped so only THIS message re-renders when its own unit is highlighted (others get a stable undefined).
  const activeHighlightKey = useUIStore((s) =>
    s.excerptMenuKey.startsWith(`${message.id}:`)
      ? s.excerptMenuKey
      : undefined,
  );
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => (): void => {
      if (copiedTimer.current !== null) clearTimeout(copiedTimer.current);
    },
    [],
  );
  const [isSourcesOpen, setIsSourcesOpen] = useState<boolean>(false);
  const handleCopy = useCallback((): void => {
    Clipboard.setStringAsync(message.content)
      .then(() => {
        // The icon itself says it was copied, so there is no toast.
        setIsCopied(true);
        if (copiedTimer.current !== null) clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setIsCopied(false), COPIED_CONFIRM_MS);
      })
      .catch((err: unknown) => {
        console.warn("AssistantMessage: clipboard write failed", err);
        toast({
          title: "Couldn't copy the reply.",
          description: "The clipboard isn't available right now.",
          tone: "error",
          action: { label: "Try Again", onPress: (): void => void Clipboard.setStringAsync(message.content) },
        });
      });
  }, [message.content, toast]);
  const handleRegenerate = useCallback((): void => {
    onRegenerate?.(message.id);
  }, [onRegenerate, message.id]);
  const handleRetry = useCallback((): void => {
    onRetry?.(message.id);
  }, [onRetry, message.id]);
  const handleFork = useCallback((): void => {
    onFork?.(message.id);
  }, [onFork, message.id]);
  const handleForkEarlier = useCallback((): void => {
    if (branchFromId !== null) onFork?.(branchFromId);
  }, [onFork, branchFromId]);
  const handleEditMessage = useCallback((): void => {
    if (precedingUser === null) return;
    startEdit({
      chatId: precedingUser.chatId,
      messageId: precedingUser.id,
      content: precedingUser.content,
    });
  }, [precedingUser, startEdit]);
  const handlePreviousVersion = useCallback((): void => {
    const target = stepVersionIndex(message.versionIndex, message.versionCount, "previous");
    if (target !== null) onSelectVersion?.(message.id, target);
  }, [onSelectVersion, message.id, message.versionIndex, message.versionCount]);
  const handleNextVersion = useCallback((): void => {
    const target = stepVersionIndex(message.versionIndex, message.versionCount, "next");
    if (target !== null) onSelectVersion?.(message.id, target);
  }, [onSelectVersion, message.id, message.versionIndex, message.versionCount]);
  const handleContinue = useCallback((): void => {
    onContinue?.(message.id);
  }, [onContinue, message.id]);
  const handleShare = useCallback((): void => {
    Share.share({ message: message.content }).catch((err: unknown) => {
      console.warn("AssistantMessage: share failed", err);
    });
  }, [message.content]);
  const handleUndo = useCallback(
    (change: DbMemoryChange): void => {
      undoMemory.mutate(change);
    },
    [undoMemory],
  );
  const handleLongPressExcerpt = useCallback(
    (unitKey: string, anchor: AnchorRect): void => {
      openExcerptMenu(unitKey, anchor);
    },
    [openExcerptMenu],
  );
  const isPending = message.status === "pending";
  const isReasoning = useIsReasoning(message.chatId);
  // Reasoning is the exact signal; silence covers everything it cannot see — the wait before a tool call, the
  // round-trip, the pause before the model commits. Together they leave no dead air unexplained.
  const isSilent = useIsStreamSilent(
    isStreaming,
    message.content.length + (message.thinking?.length ?? 0),
  );
  const isWorking = isStreaming && (isReasoning || isSilent);
  // Only the painted source is paced; every gate below still reads the real content, so the cursor and the working
  // indicator never flicker because the screen is a few characters behind.
  const revealedContent = useRevealedContent(message.content, isStreaming);
  const isError = message.status === "error";
  const isInterrupted = message.status === "interrupted";
  // Has the model produced any reasoning yet (think: true models stream `<think>` tokens before the answer).
  const hasThinking = message.thinking !== null && message.thinking.length > 0;
  const hasContent = message.content.length > 0;
  // A web tool is running right now — only on the live streaming row, never on older bubbles that share the chat's transient activity.
  const isSearching = isStreaming && toolActivity !== undefined;
  // While only reasoning streams, the thinking block is the live signal; a caret under it would point at nothing.
  const showCursor = !isPending && isStreaming && !hasContent && !hasThinking;
  // The on-device model is still loading its weights: the same slot as "Thinking", until the first token hands over.
  const isPreparing =
    isPending &&
    !hasContent &&
    !hasThinking &&
    preparingModel !== null &&
    (message.model === null || message.model === preparingModel);
  // Only before anything exists, or under a continuation's saved text, which would otherwise sit still and look ignored.
  // Once a fresh reply has reasoning text, the block owns the signal and shimmers its own header.
  const showThinkingIndicator =
    isPending && !isSearching && !isPreparing && (hasContent || !hasThinking);
  // A half answer offers Continue only; Retry leaves both the chip row and the icon row while Continue is on offer.
  const canContinue = isInterrupted && hasContent && onContinue !== undefined;
  // Non-fatal note: the search failed but the model still answered (hard failures take the error branch instead).
  const showWebSearchFailed =
    message.webSearchFailed && !isError && !isInterrupted;
  // Action row visible only once the response is fully landed — hide during pending / streaming / error / interrupted so the icons never offer retry over an in-flight answer.
  // A continuable half answer is the exception: its text is final until Continue, so it can still be copied, branched or shared.
  const showActionRow =
    (message.status === "complete" || canContinue) && hasContent;
  const sources = extras?.sources ?? [];
  const memoryChanges = useMemo(
    () => (extras?.memoryChanges ?? []).filter((change) => !change.isUndone),
    [extras?.memoryChanges],
  );
  const noticeHandlers = useMemo<
    Partial<Record<ReplyNoticeAction, () => void>>
  >(
    () => ({
      ...(onRetry !== undefined ? { tryAgain: handleRetry } : {}),
      ...(onFork !== undefined && branchFromId !== null
        ? { branch: handleForkEarlier }
        : {}),
      ...(onNewChat !== undefined ? { newChat: onNewChat } : {}),
      ...(precedingUser !== null ? { editMessage: handleEditMessage } : {}),
    }),
    [
      onRetry,
      handleRetry,
      onFork,
      branchFromId,
      handleForkEarlier,
      onNewChat,
      precedingUser,
      handleEditMessage,
    ],
  );
  return (
    <MessageBubble role="assistant" isStreaming={isStreaming}>
      {hasThinking ? (
        <ThinkingBlock
          key={message.id}
          thinking={message.thinking ?? ""}
          isStreaming={isStreaming}
          hasContent={hasContent}
          isWorking={isWorking}
          thinkingTimeStart={message.thinkingTimeStart}
          thinkingTimeEnd={message.thinkingTimeEnd}
          {...(extras !== undefined ? { stepStarts: extras.stepStarts } : {})}
          {...(initialThinking !== undefined
            ? {
                initialOpen: initialThinking.isOpen,
                initialOpenStep: initialThinking.openStep,
              }
            : {})}
        />
      ) : null}
      {hasContent || showCursor ? (
        // Excerpt actions only on a landed reply: mid-stream the list follows the tail, so a menu anchored to a moving unit would drift off it.
        <Markdown
          source={revealedContent}
          anchorSpace={anchorSpace}
          {...(showActionRow
            ? { onLongPressExcerpt: handleLongPressExcerpt }
            : {})}
          highlightPrefix={String(message.id)}
          activeHighlightKey={activeHighlightKey}
          trailing={isStreaming && !isPending ? <StreamingCursor /> : undefined}
          {...(searchHitTerm !== undefined ? { hitTerm: searchHitTerm, renderHit: renderSearchHit } : {})}
        />
      ) : null}
      {sources.length > 0 && !isStreaming ? (
        <SourcesRow sources={sources} onOpen={(): void => setIsSourcesOpen(true)} />
      ) : null}
      {memoryChanges.length > 0 && !isStreaming
        ? memoryChanges.map((change) => (
            <MemoryNote
              key={change.id}
              change={change}
              onUndo={handleUndo}
              onManage={openMemory}
            />
          ))
        : null}
      {isStreaming && toolActivity ? (
        <SearchingIndicator activity={toolActivity} />
      ) : null}
      {showThinkingIndicator ? <ThinkingIndicator /> : null}
      {isPreparing && preparingModel !== null ? (
        <PreparingIndicator model={preparingModel} />
      ) : null}
      {showWebSearchFailed ? <WebSearchFailedNote /> : null}
      {isError ? (
        <FailedReplyNotice message={message} resetAt={extras?.errorResetAt ?? null} handlers={noticeHandlers} />
      ) : null}
      {/* design: 20-conversation.html#Conversation · interrupted */}
      {/* design: 20-conversation.html#Conversation · interrupted (retry) */}
      {isInterrupted ? (
        <View className="flex-row flex-wrap items-center" style={{ gap: CHIP_ROW_GAP }}>
          {canContinue ? (
            <Button variant="secondary" size="md" onPress={handleContinue}>
              <ArrowRight size={componentLayout.replyNoticeBody.actionIcon} color={colors.label} strokeWidth={strokeWidth.heavy} />
              <Text className="font-sans font-semibold text-subhead text-label" style={{ marginLeft: componentLayout.replyNotice.actionIconGap }}>
                Continue
              </Text>
            </Button>
          ) : onRetry !== undefined ? (
            <Button variant="secondary" size="md" onPress={handleRetry}>
              <RotateCw size={componentLayout.replyNoticeBody.actionIcon} color={colors.label} strokeWidth={strokeWidth.heavy} />
              <Text className="font-sans font-semibold text-subhead text-label" style={{ marginLeft: componentLayout.replyNotice.actionIconGap }}>
                Retry
              </Text>
            </Button>
          ) : null}
          <Text className="font-sans text-footnote text-label-secondary">
            Interrupted
          </Text>
        </View>
      ) : null}
      {onSelectVersion !== undefined && isPagerShown(message) ? (
        <VersionPager
          index={message.versionIndex}
          total={message.versionCount}
          onPrevious={handlePreviousVersion}
          onNext={handleNextVersion}
        />
      ) : null}
      {showActionRow ? (
        <ReplyActions
          hasCopy
          hasRetry={(onRegenerate !== undefined || onRetry !== undefined) && !canContinue}
          hasBranch={onFork !== undefined}
          hasShare
          isBusy={isChatBusy}
          isCopied={isCopied}
          onCopy={handleCopy}
          onRetry={onRegenerate !== undefined ? handleRegenerate : handleRetry}
          onBranch={handleFork}
          onShare={handleShare}
        />
      ) : null}
      {sources.length > 0 ? (
        <SourcesSheet
          visible={isSourcesOpen}
          sources={sources}
          onClose={(): void => setIsSourcesOpen(false)}
        />
      ) : null}
    </MessageBubble>
  );
}

function areEqual(
  prev: AssistantMessageProps,
  next: AssistantMessageProps,
): boolean {
  // Repo updates allocate a new message object on every content/status change, so reference identity suffices.
  return (
    prev.message === next.message &&
    prev.isStreaming === next.isStreaming &&
    prev.onRegenerate === next.onRegenerate &&
    prev.onRetry === next.onRetry &&
    prev.onFork === next.onFork &&
    prev.onSelectVersion === next.onSelectVersion &&
    prev.onContinue === next.onContinue &&
    prev.extras === next.extras &&
    prev.precedingUser === next.precedingUser &&
    prev.branchFromId === next.branchFromId &&
    prev.onNewChat === next.onNewChat &&
    prev.initialThinking === next.initialThinking &&
    prev.searchHitTerm === next.searchHitTerm
  );
}

export const AssistantMessage = React.memo(AssistantMessageImpl, areEqual);
