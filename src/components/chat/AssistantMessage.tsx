// Assistant chat row; picks its surface off `message.status` so the bubble stays in one slot across the lifecycle.

import React, { useCallback, useMemo } from "react";
import { View } from "react-native";
import { Markdown } from "@/components/chat/markdown/Markdown";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { SearchHitHighlight } from "@/components/chat/SearchHitHighlight";
import { MemoryNote } from "@/components/chat/MemoryNote";
import { ReplyFooter } from "@/components/chat/ReplyFooter";
import { SourcesRow } from "@/components/chat/SourcesRow";
import { StreamingCursor } from "@/components/chat/StreamingCursor";
import { FailedReplyNotice } from "@/components/chat/FailedReplyNotice";
import { WebSearchFailedNote } from "@/components/chat/WebSearchFailedNote";
import {
  EngineWaitIndicator,
  PreparingIndicator,
  SearchingIndicator,
} from "@/components/chat/ReplyStatus";
import { ThinkingBlock } from "@/components/chat/ThinkingBlock";
import { ThinkingIndicator } from "@/components/chat/ThinkingIndicator";
import { useEngineWait } from "@/modules/chat/hooks/useEngineWait";
import { useIsReasoning } from "@/modules/chat/hooks/useIsReasoning";
import { useIsStreamSilent } from "@/modules/chat/hooks/useIsStreamSilent";
import { useOpenMemory } from "@/modules/chat/hooks/useOpenMemory";
import { useRevealedContent } from "@/modules/chat/hooks/useRevealedContent";
import { useUpdateMemoryChangeUndone } from "@/modules/chat/hooks/useUpdateMemoryChangeUndone";
import { markSearchTerm } from "@/modules/chat/lib/markSearchTerm";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { DbMemoryChange, DbMessage } from "@/lib/db/types";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import { useOnDevicePreparingStore } from "@/modules/models/stores/onDevicePreparing.store";
import { useOverlayStore } from "@/lib/stores/overlay.store";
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

const renderSearchHit = (children: React.ReactNode): React.ReactElement => (
  <SearchHitHighlight variant="block">{children}</SearchHitHighlight>
);

// design: 20-conversation.html#Conversation · markdown
// design: 00-components.html#Components · Conversation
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
  // Mid-stream web-tool status for this chat (cleared between rounds); shown only on the streaming row.
  const toolActivity = useStreamingStore((s) =>
    s.toolActivity.get(message.chatId),
  );
  // Retry, Branch and Share stay dim while any reply of the chat is being written.
  const isChatBusy = useStreamingStore((s) =>
    s.streamingChatIds.has(message.chatId),
  );
  const preparingModel = useOnDevicePreparingStore((s) => s.model);
  const openExcerptMenu = useOverlayStore((s) => s.openExcerptMenu);
  const openMemory = useOpenMemory();
  const startEdit = useEditMessageStore((s) => s.startEdit);
  const undoMemory = useUpdateMemoryChangeUndone(message.chatId);
  // Scoped so only THIS message re-renders when its own unit is highlighted (others get a stable undefined).
  const activeHighlightKey = useOverlayStore((s) => (s.excerpt.key.startsWith(`${message.id}:`) ? s.excerpt.key : undefined));
  const openSources = useOverlayStore((s) => s.openSources);
  const handleRetry = useCallback((): void => {
    onRetry?.(message.id);
  }, [onRetry, message.id]);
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
  const waitedChatId = useEngineWait(isPending ? message.chatId : null);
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
  // Only the painted source carries the hit's bold markers; Copy and Share keep reading the reply as written.
  const markdownSource = useMemo(
    () => (searchHitTerm !== undefined ? markSearchTerm(revealedContent, searchHitTerm) : revealedContent),
    [revealedContent, searchHitTerm],
  );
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
    waitedChatId === null &&
    !hasContent &&
    !hasThinking &&
    preparingModel !== null &&
    (message.model === null || message.model === preparingModel);
  // Only before anything exists, or under a continuation's saved text, which would otherwise sit still and look ignored.
  // Once a fresh reply has reasoning text, the block owns the signal and shimmers its own header.
  const showThinkingIndicator =
    isPending && !isSearching && waitedChatId === null && !isPreparing && (hasContent || !hasThinking);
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
                isInitiallyOpen: initialThinking.isOpen,
                initialOpenStep: initialThinking.openStep,
              }
            : {})}
        />
      ) : null}
      {hasContent || showCursor ? (
        // Excerpt actions only on a landed reply: mid-stream the list follows the tail, so a menu anchored to a moving unit would drift off it.
        <Markdown
          source={markdownSource}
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
      {sources.length > 0 && !isStreaming && !IS_MAC_BUILD ? (
        <SourcesRow sources={sources} onOpen={(): void => openSources(message.id)} />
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
      {showThinkingIndicator ? <ThinkingIndicator chatId={message.chatId} /> : null}
      {waitedChatId !== null ? <EngineWaitIndicator chatId={waitedChatId} /> : null}
      {isPreparing && preparingModel !== null ? (
        <PreparingIndicator model={preparingModel} />
      ) : null}
      {showWebSearchFailed ? <WebSearchFailedNote /> : null}
      {isError ? (
        <FailedReplyNotice message={message} resetAt={extras?.errorResetAt ?? null} runDetail={extras?.runDetail} handlers={noticeHandlers} />
      ) : null}
      <ReplyFooter
        message={message}
        sources={isStreaming ? undefined : extras?.sources}
        canContinue={canContinue}
        shouldShowActionRow={showActionRow}
        isChatBusy={isChatBusy}
        onRegenerate={onRegenerate}
        onRetry={onRetry}
        onFork={onFork}
        onSelectVersion={onSelectVersion}
        onContinue={onContinue}
      />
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
