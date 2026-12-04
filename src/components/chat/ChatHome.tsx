// Top-level chat screen — stitches header, MessageList, empty state, and Composer.

import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import MessageSquareOff from "lucide-react-native/icons/message-square-off";
import MessageSquareWarning from "lucide-react-native/icons/message-square-warning";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChatLoading } from "@/components/chat/ChatLoading";
import { ChatNotice } from "@/components/chat/ChatNotice";
import { componentLayout, opacity } from "@/lib/design/tokens";
import { DEFAULT_BOTTOM_INSET } from "@/modules/chat/constants";
import { isChatNotFoundError, useChat } from "@/modules/chat/hooks/useChat";
import { useCreateFork } from "@/modules/chat/hooks/useCreateFork";
import { useGetMessageExtras } from "@/modules/chat/hooks/useGetMessageExtras";
import { useBranchParent } from "@/modules/chat/hooks/useBranchParent";
import { useRewriteChoice } from "@/modules/chat/hooks/useRewriteChoice";
import { useSelectVersion } from "@/modules/chat/hooks/useSelectVersion";
import { useBranchResumeStore } from "@/modules/chat/stores/branchResume.store";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import { laterTurnsCopy } from "@/modules/chat/lib/laterTurnsCopy";
import { BranchBanner } from "@/components/chat/BranchBanner";
import { LaterTurnsSheet } from "@/components/chat/LaterTurnsSheet";
import { PhotoViewer } from "@/components/chat/PhotoViewer";
import { photoStamp } from "@/modules/chat/lib/photoStamp";
import { usePhotoViewerStore } from "@/modules/chat/stores/photoViewer.store";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import {
  useSendMessage,
  type RewriteOptions,
} from "@/modules/chat/hooks/useSendMessage";
import { useToast } from "@/lib/hooks/useToast";
import { useUIStore } from "@/lib/stores/ui.store";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { Composer } from "@/components/chat/Composer";
import { EmptyState } from "@/components/chat/EmptyState";
import { composerKeyboardLift, homeHeroRoom } from "@/modules/chat/lib/homeHeroRoom";
import {
  MessageList,
  type MessageListHandle,
} from "@/components/chat/MessageList";
import { useAttachmentDraft } from "@/modules/chat/hooks/useAttachmentDraft";
import type { SearchHitTarget } from "@/modules/chat/types";
import { SelectTextSheet } from "@/components/chat/SelectTextSheet";
import {
  SelectionActionsProvider,
  type SelectionActions,
} from "@/components/global/SelectionActionsContext";
import { ExcerptMenu } from "@/components/chat/ExcerptMenu";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useHasToolsCapability } from "@/modules/models/hooks/useModelCapabilities";
import {
  DEFAULT_DEEP_DIVE_INSTRUCTION,
  DEFAULT_WEB_SEARCH_INSTRUCTION,
  excerptPrompt,
} from "@/modules/chat/lib/selectionPrompts";
import { resolveExcerpt } from "@/modules/chat/lib/excerptSelection";
import { useSettingsStore } from "@/lib/stores/settings.store";

// A Try Again that fails again has nothing new to say, so it only leaves a trace in the log.
function warnRetry(err: unknown): void {
  console.warn("ChatHome: retry from a toast failed", err);
}

export interface ChatHomeProps {
  chatId: ChatId;
  // A message a search hit opened, to scroll to and mark.
  highlight?: SearchHitTarget;
  // Opens on the first turn instead of the latest (dev previews draw a thread from its top, as the design frames do).
  shouldOpenAtStart?: boolean;
  // Text already in the composer when the screen mounts.
  initialText?: string;
}

export function ChatHome({ chatId, highlight, shouldOpenAtStart = false, initialText }: ChatHomeProps): React.ReactElement {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // MessageList topInset = safe-area + floating header height; content scrolls UNDER the orbs.
  const listTopInset = insets.top + componentLayout.floatingHeader.height;
  // The first turn sits a fixed gap under the orbs, measured from the orb row the frames draw at the safe-area top.
  const threadTopInset = insets.top + componentLayout.floatingHeader.orbHeight + componentLayout.thread.topGap;
  // Reserve list bottom space for the composer plus, when open, the keyboard — as real content padding so FlashList's scrollToEnd lands the tail above both (its v2 scrollToEnd ignores the native keyboard inset).
  const isKeyboardVisible = useKeyboardState((s) => s.isVisible);
  const keyboardHeight = useKeyboardState((s) => s.height);
  // Measured composer height so the list inset tracks the bar as it grows (attachment/chip rows); seeded with
  // the static default for the first paint before onLayout reports the real size.
  const [composerHeight, setComposerHeight] =
    useState<number>(DEFAULT_BOTTOM_INSET);
  // How far the field has grown past one line: the Home hero holds its place while the text grows.
  const [fieldGrowth, setFieldGrowth] = useState<number>(0);
  const isAttachOpen = useUIStore((s) => s.attachOpen);
  const listBottomInset = isKeyboardVisible
    ? composerHeight + composerKeyboardLift(keyboardHeight, insets.bottom)
    : composerHeight;
  // Sheet visibility comes from the UI store; individual selectors so each sheet only re-renders when its own flag flips.
  const selectTextOpen = useUIStore((s) => s.selectTextOpen);
  const selectTextMessageId = useUIStore((s) => s.selectTextMessageId);
  const closeSelectText = useUIStore((s) => s.closeSelectText);
  const closeExcerptMenu = useUIStore((s) => s.closeExcerptMenu);
  const viewedPhoto = usePhotoViewerStore((st) => st.photo);
  const closePhoto = usePhotoViewerStore((st) => st.close);
  // A photo belongs to the chat it was opened in. The last one stays drawn while the viewer fades out.
  useEffect(() => closePhoto, [chatId, closePhoto]);
  const shownPhotoRef = useRef(viewedPhoto);
  if (viewedPhoto !== null) shownPhotoRef.current = viewedPhoto;
  const shownPhoto = shownPhotoRef.current;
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
  const hadChatRef = useRef<boolean>(false);
  useEffect(() => {
    hadChatRef.current = false;
  }, [chatId]);
  useEffect(() => {
    if (data !== undefined) hadChatRef.current = true;
  }, [data]);
  const isUnavailable = chatGone && !hadChatRef.current;
  useEffect(() => {
    if (chatGone && hadChatRef.current) router.replace("/c");
  }, [chatGone, router]);
  const isStreaming = useIsStreaming(chatId);
  const { retry, continueTurn, editAndResend, abort, send } =
    useSendMessage(chatId);
  const { model } = useChatModel(chatId);
  const canWebSearch = useHasToolsCapability(model?.name);
  const { webSearchEnabled } = useChatComposerModes(chatId);
  // Null means the user never reworded it, so the shipped default applies.
  const deepDiveInstruction = useSettingsStore((s) => s.deepDiveInstruction);
  const webSearchInstruction = useSettingsStore((s) => s.webSearchInstruction);
  const toast = useToast();
  const stopEdit = useEditMessageStore((st) => st.stopEdit);
  // A ref, not the mutation's isPending: that flips a render later, so a double-fired tap would still copy twice. Also
  // read by regenerate, retry and edit, which rewrite rows the copy may not have reached yet.
  const isForkingRef = useRef<boolean>(false);
  // The chat this screen still shows, null once it unmounts: a fork that lands after the user moved on must not yank them.
  const activeChatIdRef = useRef<ChatId | null>(chatId);
  useEffect(() => {
    activeChatIdRef.current = chatId;
    return () => {
      activeChatIdRef.current = null;
    };
  }, [chatId]);
  // A ref, not isStreaming: that turns true only after several awaits, so a double-fired Continue would start two
  // streams. Regenerate and retry read it too, since they rewrite the very row a starting continuation is resuming.
  const isContinuingRef = useRef<boolean>(false);
  const handleRetry = useCallback(
    (assistantMessageId: MessageId, options?: RewriteOptions): void => {
      if (isForkingRef.current) return;
      if (isStreaming || isContinuingRef.current) return;
      void retry(assistantMessageId, options).catch((err: unknown) => {
        console.error("ChatHome: retry failed", err);
        toast({
          title: "Couldn't retry this reply.",
          description: "Check your connection, then try again.",
          tone: "error",
          action: { label: "Try Again", onPress: (): void => void retry(assistantMessageId, options).catch(warnRetry) },
        });
      });
    },
    [isStreaming, retry, toast],
  );
  const { mutateAsync: createFork } = useCreateFork();
  const setBranchResume = useBranchResumeStore((st) => st.set);
  // Refused like regenerate, so a branch never starts from a reply that is still being written beside it.
  // `resumeContent` is what the new chat sends on arrival ("Retry in a Branch", "Send in a Branch").
  // Try Again re-runs the same branch; set once the callback exists.
  const handleBranchRef = useRef<(id: MessageId, resume: string | null) => void>(() => undefined);
  const handleBranch = useCallback(
    (upToMessageId: MessageId, resumeContent: string | null = null): void => {
      if (isForkingRef.current) return;
      if (isStreaming) return;
      isForkingRef.current = true;
      createFork({ sourceId: chatId, upToMessageId })
        .then((branch) => {
          if (activeChatIdRef.current === chatId) {
            if (resumeContent !== null) {
              setBranchResume({ chatId: branch.id, content: resumeContent });
            }
            // design: 20-conversation.html#Conversation · branch
            router.replace(`/c/${branch.id}`);
            toast({
              title: "Branch ready",
              description: branch.title,
              tone: "success",
              action: {
                label: "Open Original",
                onPress: (): void => router.replace(`/c/${chatId}`),
              },
            });
          } else {
            toast({
              title: "Branch ready",
              description: "It's at the top of your chats.",
              action: { label: "Open", onPress: (): void => router.replace(`/c/${branch.id}`) },
            });
          }
        })
        .catch((err: unknown) => {
          console.warn("ChatHome: branch failed", err);
          toast({
            title: "Couldn't create the branch.",
            description: "This iPhone may be low on storage.",
            tone: "error",
            action: {
              label: "Try Again",
              onPress: (): void => handleBranchRef.current(upToMessageId, resumeContent),
            },
          });
        })
        .finally(() => {
          isForkingRef.current = false;
        });
    },
    [chatId, createFork, isStreaming, router, setBranchResume, toast],
  );
  handleBranchRef.current = handleBranch;
  const handleFork = useCallback(
    (assistantMessageId: MessageId): void => {
      handleBranch(assistantMessageId);
    },
    [handleBranch],
  );
  const handleContinue = useCallback(
    (assistantMessageId: MessageId): void => {
      if (isContinuingRef.current) return;
      if (isForkingRef.current) return;
      if (isStreaming || isContinuingRef.current) return;
      isContinuingRef.current = true;
      continueTurn(assistantMessageId)
        .catch((err: unknown) => {
          console.warn("ChatHome: continue failed", err);
          toast({
            title: "Couldn't continue this reply.",
            description: "Check your connection, then try again.",
            tone: "error",
            action: { label: "Try Again", onPress: (): void => void continueTurn(assistantMessageId).catch(warnRetry) },
          });
        })
        .finally(() => {
          isContinuingRef.current = false;
        });
    },
    [continueTurn, isStreaming, toast],
  );
  const handleEdit = useCallback(
    (userMessageId: MessageId, newContent: string): void => {
      if (isForkingRef.current) return;
      // A starting Continue is not abortable yet (no stream registered), and the edit would delete the row it resumes.
      if (isContinuingRef.current) return;
      // The edit leaves the composer only now: an older turn asked first, and a refused send keeps it in the field.
      stopEdit();
      // Editing mid-stream means "abandon this answer and re-ask": abort the in-flight stream, then resend. The
      // pipeline's teardown is ownership-gated, so the aborted stream can't tear down the fresh one that replaces it.
      if (isStreaming) {
        abort();
      }
      void editAndResend(userMessageId, newContent).catch((err: unknown) => {
        console.warn("ChatHome: editAndResend failed", err);
        toast({
          title: "Couldn't send your edit.",
          description: "Check your connection. Your edit is back in the composer.",
          tone: "error",
          action: { label: "Try Again", onPress: (): void => void editAndResend(userMessageId, newContent).catch(warnRetry) },
        });
      });
    },
    [abort, editAndResend, isStreaming, stopEdit, toast],
  );
  // Both actions resolve the same way, and an unresolvable key means the renderer and the cache disagree — worth a log,
  // not just a toast, since the key was emitted from this very array a frame earlier.
  const resolveOrToast = useCallback(
    (unitKey: string): string | null => {
      const excerpt = resolveExcerpt(data?.messages ?? [], unitKey);
      if (excerpt.length > 0) return excerpt;
      console.warn("ChatHome: no excerpt text for", unitKey);
      return null;
    },
    [data?.messages],
  );
  // Both entry points end here: the old unit menu resolves a key to text first, the native edit menu hands text over.
  const deepDiveText = useCallback(
    (excerpt: string): void => {
      // Sending mid-stream would overwrite the chat's single AbortController and orphan the running stream, the
      // same guard regenerate and retry use. The native menu cannot dim its items, so the tap is dropped here.
      if (isStreaming || isContinuingRef.current) return;
      closeExcerptMenu();
      void send({
        text: excerptPrompt(
          deepDiveInstruction ?? DEFAULT_DEEP_DIVE_INSTRUCTION,
          excerpt,
        ),
        // `send` grants tools off this flag only, so omitting it made deep dive the one path that ignored the globe.
        webSearch: webSearchEnabled,
      }).catch((err: unknown) => {
        console.warn("ChatHome: deep dive failed", err);
        toast({ title: "Couldn't send.", description: "Check your connection.", tone: "error" });
      });
    },
    [closeExcerptMenu, deepDiveInstruction, isStreaming, send, toast, webSearchEnabled],
  );
  const webSearchText = useCallback(
    (excerpt: string): void => {
      if (isStreaming || isContinuingRef.current) return;
      closeExcerptMenu();
      void send({
        text: excerptPrompt(
          webSearchInstruction ?? DEFAULT_WEB_SEARCH_INSTRUCTION,
          excerpt,
        ),
        webSearch: true,
      }).catch((err: unknown) => {
        console.warn("ChatHome: web search failed", err);
        toast({ title: "Couldn't send.", description: "Check your connection.", tone: "error" });
      });
    },
    [closeExcerptMenu, isStreaming, send, toast, webSearchInstruction],
  );
  const handleDeepDive = useCallback(
    (unitKey: string): void => {
      const excerpt = resolveOrToast(unitKey);
      if (excerpt !== null) deepDiveText(excerpt);
    },
    [deepDiveText, resolveOrToast],
  );
  const handleWebSearch = useCallback(
    (unitKey: string): void => {
      const excerpt = resolveOrToast(unitKey);
      if (excerpt !== null) webSearchText(excerpt);
    },
    [resolveOrToast, webSearchText],
  );
  // The native edit menu on a selected passage.
  const selectionActions = useMemo<SelectionActions>(
    () => ({
      canWebSearch,
      isDisabled: isStreaming,
      onDeepDive: deepDiveText,
      onWebSearch: webSearchText,
    }),
    [canWebSearch, deepDiveText, isStreaming, webSearchText],
  );
  const messages = data?.messages ?? [];
  const rewrite = useRewriteChoice({
    messages,
    runRetry: handleRetry,
    runEdit: handleEdit,
    runBranch: handleBranch,
  });
  // Sending an edit in a branch hands it to the new chat (a failed branch's Try Again still carries it), so it leaves here.
  const { kind: rewriteKind, confirmBranch } = rewrite;
  const handleConfirmBranch = useCallback((): void => {
    if (rewriteKind === "edit") stopEdit();
    confirmBranch();
  }, [confirmBranch, rewriteKind, stopEdit]);
  const selectVersion = useSelectVersion(chatId);
  const branchParent = useBranchParent(chatId, data?.chat.parentChatId ?? null);
  const handleOpenParent = useCallback(
    (parentId: ChatId): void => {
      router.replace(`/c/${parentId}`);
    },
    [router],
  );
  // A branch made by "Retry/Send in a Branch" arrives holding the prompt to send; do it once the turns are loaded.
  const takeBranchResume = useBranchResumeStore((st) => st.take);
  const lastMessage = messages.at(-1);
  useEffect(() => {
    if (lastMessage === undefined || lastMessage.role !== "user") return;
    const resume = takeBranchResume(chatId);
    if (resume === null) return;
    handleEdit(lastMessage.id, resume.content);
  }, [chatId, handleEdit, lastMessage, takeBranchResume]);
  // Resolve the select-text body from the loaded chat cache — never mirror server data into the UI store.
  const selectTextContent =
    messages.find((m) => m.id === selectTextMessageId)?.content ?? "";
  // A failed load that ISN'T a deletion (corrupt row, DB error) reads as an error, not a blank "new chat".
  const showError = isError && !chatGone && messages.length === 0;
  const showUnavailable = isUnavailable && messages.length === 0;
  // Hold the spinner while redirecting away from a deleted chat so the error/empty states never flash.
  const showLoading = (isLoading || (chatGone && !isUnavailable)) && messages.length === 0;
  const showEmpty = !showLoading && !showError && !showUnavailable && messages.length === 0;
  // On Home the hero centres between the header and the composer stack; it shrinks with the keyboard or the attach panel up.
  const heroRoom = homeHeroRoom({
    top: insets.top + componentLayout.floatingHeader.orbHeight,
    composerHeight,
    fieldGrowth,
    keyboardHeight: isKeyboardVisible ? keyboardHeight : 0,
    safeBottom: insets.bottom,
    isCrowded: isAttachOpen && attachments.length > 0,
  });
  return (
    <SelectionActionsProvider value={selectionActions}>
    <View ref={rootRef} className="flex-1 bg-background">
      {/* Body fills the screen edge-to-edge; the FloatingHeader orbs float on top, and the list's top inset pushes the first message clear of them so content scrolls under the orbs (Apple HIG topmost-layer pattern). */}
      <View className="flex-1 bg-background">
        {showLoading ? (
          <ChatLoading />
        ) : showUnavailable ? (
          <ChatNotice
            icon={MessageSquareOff}
            title="This chat isn’t available"
            message="It may have been deleted, or the link is incomplete."
            primary={{ label: "New Chat", onPress: (): void => router.replace("/c") }}
            testID="chat-unavailable"
          />
        ) : showError ? (
          <ChatNotice
            icon={MessageSquareWarning}
            title="Couldn’t load this chat"
            message="Something went wrong reading it from this iPhone."
            primary={{ label: "Try Again", onPress: (): void => void chatQuery.refetch() }}
            secondary={{ label: "New Chat", onPress: (): void => router.replace("/c") }}
            bottomInset={componentLayout.chatNotice.composerRoom}
            testID="chat-failed"
          />
        ) : showEmpty ? (
          // The empty canvas scrolls only to hand the keyboard back: a drag down takes it away with the finger, as iOS
          // does, and a tap outside the field puts it away too.
          <ScrollView
            className="flex-1"
            contentContainerClassName="flex-grow"
            keyboardDismissMode="interactive"
            contentInsetAdjustmentBehavior="never"
            alwaysBounceVertical
            showsVerticalScrollIndicator={false}
            testID="home-canvas"
          >
            {/* design: 10-home.html#Home · keyboard */}
            <EmptyState isCompact={isKeyboardVisible || isAttachOpen} room={heroRoom} />
          </ScrollView>
        ) : (
          <MessageList
            ref={messageListRef}
            anchorSpace={rootRef}
            messages={messages}
            isStreaming={isStreaming}
            topInset={threadTopInset}
            bottomInset={listBottomInset}
            onScrolledUpChange={setIsScrolledUp}
            onRegenerate={rewrite.requestRetry}
            onRetry={rewrite.requestRetry}
            onSelectVersion={selectVersion}
            header={
              branchParent === null ? undefined : (
                <BranchBanner
                  parentId={branchParent.id}
                  parentTitle={branchParent.title}
                  onOpenParent={handleOpenParent}
                />
              )
            }
            onFork={handleFork}
            onContinue={handleContinue}
            onEdit={rewrite.requestEdit}
            attachmentsByMessage={data?.attachmentsByMessage}
            extrasByMessage={extrasByMessage}
            onNewChat={handleNewChat}
            shouldOpenAtStart={shouldOpenAtStart}
            {...(highlight !== undefined ? { highlight } : {})}
          />
        )}
      </View>
      {/* A chat that failed to load keeps its composer in place but dimmed and inert, so nothing is sent into it; one
          that is not there at all has nothing to write into, so the notice stands alone. */}
      <View
        className="absolute inset-0"
        pointerEvents={showError ? "none" : "box-none"}
        style={showError ? { opacity: opacity.pressDisabled } : showUnavailable ? { display: "none" } : undefined}
      >
      <Composer
        chatId={chatId}
        attachments={attachments}
        onAttach={handleAttachResult}
        onEditSend={rewrite.requestEdit}
        shouldShowDisclaimer={showEmpty}
        onRemoveAttachment={handleRemoveAttachment}
        onClearAttachments={handleClearAttachments}
        onHeightChange={setComposerHeight}
        onFieldGrowthChange={setFieldGrowth}
        isJumpToLatestVisible={isScrolledUp}
        onJumpToLatest={() => messageListRef.current?.scrollToLatest()}
        {...(initialText !== undefined ? { initialText } : {})}
      />
      </View>
      {/* Sheets render unconditionally so their mount cost is paid once at
          screen-mount rather than on first open. */}
      <SelectTextSheet
        visible={selectTextOpen}
        content={selectTextContent}
        onClose={closeSelectText}
      />
      {/* design: 20-conversation.html#Conversation · send edit of older message */}
      <LaterTurnsSheet
        visible={rewrite.kind !== null}
        copy={laterTurnsCopy(rewrite.kind ?? "retry")}
        onDeleteLater={rewrite.confirmDeleteLater}
        onBranch={handleConfirmBranch}
        onCancel={rewrite.cancel}
      />
      <PhotoViewer
        visible={viewedPhoto !== null}
        uri={shownPhoto?.uri ?? ""}
        filename={shownPhoto?.filename ?? ""}
        stamp={shownPhoto === null ? "" : photoStamp(shownPhoto.sentAt, new Date())}
        onClose={closePhoto}
      />
      <ExcerptMenu
        canWebSearch={canWebSearch}
        topInset={listTopInset}
        bottomInset={listBottomInset}
        onDeepDive={handleDeepDive}
        onWebSearch={handleWebSearch}
      />
    </View>
    </SelectionActionsProvider>
  );
}
