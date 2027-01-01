// What a conversation can do to its own turns: retry, edit, branch, continue and the excerpt sends, behind one "busy"
// rule so a double tap or an action racing a running reply never rewrites the rows twice.

import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import {
  DEFAULT_DEEP_DIVE_INSTRUCTION,
  DEFAULT_WEB_SEARCH_INSTRUCTION,
} from "@/lib/constants/excerptInstructions";
import { isSaidOnReply, onDeviceRefusal } from "@/lib/api/errors";
import type { DbMessage } from "@/lib/db/types";
import {
  branchFailedToast,
  branchReadyElsewhereToast,
  branchReadyToast,
  editFailedToast,
  excerptSendFailedToast,
  retryFailedToast,
} from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { useSettingsStore } from "@/lib/stores/settings.store";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useCreateFork } from "@/modules/chat/hooks/useCreateFork";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import { useResumePausedReply } from "@/modules/chat/hooks/useResumePausedReply";
import {
  useRewriteChoice,
  type UseRewriteChoiceResult,
} from "@/modules/chat/hooks/useRewriteChoice";
import {
  useSendMessage,
  type RewriteOptions,
} from "@/modules/chat/hooks/useSendMessage";
import { resolveExcerpt } from "@/modules/chat/lib/excerptSelection";
import { excerptPrompt } from "@/modules/chat/lib/selectionPrompts";
import { continueFailedToast } from "@/modules/chat/lib/sendNotices";
import { useBranchResumeStore } from "@/modules/chat/stores/branchResume.store";
import { hasPendingRewrite, useChatBusyStore } from "@/modules/chat/stores/chatBusy.store";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useHasToolsCapability } from "@/modules/models/hooks/useModelCapabilities";

// A Try Again that fails again has nothing new to say, so it only leaves a trace in the log.
function warnRetry(err: unknown): void {
  console.warn("useConversationActions: retry from a toast failed", err);
}

// What an action may run beside: an edit replaces a running reply. A branch waits for a starting Continue, whose
// row it would copy half-resumed.
interface BusyExceptions {
  isStreamAllowed?: boolean;
}

interface ExcerptAgain {
  deepDive: (excerpt: string) => void;
  webSearch: (excerpt: string) => void;
}

export interface UseConversationActionsArgs {
  chatId: ChatId;
  messages: readonly DbMessage[];
}

export interface ConversationActions {
  isStreaming: boolean;
  // A branch is being copied: the native edit menu's items draw dimmed meanwhile.
  isForking: boolean;
  canWebSearch: boolean;
  // Retry and edit ask first on an older turn; confirmBranch also ends an edit, which the new chat now carries.
  rewrite: UseRewriteChoiceResult;
  fork: (assistantMessageId: MessageId) => void;
  continueTurn: (assistantMessageId: MessageId) => void;
  // The excerpt sends return false when refused, so the caller keeps its menu up.
  deepDive: (excerpt: string) => boolean;
  webSearch: (excerpt: string) => boolean;
  deepDiveUnit: (unitKey: string) => boolean;
  webSearchUnit: (unitKey: string) => boolean;
}

export function useConversationActions({ chatId, messages }: UseConversationActionsArgs): ConversationActions {
  const router = useRouter();
  const toast = useToast();
  const isStreaming = useIsStreaming(chatId);
  const { retry, continueTurn, editAndResend, abort, send } = useSendMessage(chatId);
  const { model, sendModel, removedName } = useChatModel(chatId);
  const canWebSearch = useHasToolsCapability(model?.name);
  const { webSearchEnabled } = useChatComposerModes(chatId);
  // Null means the user never reworded it, so the shipped default applies.
  const deepDiveInstruction = useSettingsStore((s) => s.deepDiveInstruction);
  const webSearchInstruction = useSettingsStore((s) => s.webSearchInstruction);
  const stopEdit = useEditMessageStore((st) => st.stopEdit);
  const { mutateAsync: createFork } = useCreateFork();
  const setBranchResume = useBranchResumeStore((st) => st.set);
  const takeBranchResume = useBranchResumeStore((st) => st.take);
  // A fork copies rows a rewrite may not have reached; a starting Continue resumes the very row a rewrite would replace.
  // Both are read from the store when an action fires, so a double-fired tap sees the first one.
  const beginRewrite = useChatBusyStore((st) => st.begin);
  const endRewrite = useChatBusyStore((st) => st.end);
  const isForking = useChatBusyStore((st) => st.fork.has(chatId));
  // The chat this screen still shows, null once it unmounts: a fork that lands after the user moved on must not yank them.
  const activeChatIdRef = useRef<ChatId | null>(chatId);
  useEffect(() => {
    activeChatIdRef.current = chatId;
    return () => {
      activeChatIdRef.current = null;
    };
  }, [chatId]);
  // A Continue keeps its mark until its reply ends, but once that reply is being written it is a stream like any other.
  const isBusy = useCallback(
    ({ isStreamAllowed = false }: BusyExceptions = {}): boolean =>
      isStreaming && isStreamAllowed ? useChatBusyStore.getState().start.has(chatId) : isStreaming || hasPendingRewrite(chatId),
    [chatId, isStreaming],
  );
  const runRetry = useCallback(
    (assistantMessageId: MessageId, options?: RewriteOptions): void => {
      if (isBusy()) return;
      void retry(assistantMessageId, options).catch((err: unknown) => {
        console.warn("useConversationActions: retry failed", err);
        if (isSaidOnReply(err)) return;
        toast(retryFailedToast((): void => void retry(assistantMessageId, options).catch(warnRetry)));
      });
    },
    [isBusy, retry, toast],
  );
  // `resumeContent` is what the new chat sends on arrival ("Retry in a Branch", "Send in a Branch"). Try Again re-runs
  // the same branch; the ref is set once the callback exists. Returns whether the branch started.
  const runBranchRef = useRef<(id: MessageId, resume: string | null) => boolean>(() => false);
  const runBranch = useCallback(
    (upToMessageId: MessageId, resumeContent: string | null = null): boolean => {
      if (isBusy()) return false;
      beginRewrite("fork", chatId);
      createFork({ sourceId: chatId, upToMessageId })
        .then((branch) => {
          if (activeChatIdRef.current === chatId) {
            if (resumeContent !== null) {
              setBranchResume({ chatId: branch.id, content: resumeContent });
            }
            // design: 20-conversation.html#Conversation · branch
            router.replace(`/c/${branch.id}`);
            toast(branchReadyToast(branch.title, (): void => router.replace(`/c/${chatId}`)));
          } else {
            toast(branchReadyElsewhereToast((): void => router.replace(`/c/${branch.id}`)));
          }
        })
        .catch((err: unknown) => {
          console.warn("useConversationActions: branch failed", err);
          toast(branchFailedToast((): void => void runBranchRef.current(upToMessageId, resumeContent)));
        })
        .finally(() => {
          endRewrite("fork", chatId);
        });
      return true;
    },
    [beginRewrite, chatId, createFork, endRewrite, isBusy, router, setBranchResume, toast],
  );
  runBranchRef.current = runBranch;
  const fork = useCallback(
    (assistantMessageId: MessageId): void => {
      runBranch(assistantMessageId);
    },
    [runBranch],
  );
  const runContinue = useCallback(
    (assistantMessageId: MessageId): void => {
      if (isBusy()) return;
      beginRewrite("continue", chatId);
      continueTurn(assistantMessageId)
        .catch((err: unknown) => {
          console.warn("useConversationActions: continue failed", err);
          if (isSaidOnReply(err)) return;
          const tryAgain = (): void =>
            void continueTurn(assistantMessageId).catch(warnRetry);
          toast(continueFailedToast(tryAgain, onDeviceRefusal(err)));
        })
        .finally(() => {
          endRewrite("continue", chatId);
        });
    },
    [beginRewrite, chatId, continueTurn, endRewrite, isBusy, toast],
  );
  const isContinuing = useChatBusyStore((st) => st.continue.has(chatId));
  // On the device only: a cloud model picked in place of a removed local one was not asked to go on.
  const canResume = sendModel?.isOnDevice === true && !isStreaming && !isForking && !isContinuing;
  useResumePausedReply(chatId, messages.at(-1), canResume, ({ id, hasText }) =>
    hasText ? runContinue(id) : runRetry(id),
  );
  const startEdit = useEditMessageStore((st) => st.startEdit);
  const runEditRef = useRef<(id: MessageId, content: string) => void>(() => undefined);
  const runEdit = useCallback(
    (userMessageId: MessageId, newContent: string): void => {
      // A starting Continue is not abortable yet (no stream registered), and the edit would delete the row it resumes.
      if (isBusy({ isStreamAllowed: true })) return;
      // The edit leaves the composer only now: an older turn asked first, and a refused send keeps it in the field.
      stopEdit();
      // Editing mid-stream means "abandon this answer and re-ask". The pipeline's teardown is ownership-gated, so the
      // aborted stream can't tear down the fresh one that replaces it.
      if (isStreaming) abort();
      void editAndResend(userMessageId, newContent).catch((err: unknown) => {
        console.warn("useConversationActions: editAndResend failed", err);
        if (isSaidOnReply(err)) return;
        const isStillHere = activeChatIdRef.current === chatId;
        if (isStillHere) startEdit({ chatId, messageId: userMessageId, content: newContent });
        toast(editFailedToast((): void => runEditRef.current(userMessageId, newContent), isStillHere));
      });
    },
    [abort, chatId, editAndResend, isBusy, isStreaming, startEdit, stopEdit, toast],
  );
  runEditRef.current = runEdit;
  // Try Again on a failed excerpt turn sends the same one; set once the callbacks exist.
  const excerptAgainRef = useRef<ExcerptAgain>({
    deepDive: () => undefined,
    webSearch: () => undefined,
  });
  // Sending mid-stream would overwrite the chat's single AbortController and orphan the running stream.
  const deepDive = useCallback(
    (excerpt: string): boolean => {
      if (isBusy()) return false;
      void send({
        text: excerptPrompt(deepDiveInstruction ?? DEFAULT_DEEP_DIVE_INSTRUCTION, excerpt),
        // `send` grants tools off this flag only, so omitting it made deep dive the one path that ignored the globe.
        webSearch: webSearchEnabled,
      }).catch((err: unknown) => {
        console.warn("useConversationActions: deep dive failed", err);
        if (isSaidOnReply(err)) return;
        toast(excerptSendFailedToast((): void => excerptAgainRef.current.deepDive(excerpt)));
      });
      return true;
    },
    [deepDiveInstruction, isBusy, send, toast, webSearchEnabled],
  );
  const webSearch = useCallback(
    (excerpt: string): boolean => {
      if (isBusy()) return false;
      void send({
        text: excerptPrompt(webSearchInstruction ?? DEFAULT_WEB_SEARCH_INSTRUCTION, excerpt),
        webSearch: true,
      }).catch((err: unknown) => {
        console.warn("useConversationActions: web search failed", err);
        if (isSaidOnReply(err)) return;
        toast(excerptSendFailedToast((): void => excerptAgainRef.current.webSearch(excerpt)));
      });
      return true;
    },
    [isBusy, send, toast, webSearchInstruction],
  );
  excerptAgainRef.current = { deepDive, webSearch };
  // Read when the menu asks, so a reply being written does not change the menu's actions at every step.
  const messagesRef = useRef<readonly DbMessage[]>(messages);
  messagesRef.current = messages;
  // An unresolvable key means the renderer and the cache disagree, worth a log: it was emitted from this array a frame ago.
  const resolveUnit = useCallback((unitKey: string): string | null => {
    const excerpt = resolveExcerpt(messagesRef.current, unitKey);
    if (excerpt.length > 0) return excerpt;
    console.warn("useConversationActions: no excerpt text for", unitKey);
    return null;
  }, []);
  const deepDiveUnit = useCallback(
    (unitKey: string): boolean => {
      const excerpt = resolveUnit(unitKey);
      return excerpt !== null && deepDive(excerpt);
    },
    [deepDive, resolveUnit],
  );
  const webSearchUnit = useCallback(
    (unitKey: string): boolean => {
      const excerpt = resolveUnit(unitKey);
      return excerpt !== null && webSearch(excerpt);
    },
    [resolveUnit, webSearch],
  );
  const choice = useRewriteChoice({ messages, runRetry, runEdit, runBranch });
  const { kind: rewriteKind, confirmBranch: confirmChoiceBranch } = choice;
  // The edit leaves the composer only once its branch is under way: a refused one keeps the typed text.
  const confirmBranch = useCallback((): boolean => {
    const isStarted = confirmChoiceBranch();
    if (isStarted && rewriteKind === "edit") stopEdit();
    return isStarted;
  }, [confirmChoiceBranch, rewriteKind, stopEdit]);
  // A branch made by "Retry/Send in a Branch" arrives holding the prompt to send; do it once the turns and
  // the branch's own model are there. With none (it was removed, say) the prompt waits instead of being used up.
  const lastMessage = messages.at(-1);
  const lostLocalModelRef = useRef<ChatId | null>(null);
  useEffect(() => {
    if (removedName !== null) lostLocalModelRef.current = chatId;
    if (sendModel === null) return;
    if (lastMessage === undefined || lastMessage.role !== "user") return;
    const resume = takeBranchResume(chatId);
    if (resume === null) return;
    // A cloud model picked in place of the removed local one: picking it is not sending the chat to it.
    if (lostLocalModelRef.current === chatId && !sendModel.isOnDevice) return;
    runEdit(lastMessage.id, resume.content);
  }, [chatId, lastMessage, removedName, runEdit, sendModel, takeBranchResume]);
  return {
    isStreaming,
    isForking,
    canWebSearch,
    rewrite: { ...choice, confirmBranch },
    fork,
    continueTurn: runContinue,
    deepDive,
    webSearch,
    deepDiveUnit,
    webSearchUnit,
  };
}
