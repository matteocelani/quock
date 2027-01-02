// FlashList of messages — follows token streams only when the user is pinned to the tail.

import { FlashList, type FlashListRef } from "@shopify/flash-list";
import clsx from "clsx";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { View } from "react-native";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { DbAttachment, DbMessage } from "@/lib/db/types";
import { componentLayout } from "@/lib/design/tokens";
import type { MessageId } from "@/lib/types/ids";
import { AssistantMessage } from "@/components/chat/AssistantMessage";
import { ReadingColumn } from "@/components/layout/ReadingColumn";
import { useFollowGestures } from "@/components/chat/useFollowGestures";
import { useIsFreshReply } from "@/components/chat/useIsFreshReply";
import { useOfferedJump } from "@/components/chat/useOfferedJump";
import { useTailPin } from "@/components/chat/useTailPin";
import { HoldOpeningContext, useThreadOpening } from "@/components/chat/useThreadOpening";
import { DEFAULT_BOTTOM_INSET, LIST_DRAW_DISTANCE } from "@/modules/chat/constants";
import { UserMessage } from "@/components/chat/UserMessage";
import { SearchHitHighlight } from "@/components/chat/SearchHitHighlight";
import { hasTurnReadWeb } from "@/modules/chat/lib/turnReadWeb";
import { threadTailPad } from "@/modules/chat/lib/threadTailPad";
import { turnsBefore } from "@/modules/chat/lib/turnsBefore";
import type { SearchHitTarget } from "@/modules/chat/types";

// Lets the composer drive scroll-to-latest while OWNING the floating button itself — the button rides the composer's keyboard lift, so it lives there, not here.
export interface MessageListHandle {
  scrollToLatest: () => void;
  scrollToMessage: (id: MessageId) => void;
}

export interface MessageListProps {
  messages: DbMessage[];
  isStreaming: boolean;
  /** Space at the top of the scroll content so the first row clears the floating header instead of being hidden behind it. */
  topInset?: number;
  bottomInset?: number;
  // Reports whether the user has scrolled off the tail so the composer can show its jump-to-latest button.
  onScrolledUpChange?: (isScrolledUp: boolean) => void;
  onRegenerate?: (assistantMessageId: MessageId) => void;
  onRetry?: (assistantMessageId: MessageId) => void;
  onFork?: (assistantMessageId: MessageId) => void;
  onContinue?: (assistantMessageId: MessageId) => void;
  onEdit?: (userMessageId: MessageId, newContent: string) => void;
  // Starts a fresh chat; offered on the too-long card.
  onNewChat?: () => void;
  // Sources, memory lines and run facts of the chat's replies, by message id.
  extrasByMessage?: ReadonlyMap<MessageId, MessageExtras>;
  onSelectVersion?: (assistantMessageId: MessageId, index: number) => void;
  // Sits at the top of the thread, above the first turn (the "Branched from" line).
  header?: React.ReactElement;
  // A message a search hit opened: the list scrolls to it, washes it for a moment and marks the term.
  highlight?: SearchHitTarget;
  attachmentsByMessage?: ReadonlyMap<MessageId, DbAttachment[]>;
  anchorSpace: React.RefObject<View | null>;
  // Stays on the first turn at mount instead of jumping to the latest one.
  shouldOpenAtStart?: boolean;
}

const messageKey = (item: DbMessage): string => String(item.id);
// design: 20-conversation.html#Conversation · complete
function MessageListInner(
  {
    messages,
    isStreaming,
    topInset = 0,
    bottomInset = DEFAULT_BOTTOM_INSET,
    onScrolledUpChange,
    onRegenerate,
    onRetry,
    onFork,
    onContinue,
    onEdit,
    onNewChat,
    extrasByMessage,
    onSelectVersion,
    header,
    highlight,
    attachmentsByMessage,
    anchorSpace,
    shouldOpenAtStart = false,
  }: MessageListProps,
  ref: React.ForwardedRef<MessageListHandle>,
): React.ReactElement {
  const listRef = useRef<FlashListRef<DbMessage>>(null);
  const viewportRef = useRef<number>(0);
  const hasOwnPlace = highlight !== undefined || shouldOpenAtStart;
  const opening = useThreadOpening({ listRef, viewportRef, lastStatus: messages.at(-1)?.status, isStreaming, hasOwnPlace });
  const { isOpening, isOpeningRef } = opening;
  // Gates the streaming auto-scroll; a ref so deferred scrolls read it synchronously. Mirrored to isScrolledUp so the composer's jump-to-latest button can render.
  // Opening at the start counts the current tail as already seen and unfollowed, so no mount scroll runs.
  const isAtBottomRef = useRef<boolean>(!shouldOpenAtStart);
  const isDraggingRef = useRef<boolean>(false);
  const lastMessageIdRef = useRef<MessageId | null>(shouldOpenAtStart ? (messages.at(-1)?.id ?? null) : null);
  const [isScrolledUp, setIsScrolledUp] = useState<boolean>(false);
  const touchedAtRef = useRef<number>(0);
  // Single writer for the follow flag: the ref drives the auto-scroll logic, the state drives the button. setState dedupes, so frequent calls don't re-render.
  const setFollow = useCallback((isFollowing: boolean): void => {
    isAtBottomRef.current = isFollowing;
    setIsScrolledUp(!isFollowing);
    if (isFollowing) touchedAtRef.current = 0;
  }, []);
  // Surface the scrolled-up flag so the composer can show its button (which rides the composer's own keyboard lift).
  useEffect(() => {
    onScrolledUpChange?.(isScrolledUp);
  }, [isScrolledUp, onScrolledUpChange]);
  // An empty term only opens the chat at the message (a tapped answer notification): nothing to mark.
  const marked = highlight !== undefined && highlight.query !== "" ? highlight : undefined;
  const markHit = useCallback(
    (item: DbMessage, row: React.ReactElement): React.ReactElement =>
      item.id === marked?.messageId ? <SearchHitHighlight key={`${item.id}:${marked.query}`}>{row}</SearchHitHighlight> : row,
    [marked],
  );
  const renderItem = useCallback(
    ({
      item,
      index,
    }: {
      item: DbMessage;
      index: number;
    }): React.ReactElement => {
      const isLast = index === messages.length - 1;
      const isLastAssistantStreaming =
        isLast && item.role === "assistant" && isStreaming;
      if (item.role === "user") {
        const rowAttachments = attachmentsByMessage?.get(item.id);
        const props: React.ComponentProps<typeof UserMessage> = { message: item, hasReadWeb: hasTurnReadWeb(messages, index) };
        if (rowAttachments !== undefined) props.attachments = rowAttachments;
        if (onEdit !== undefined) props.onEdit = onEdit;
        return <ReadingColumn surface="thread">{markHit(item, <UserMessage {...props} />)}</ReadingColumn>;
      }
      // Tool messages reuse the assistant row in v1 since their content already contains the formatted tool output.
      const aProps: React.ComponentProps<typeof AssistantMessage> = {
        message: item,
        isStreaming: isLastAssistantStreaming,
        anchorSpace,
      };
      if (item.id === marked?.messageId) aProps.searchHitTerm = marked.query;
      if (onRegenerate !== undefined) aProps.onRegenerate = onRegenerate;
      if (onRetry !== undefined) aProps.onRetry = onRetry;
      if (onFork !== undefined) aProps.onFork = onFork;
      if (onSelectVersion !== undefined) aProps.onSelectVersion = onSelectVersion;
      const rowExtras = extrasByMessage?.get(item.id);
      if (rowExtras !== undefined) aProps.extras = rowExtras;
      if (onNewChat !== undefined) aProps.onNewChat = onNewChat;
      if (item.status === "error") {
        // A failed turn offers the message it answered (to edit) and the reply before it (to branch from).
        Object.assign(aProps, turnsBefore(messages, index));
      }
      if (isLast && onContinue !== undefined) aProps.onContinue = onContinue;
      // A reply washes only the paragraph that matched (inside the row), so the row itself is left bare.
      return <ReadingColumn surface="thread"><AssistantMessage {...aProps} /></ReadingColumn>;
    },
    [isStreaming, onRegenerate, onRetry, onFork, onContinue, onEdit, onNewChat, extrasByMessage, onSelectVersion, attachmentsByMessage, anchorSpace, messages, marked, markHit],
  );
  const getItemType = useCallback((item: DbMessage): string => item.role, []);
  const { onBeginDrag, onEndDrag, onMomentumEnd, onScrollToTop } = useFollowGestures({ listRef, isDraggingRef, setFollow });
  const handleScrollToBottom = useCallback((): void => {
    // Tapping the button proves no finger is on the list, which also heals a drag flag leaked by Android's ACTION_CANCEL (it can swallow end-drag).
    isDraggingRef.current = false;
    setFollow(true);
    listRef.current?.scrollToEnd({ animated: true });
  }, [setFollow]);
  const scrollToMessage = useCallback(
    (id: MessageId): void => {
      const index = messages.findIndex((m) => m.id === id);
      if (index < 0) return;
      isDraggingRef.current = false;
      // Unpinned without offering the jump: the frames show it only after the user has scrolled.
      isAtBottomRef.current = false;
      // The hit opens a fixed band under the header, so the question that led to it stays in view above it. By offset,
      // not by index: FlashList caps an index scroll short of the composer's room, which would leave the hit under it.
      const list = listRef.current;
      const layout = list?.getLayout(index);
      if (list === null || list === undefined || layout === undefined) return;
      list.scrollToOffset({ offset: Math.max(0, list.getFirstItemOffset() + layout.y - topInset - componentLayout.searchHit.contextAbove), animated: false });
    },
    [messages, topInset],
  );
  useImperativeHandle(
    ref,
    () => ({ scrollToLatest: handleScrollToBottom, scrollToMessage }),
    [handleScrollToBottom, scrollToMessage],
  );
  // An opened search hit holds the tail scroll back until it has been brought into view, once per hit.
  const focusedHitRef = useRef<string | null>(null);
  const hitKey = highlight === undefined ? null : `${highlight.messageId}:${highlight.query}`;
  const isHitPending = hitKey !== null && focusedHitRef.current !== hitKey;
  useEffect(() => {
    if (highlight === undefined || hitKey === null || focusedHitRef.current === hitKey) return;
    if (!messages.some((m) => m.id === highlight.messageId)) return;
    focusedHitRef.current = hitKey;
    requestAnimationFrame(() => scrollToMessage(highlight.messageId));
  }, [highlight, hitKey, messages, scrollToMessage]);
  // Auto-scroll on new tail, or during streaming only when pinned. An active drag always wins: the user's gesture is fresher intent than any auto-scroll.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last) return;
    const isNew = lastMessageIdRef.current !== last.id;
    lastMessageIdRef.current = last.id;
    if (isDraggingRef.current || isHitPending) return;
    if (isNew) setFollow(true);
    if (isOpeningRef.current) return;
    if (isNew || isAtBottomRef.current) {
      // Defer one frame so FlashList has measured the new row, then re-check: a token can queue this scroll one frame before the user grabs the list.
      requestAnimationFrame(() => {
        if (!isDraggingRef.current && (isNew || isAtBottomRef.current)) {
          listRef.current?.scrollToEnd({ animated: !isStreaming });
        }
      });
    }
  }, [messages, isStreaming, setFollow, isHitPending, isOpeningRef]);
  // Retry and regenerate reuse the same row id, so the new-tail check misses them; a stream that starts from an empty reply should re-pin.
  const shouldOpenAtStartRef = useRef<boolean>(shouldOpenAtStart);
  const offerJumpIfLong = useOfferedJump(viewportRef, setFollow);
  const isFreshReplyRef = useIsFreshReply(messages.at(-1));
  useEffect(() => {
    if (!isStreaming || isDraggingRef.current || !isFreshReplyRef.current) return;
    // A thread opened at its start that is already streaming stays put until the user moves.
    if (shouldOpenAtStartRef.current) {
      shouldOpenAtStartRef.current = false;
      return;
    }
    setFollow(true);
    requestAnimationFrame(() => {
      if (!isDraggingRef.current && isAtBottomRef.current) {
        listRef.current?.scrollToEnd({ animated: false });
      }
    });
  }, [isFreshReplyRef, isStreaming, setFollow]);
  const { followHeight, releaseLanding } = useTailPin({ listRef, isAtBottomRef, isDraggingRef, touchedAtRef, isOpeningRef, isStreaming, bottomInset });
  return (
    <HoldOpeningContext.Provider value={opening.hold}>
    <View className={clsx("flex-1", isOpening && "opacity-0")} testID="thread">
      <FlashList<DbMessage>
        ref={listRef}
        data={messages}
        renderItem={renderItem}
        keyExtractor={messageKey}
        getItemType={getItemType}
        // Draws the last turn first. Dropped before it shows, or FlashList goes back to the top of that turn on later commits.
        initialScrollIndex={opening.isPlacing ? messages.length - 1 : undefined}
        ListHeaderComponent={header === undefined ? undefined : <ReadingColumn surface="thread">{header}</ReadingColumn>}
        onScrollBeginDrag={onBeginDrag}
        onScrollEndDrag={onEndDrag}
        onScrollToTop={onScrollToTop}
        // Dragging the thread down takes the keyboard away with the finger, as iOS does.
        keyboardDismissMode="interactive"
        // A tap on a reply's action lands on the first try with the keyboard up; a tap on bare thread still puts it away.
        keyboardShouldPersistTaps="handled"
        onMomentumScrollEnd={onMomentumEnd}
        onLayout={(e): void => {
          viewportRef.current = e.nativeEvent.layout.height;
        }}
        onContentSizeChange={(_w: number, h: number): void => {
          offerJumpIfLong(h);
          opening.follow(h);
          if (!isHitPending) followHeight();
        }}
        onTouchStart={releaseLanding}
        contentContainerStyle={{ paddingTop: topInset, paddingBottom: threadTailPad(bottomInset, isStreaming, messages) }}
        drawDistance={LIST_DRAW_DISTANCE}
      />
    </View>
    </HoldOpeningContext.Provider>
  );
}

export const MessageList = React.memo(forwardRef(MessageListInner));
