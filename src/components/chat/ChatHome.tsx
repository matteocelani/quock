// The conversation screen: the chat's turns, Home when it has none, and the composer, wired into ChatScreen's slots.

import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, type View } from "react-native";
import { BranchBanner } from "@/components/chat/BranchBanner";
import { chatFailedState, chatUnavailableState } from "@/components/chat/chatStates";
import { Composer } from "@/components/chat/Composer";
import { EmptyState } from "@/components/chat/EmptyState";
import { ExcerptMenu } from "@/components/chat/ExcerptMenu";
import { dismissKeyboardOnFlick } from "@/components/chat/keyboardDismissal";
import { LaterTurnsSheet } from "@/components/chat/LaterTurnsSheet";
import { MacEmptyChat } from "@/components/mac/MacEmptyChat";
import { MAC_THREAD_ACTIONS } from "@/components/mac/macThreadActions";
import { MacThreadCommands } from "@/components/mac/MacThreadCommands";
import { MessageList, type MessageListHandle } from "@/components/chat/MessageList";
import { SelectionActionsProvider, type SelectionActions } from "@/components/chat/SelectionActionsContext";
import { useReplyAnnouncements } from "@/components/chat/useReplyAnnouncements";
import { ChatScreen, type ChatComposerState, type ChatScreenGeometry } from "@/components/layout/ChatScreen";
import { AsyncContent } from "@/components/patterns/AsyncContent";
import { componentLayout } from "@/lib/design/tokens";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { toAsyncStatus } from "@/lib/hooks/asyncStatus";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useCloseChatOverlaysOnLeave, useOverlayStore } from "@/lib/stores/overlay.store";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { DEFAULT_BOTTOM_INSET } from "@/modules/chat/constants";
import { useAttachmentDraft } from "@/modules/chat/hooks/useAttachmentDraft";
import { useGetBranchParent } from "@/modules/chat/hooks/useGetBranchParent";
import { isChatNotFoundError, useChat } from "@/modules/chat/hooks/useChat";
import { useConversationActions } from "@/modules/chat/hooks/useConversationActions";
import { useGetMessageExtras } from "@/modules/chat/hooks/useGetMessageExtras";
import { useTrackOpenChat } from "@/modules/chat/hooks/useTrackOpenChat";
import { useUpdateMessageVersion } from "@/modules/chat/hooks/useUpdateMessageVersion";
import { laterTurnsCopy } from "@/modules/chat/lib/laterTurnsCopy";
import { newChatDraftKey } from "@/modules/chat/stores/chatDrafts.store";
import type { SearchHitTarget } from "@/modules/chat/types";

export interface ChatHomeProps {
  chatId: ChatId;
  // A message a search hit opened, to scroll to and mark.
  highlight?: SearchHitTarget;
  // Opens on the first turn instead of the latest (dev previews draw a thread from its top, as the design frames do).
  shouldOpenAtStart?: boolean;
  // Text already in the composer when the screen mounts.
  initialText?: string;
  // Marks the chat as this window's open one and clears its dot; only the route sets it, so dev previews write nothing.
  shouldTrackOpen?: boolean;
}

export function ChatHome({ chatId, highlight, shouldOpenAtStart = false, initialText, shouldTrackOpen = false }: ChatHomeProps): React.ReactElement {
  useTrackOpenChat(chatId, shouldTrackOpen);
  const router = useRouter();
  const isAttachOpen = useOverlayStore((s) => s.open?.kind === "attach");
  const closeOverlay = useOverlayStore((s) => s.close);
  useCloseChatOverlaysOnLeave(chatId);
  // Attachment draft lives here because it is composer-scoped, not navigation state.
  const { attachments, add: handleAttachResult, remove: handleRemoveAttachment, clear: handleClearAttachments } = useAttachmentDraft();
  // Scroll-to-latest button lives in the composer (rides its keyboard lift); the list reports visibility here and is driven via ref.
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const messageListRef = useRef<MessageListHandle>(null);
  // The excerpt overlay draws inside this root, so reply rows measure their long-press anchor against it.
  const rootRef = useRef<View | null>(null);
  const chatQuery = useChat(chatId);
  const { data, isLoading, isError, error } = chatQuery;
  const extrasByMessage = useGetMessageExtras(chatId);
  const handleNewChat = useCallback((): void => {
    router.replace("/c");
  }, [router]);
  // A deleted chat (clear-all wipes the cache, or the current chat is removed from history) makes useChat throw
  // "not found"; route to a fresh chat instead of dead-ending on the error screen. Genuine DB errors still show.
  const chatGone = isError && isChatNotFoundError(error);
  // A chat that never loaded here (a stale link, another device's chat) gets the notice; one that vanished under an open screen still redirects.
  const hasLoadedChatRef = useRef<boolean>(false);
  useEffect(() => {
    hasLoadedChatRef.current = false;
  }, [chatId]);
  useEffect(() => {
    if (data !== undefined) hasLoadedChatRef.current = true;
  }, [data]);
  const isUnavailable = chatGone && !hasLoadedChatRef.current;
  // On focus only: a chat cleared from Settings redirects when the user comes back, not by yanking them out of Settings.
  useFocusEffect(
    useCallback(() => {
      if (chatGone && hasLoadedChatRef.current) router.replace("/c");
    }, [chatGone, router]),
  );
  const messages = data?.messages ?? [];
  const actions = useConversationActions({ chatId, messages });
  const { isStreaming, isForking, canWebSearch, continueTurn, rewrite, deepDive, webSearch, deepDiveUnit, webSearchUnit } = actions;
  const jumpToLatest = useCallback((): void => messageListRef.current?.scrollToLatest(), []);
  // A tapped Continue is followed; one that starts by itself leaves the reader where they were.
  const handleContinue = useCallback(
    (id: MessageId): void => {
      messageListRef.current?.scrollToLatest();
      continueTurn(id);
    },
    [continueTurn],
  );
  // Same for a tapped Retry of the last reply; on an older one the question comes first.
  const { requestRetry } = rewrite;
  const lastMessageId = messages.at(-1)?.id;
  const handleRetry = useCallback(
    (id: MessageId): void => {
      if (id === lastMessageId) messageListRef.current?.scrollToLatest();
      requestRetry(id);
    },
    [lastMessageId, requestRetry],
  );
  // A refused send leaves the excerpt menu up; one that went closes it.
  const closeExcerptIf = useCallback(
    (isSent: boolean): void => {
      if (isSent) closeOverlay("excerpt");
    },
    [closeOverlay],
  );
  const handleUnitDeepDive = useCallback(
    (unitKey: string): void => closeExcerptIf(deepDiveUnit(unitKey)),
    [closeExcerptIf, deepDiveUnit],
  );
  const handleUnitWebSearch = useCallback(
    (unitKey: string): void => closeExcerptIf(webSearchUnit(unitKey)),
    [closeExcerptIf, webSearchUnit],
  );
  const selectionActions = useMemo<SelectionActions>(
    () => ({
      canWebSearch,
      isDisabled: isStreaming || isForking,
      onDeepDive: (text: string): void => closeExcerptIf(deepDive(text)),
      onWebSearch: (text: string): void => closeExcerptIf(webSearch(text)),
    }),
    [canWebSearch, closeExcerptIf, deepDive, isForking, isStreaming, webSearch],
  );
  const selectVersion = useUpdateMessageVersion(chatId);
  const branchParent = useGetBranchParent(chatId, data?.chat.parentChatId ?? null);
  const handleOpenParent = useCallback(
    (parentId: ChatId): void => {
      router.replace(`/c/${parentId}`);
    },
    [router],
  );
  const lastMessage = messages.at(-1);
  useReplyAnnouncements(chatId, lastMessage, lastMessage === undefined ? null : (extrasByMessage?.get(lastMessage.id)?.errorResetAt ?? null));
  // Hold the spinner while redirecting away from a deleted chat so the error/empty states never flash.
  const status = toAsyncStatus({ isLoading: isLoading || (chatGone && !isUnavailable), isError }, messages.length > 0);
  // A failed load that ISN'T a deletion (corrupt row, DB error) reads as an error, not a blank "new chat".
  const shouldShowError = status === "error" && !chatGone;
  const shouldShowUnavailable = status === "error" && chatGone;
  const shouldShowEmpty = status === "ready" && messages.length === 0;
  const accountId = useOllamaPrefsStore((s) => s.lastAccountId);
  const draftKey = IS_MAC_BUILD && status === "ready" ? (shouldShowEmpty ? newChatDraftKey(accountId) : chatId) : undefined;
  // A chat that failed to load keeps its composer in place but dimmed and inert, so nothing is sent into it; one that
  // is not there at all has nothing to write into, so the notice stands alone.
  const composerState: ChatComposerState = shouldShowError ? "inert" : shouldShowUnavailable ? "hidden" : "live";
  const renderThread = (geometry: ChatScreenGeometry, banner: React.ReactElement | undefined): React.ReactNode => (
    // design: 70-system.html#System · chat loading
    <AsyncContent
      status={status}
      data={messages}
      layout="screen"
      loading="spinner"
      retry={(): void => void chatQuery.refetch()}
      failed={(_error, retry) => (chatGone ? chatUnavailableState(handleNewChat) : chatFailedState(retry, handleNewChat))}
      // A failed chat keeps its dimmed composer in view; an unavailable one stands alone.
      bottomInset={chatGone ? 0 : componentLayout.stateView.screen.composerRoom}
    >
      {(turns) => turns.length === 0 && IS_MAC_BUILD ? (
        <MacEmptyChat top={geometry.top} composerHeight={geometry.composerHeight} />
      ) : turns.length === 0 ? (
        // The empty canvas scrolls only to hand the keyboard back: a drag down takes it away with the finger, as iOS
        // does, and a tap outside the field puts it away too.
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow"
          keyboardDismissMode="interactive"
          onScrollEndDrag={dismissKeyboardOnFlick}
          contentInsetAdjustmentBehavior="never"
          alwaysBounceVertical
          showsVerticalScrollIndicator={false}
          testID="home-canvas"
        >
          {/* design: 10-home.html#Home · keyboard */}
          <EmptyState
            isCompact={isAttachOpen}
            // On Home the hero centres between the header and the composer stack; it shrinks with the keyboard or the attach panel up.
            room={{
              top: geometry.orbBottom,
              composerHeight: geometry.composerHeight,
              fieldGrowth: geometry.fieldGrowth,
              disclaimerHeight: geometry.disclaimerHeight,
              safeBottom: geometry.safeBottom,
              ...(geometry.foldBottom !== undefined ? { foldBottom: geometry.foldBottom } : {}),
              isCrowded: isAttachOpen && attachments.length > 0,
            }}
          />
        </ScrollView>
      ) : (
        <MessageList
          // Another chat is another thread, with its own opening.
          key={chatId}
          ref={messageListRef}
          anchorSpace={rootRef}
          messages={messages}
          isStreaming={isStreaming}
          topInset={geometry.threadTop}
          bottomInset={geometry.bottomInset}
          onScrolledUpChange={setIsScrolledUp}
          onRegenerate={handleRetry}
          onRetry={handleRetry}
          onSelectVersion={selectVersion}
          header={banner}
          onFork={actions.fork}
          onContinue={handleContinue}
          onEdit={rewrite.requestEdit}
          attachmentsByMessage={data?.attachmentsByMessage}
          extrasByMessage={extrasByMessage}
          onNewChat={handleNewChat}
          shouldOpenAtStart={shouldOpenAtStart}
          {...(IS_MAC_BUILD ? { macActions: MAC_THREAD_ACTIONS } : {})}
          {...(highlight !== undefined ? { highlight } : {})}
        />
      )}
    </AsyncContent>
  );
  return (
    <SelectionActionsProvider value={selectionActions}>
      <ChatScreen
        rootRef={rootRef}
        initialComposerHeight={DEFAULT_BOTTOM_INSET}
        composerState={composerState}
        banner={
          branchParent === null ? undefined : (
            <BranchBanner parentId={branchParent.id} parentTitle={branchParent.title} onOpenParent={handleOpenParent} />
          )
        }
        thread={renderThread}
        composer={(report) => (
          <Composer
            chatId={chatId}
            attachments={attachments}
            onAttach={handleAttachResult}
            onEditSend={rewrite.requestEdit}
            shouldShowDisclaimer={shouldShowEmpty}
            onRemoveAttachment={handleRemoveAttachment}
            onClearAttachments={handleClearAttachments}
            onHeightChange={report.onHeightChange}
            onFieldGrowthChange={report.onFieldGrowthChange}
            onDisclaimerHeightChange={report.onDisclaimerHeightChange}
            isDisabled={report.isInert}
            isJumpToLatestVisible={isScrolledUp}
            onJumpToLatest={jumpToLatest}
            {...(initialText !== undefined ? { initialText } : {})}
            {...(draftKey !== undefined ? { draftKey } : {})}
          />
        )}
        // Sheets render unconditionally so their mount cost is paid once at screen-mount rather than on first open.
        overlays={(geometry) => (
          <>
            {/* design: 20-conversation.html#Conversation · send edit of older message */}
            <LaterTurnsSheet
              isOpen={rewrite.kind !== null}
              copy={laterTurnsCopy(rewrite.kind ?? "retry")}
              onDeleteLater={rewrite.confirmDeleteLater}
              onBranch={rewrite.confirmBranch}
              onCancel={rewrite.cancel}
            />
            <ExcerptMenu
              canWebSearch={canWebSearch}
              topInset={geometry.headerBottom}
              bottomInset={geometry.bottomInset}
              onDeepDive={handleUnitDeepDive}
              onWebSearch={handleUnitWebSearch}
            />
            {IS_MAC_BUILD ? (
              <MacThreadCommands
                messages={messages}
                onRetry={handleRetry}
                onBranch={actions.fork}
                onSelectVersion={selectVersion}
              />
            ) : null}
          </>
        )}
      />
    </SelectionActionsProvider>
  );
}
