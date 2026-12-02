// Send / regenerate / retry pipeline as a hook. State setup + DB writes for the user turn + cache patching live here; the streaming wire/buffer/flush logic is delegated to `@/modules/chat/lib/streamPipeline.ts` so it can be tested without React.

import { useQueryClient } from "@tanstack/react-query";
import React from "react";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import type { UiAttachment } from "@/modules/chat/types";
import { useApi } from "@/lib/contexts/ApiContext";
import { useDb } from "@/lib/contexts/DbContext";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import type { DbAttachment, DbMemoryFact, DbMessage } from "@/lib/db/types";
import type { AttachmentId, ChatId, MessageId } from "@/lib/types/ids";
import {
  useHasConfirmedToolsCapability,
  useHasThinkingCapability,
  useHasToolsCapability,
  useHasVisionCapability,
} from "@/modules/models/hooks/useModelCapabilities";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useToast } from "@/lib/hooks/useToast";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { runStream, type StreamSeed } from "@/modules/chat/lib/streamPipeline";
import {
  bumpSidebar,
  describePageCuts,
  describePickFailures,
  gateVisionAttachments,
  locateAssistantTurn,
  patchChatCache,
  pruneAttachmentMap,
  toWireHistory,
  topNotice,
  withContinueInstruction,
  type PageCutCause,
  type PickFailure,
  type SendNotice,
} from "@/modules/chat/lib/sendHelpers";
import { hasUntrustedHistory } from "@/modules/chat/lib/memoryGate";
import { withMemoryMessage } from "@/modules/chat/lib/memoryPrompt";
import { chooseTools } from "@/modules/chat/lib/tools";
import {
  closePdfRender,
  extractPdfText,
  isPdf,
  mergeOcrPages,
  pageToAttachment,
  pagesToRender,
  renderPdfPages,
  type PdfTextResult,
} from "@/modules/chat/lib/pdfDocument";
import { serializePdfText } from "@/modules/chat/lib/attachmentText";
import { ocrPages } from "@/modules/chat/lib/pdfOcr";
import { materializeImageAttachment } from "@/modules/chat/lib/imageUpload";
import {
  ATTACHMENT_MAX_TOTAL_BYTES,
  CHAT_AUTO_TITLE_MAX_CHARS,
  PDF_OCR_MAX_PAGES,
} from "@/modules/chat/constants";

// Full UiAttachment in (carries `uri` for the DB write); API send narrows below.
export interface SendMessageInput {
  text: string;
  attachments?: UiAttachment[];
  // Whether web search is currently on (sticky, persisted per chat). Grants the web tools to the model when the active model supports tools. Thinking is NOT passed here — useSendMessage derives it from the chat's persisted preference and omits it when off so the model decides.
  webSearch?: boolean;
  // Fired once the user turn is persisted + in the cache, so the composer clears only after the draft is safe — a pre-persist throw (no model, DB error) keeps the text instead of losing it.
  onPersisted?: () => void;
}

export interface UseSendMessageResult {
  send: (input: SendMessageInput) => Promise<void>;
  regenerate: (assistantMessageId: MessageId) => Promise<void>;
  retry: (assistantMessageId: MessageId) => Promise<void>;
  // Resumes the last interrupted answer from its saved text instead of paying for it a second time.
  continueTurn: (assistantMessageId: MessageId) => Promise<void>;
  // Updates a user message's content, drops every message after it (the now-stale assistant replies), then re-runs the stream from the edited turn. Mirrors ChatGPT / Claude "edit message" semantics.
  editAndResend: (userMessageId: MessageId, newContent: string) => Promise<void>;
  abort: () => void;
  isStreaming: boolean;
}

export function useSendMessage(chatId: ChatId): UseSendMessageResult {
  const { client } = useApi();
  const { chats, messages, attachments, memory } = useDb();
  const { model } = useChatModel(chatId);
  const hasVision = useHasVisionCapability(model?.name);
  const hasTools = useHasToolsCapability(model?.name);
  const hasConfirmedTools = useHasConfirmedToolsCapability(model?.name);
  const isMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const hasThinking = useHasThinkingCapability(model?.name);
  // Sticky modes persisted per chat. Thinking is OPTIONAL: only an explicit on (and a thinking-capable model)
  // forces `think: true`; otherwise the flag is omitted so the model decides. Applied uniformly to every path.
  const { thinkEnabled, webSearchEnabled } = useChatComposerModes(chatId);
  const forceThink = thinkEnabled && hasThinking;
  // Action references from the store are stable across renders (created once by `create`), so we read them via selectors without churning effect deps.
  const startStream = useStreamingStore((s) => s.startStream);
  const endStream = useStreamingStore((s) => s.endStream);
  const updateProgress = useStreamingStore((s) => s.updateProgress);
  const setToolActivity = useStreamingStore((s) => s.setToolActivity);
  const setReasoning = useStreamingStore((s) => s.setReasoning);
  const ctxAbort = useStreamingStore((s) => s.abort);
  const isStreaming = useStreamingStore((s) =>
    s.streamingChatIds.has(chatId),
  );
  const queryClient = useQueryClient();
  const haptics = useHaptics();
  const toast = useToast();
  // Tracking the active controller keeps `abort` working even if the streaming map updates after capture.
  const controllerRef = React.useRef<AbortController | null>(null);
  // Auto-abort on unmount or chatId change so an in-flight stream cannot leak its reader. Reading `controllerRef.current` in the cleanup is intentional (we want the LATEST controller at unmount, not the one captured when the effect first mounted) — the linter cannot see the cross-file mutation in `runStream` now that the pipeline is a separate module.
  React.useEffect(() => {
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const ctrl = controllerRef.current;
      if (ctrl && !ctrl.signal.aborted) {
        ctrl.abort();
      }
    };
  }, []);
  const abort = React.useCallback((): void => {
    ctxAbort(chatId);
  }, [ctxAbort, chatId]);
  // Thin wrapper: adds the memory block and the tool set, builds the RunStreamContext once per call, delegates to the pipeline.
  const runStreamWithContext = React.useCallback(
    async (
      modelName: string,
      assistantId: MessageId,
      history: WireChatMessage[],
      think: boolean | undefined,
      isWebOn: boolean,
      hasUntrustedContext: boolean,
      seed?: StreamSeed,
    ): Promise<void> => {
      // Memory is best-effort: an unreadable store sends the turn exactly as memory-off would, never fails it.
      let facts: DbMemoryFact[] = [];
      let isMemoryOn = isMemoryEnabled;
      if (isMemoryOn) {
        try {
          facts = await memory.list();
        } catch (err) {
          console.warn("useSendMessage: memory read failed", err);
          isMemoryOn = false;
        }
      }
      // Memory tools ride every send, so only a server-confirmed capability may carry them, and never into a chat whose
      // replayed attachments or web-derived answers could be steering the model.
      const canEditMemory =
        isMemoryOn && hasConfirmedTools && !hasUntrustedContext;
      const wireMessages = isMemoryOn
        ? withMemoryMessage(history, facts, canEditMemory)
        : history;
      await runStream(
        {
          client,
          chatId,
          messages,
          queryClient,
          startStream,
          endStream,
          updateProgress,
          setToolActivity,
          setReasoning,
          haptics,
          controllerRef,
        },
        modelName,
        assistantId,
        wireMessages,
        think,
        chooseTools(isWebOn, canEditMemory),
        canEditMemory ? { store: memory, hasUntrustedContext } : undefined,
        seed,
      );
    },
    [
      chatId,
      client,
      endStream,
      haptics,
      hasConfirmedTools,
      memory,
      isMemoryEnabled,
      messages,
      queryClient,
      setReasoning,
      setToolActivity,
      startStream,
      updateProgress,
    ],
  );
  // A throw between the placeholder row and the stream leaves that row `pending` forever: the chat sits on the typing
  // dots with nothing to retry and no reason shown. Mark the turn failed instead, so the failure is visible and retryable.
  const failPending = React.useCallback(
    async (assistantId: MessageId, err: unknown): Promise<void> => {
      console.warn("useSendMessage: failed before the stream started:", err);
      try {
        await messages.update(assistantId, {
          status: "error",
          errorCode: "unknown",
        });
      } catch (writeErr) {
        console.warn("useSendMessage: could not mark the turn failed:", writeErr);
      }
      queryClient.setQueryData<UseChatData>(queryKeys.chat(chatId), (prev) =>
        prev === undefined
          ? prev
          : {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantId
                  ? { ...m, status: "error" as const, errorCode: "unknown" as const }
                  : m,
              ),
            },
      );
      toast({
        title: "Couldn't send.",
        description: "Check your connection. Your text is back in the composer.",
        tone: "error",
      });
    },
    [chatId, messages, queryClient, toast],
  );
  const send = React.useCallback(
    async (input: SendMessageInput): Promise<void> => {
      if (!model) {
        throw new Error("No model selected");
      }
      // Lock the chat to the model the conversation STARTS on. Until now an unpinned chat (chats.model NULL) tracks the live global default, so changing the default in Settings would retroactively switch this conversation's model. setModelIfUnset is a no-op once the chat already has a model (explicit pick or a prior send's lock); the cache patch makes useChatModel stop falling back to the live default within this session too.
      await chats.setModelIfUnset(chatId, model.name);
      queryClient.setQueryData<string | null>(
        queryKeys.chatModel(chatId),
        (prev) => prev ?? model.name,
      );

      const text = input.text;
      // Strip image attachments when the active model lacks vision so the wire payload (and the optimistic DB write below) never carries unsupported blobs.
      const inputAttachments = gateVisionAttachments(
        input.attachments ?? [],
        hasVision,
      );
      // Phase 1: optimistic persistence of the user message and any attachments.
      // Stamp the modes active for this send so the bubble can show small read-only indicators.
      const userMessage = await messages.append({
        chatId,
        role: "user",
        content: text,
        thinking: null,
        model: null,
        thinkingTimeStart: null,
        thinkingTimeEnd: null,
        sentWithThink: forceThink,
        sentWithWebSearch: input.webSearch === true,
      });
      const insertedAttachments: DbAttachment[] = [];
      // Kept for this turn only: the render decision and the password toast are send-time concerns, while the wire
      // content is rebuilt from the rows so a later turn needs no side channel.
      const pdfResults = new Map<AttachmentId, PdfTextResult>();
      // A failure is said the instant it happens — a locked document must not wait for another attachment's OCR — while
      // the quieter outcomes are collected and said once, since the store keeps only the last and must not bury it.
      let hasSaidFailure = false;
      const notices: SendNotice[] = [];
      const pickFailures: PickFailure[] = [];
      for (const att of inputAttachments) {
        try {
          // Optimistically-attached images carry no bytes yet (downscale + byte read were deferred off the attach
          // path). Materialize now — only for what's being sent — to produce the 2048px JPEG bytes + uri the gateway wants.
          const ready = await materializeImageAttachment(att);
          if (ready.data === undefined) {
            throw new Error("attachment has no data after materialize");
          }
          // Read BEFORE the insert so the row is written complete: that stored text is what every later turn replays.
          const pdfResult = isPdf(ready.mimeType, ready.filename)
            ? await extractPdfText(ready.uri)
            : null;
          const row = await attachments.add({
            messageId: userMessage.id,
            filename: ready.filename,
            mimeType: ready.mimeType ?? null,
            data: ready.data,
            uri: ready.uri,
            sizeBytes: ready.sizeBytes || ready.data.byteLength,
            textContent:
              pdfResult === null ? null : serializePdfText(pdfResult),
          });
          if (pdfResult !== null) {
            pdfResults.set(row.id, pdfResult);
            // A PDF that could not be read is empty at every layer, so say so: sending nothing in silence looks exactly
            // like a model that ignored the attachment, and only the prompt would carry the reason.
            if (pdfResult.failure !== undefined) {
              pickFailures.push({
                filename: ready.filename,
                reason: pdfResult.failure,
              });
            }
          }
          insertedAttachments.push(row);
        } catch (err) {
          // Best-effort so one bad blob cannot block the rest of the turn, but never silent: the file would otherwise
          // vanish from its own bubble, and the question would be asked about a document the model never got.
          console.warn("useSendMessage: attachment write failed:", err);
          pickFailures.push({ filename: att.filename, reason: "write" });
        }
      }
      // Said before the render phase, so a locked document is named the moment it is picked rather than after a scan's
      // OCR, and said once, because a toast per file would leave only the last one on screen.
      const pickNotice = describePickFailures(pickFailures);
      if (pickNotice !== null) {
        hasSaidFailure = true;
        toast(pickNotice);
      }

      const placeholderAssistant = await messages.append({
        chatId,
        role: "assistant",
        content: "",
        thinking: null,
        model: model.name,
        thinkingTimeStart: null,
        thinkingTimeEnd: null,
        status: "pending",
      });
      // Auto-title the chat from the first user message so the sidebar isn't a wall of blank rows. We only set it when title is still empty so future server-side titling can override without us clobbering it.
      try {
        const current = await chats.get(chatId);
        if (current && current.title.trim().length === 0) {
          const trimmed = text.trim().split("\n")[0]?.slice(0, CHAT_AUTO_TITLE_MAX_CHARS) ?? "";
          if (trimmed.length > 0) {
            await chats.rename(chatId, trimmed);
          }
        }
      } catch (err) {
        // Title is cosmetic; never fail the send because of it.
        console.warn("useSendMessage: auto-title failed", err);
      }
      // Float the chat to the top of the sidebar and refresh the list query.
      await bumpSidebar(chats, queryClient, chatId);
      // Phase 2: patch the in-memory cache so the UI sees the new turn before the stream lands.
      const existing = queryClient.getQueryData<UseChatData>(
        queryKeys.chat(chatId),
      );
      const existingMessages = existing?.messages ?? [];
      const updatedMessages: DbMessage[] = [
        ...existingMessages,
        userMessage,
        placeholderAssistant,
      ];
      const updatedAttachments = new Map<MessageId, DbAttachment[]>(
        existing?.attachmentsByMessage ?? new Map(),
      );
      if (insertedAttachments.length > 0) {
        updatedAttachments.set(userMessage.id, insertedAttachments);
      }
      // Patch the in-memory cache so the UI shows the new turn before the stream lands.
      await patchChatCache(
        queryClient,
        chats,
        chatId,
        existing,
        updatedMessages,
        updatedAttachments,
      );
      // The user message is persisted above, so clear the draft regardless of the cache-patch outcome — gating it
      // on a found chat row would strand an already-sent draft; useChat re-reads from SQLite anyway.
      input.onPersisted?.();
      // A document whose text layer already says everything skips all of this, which is the fast path. One whose pages
      // ARE pictures gets rendered even without vision, because the render is what OCR reads to recover the text.
      {
        // Only what actually rides the wire counts against the budget: a PDF's own blob is stored, never sent.
        const wireBytes = insertedAttachments
          .filter((a) => a.mimeType?.startsWith("image/") === true)
          .reduce((sum, a) => sum + a.sizeBytes, 0);
        let budget = Math.max(0, ATTACHMENT_MAX_TOTAL_BYTES - wireBytes);
        const pageRows: DbAttachment[] = [];
        const cutCauses = new Set<PageCutCause>();
        for (const row of insertedAttachments) {
          const result = pdfResults.get(row.id);
          if (result === undefined) continue;
          const scanned = pagesToRender(result);
          if (scanned.length === 0) continue;
          // A scan is bounded by pages, not by the image budget: that budget exists to cap what rides the wire, and
          // capping the READING with it left a text-only model told less than we had actually extracted.
          const toRead = scanned.slice(0, PDF_OCR_MAX_PAGES);
          const rendered = await renderPdfPages(row.uri ?? "", toRead);
          try {
            if (rendered.isCutShort) cutCauses.add("error");
            if (toRead.length < scanned.length) cutCauses.add("pages");
            // Read the pixels back as text: this is the whole reason a scan is rendered even for a model without
            // vision, and it turns "I cannot read images" into an answer.
            const recognised = await ocrPages(rendered.pages);
            if (recognised.length > 0) {
              try {
                await attachments.setTextContent(
                  row.id,
                  serializePdfText(mergeOcrPages(result, recognised)),
                );
              } catch (err) {
                // The wire is rebuilt from the row, so text that failed to store is text this turn does not carry
                // either — and for a vision model the pages hide it, so nothing else would report the loss.
                console.warn("useSendMessage: could not store the OCR text", err);
                notices.push({
                  title: `Couldn't keep the text read from ${row.filename}.`,
                  description: "Attach it again to read it once more.",
                  tone: "warning",
                });
              }
            }
            // The pixels are only worth keeping for a model that can see them; otherwise the render was just the means
            // to the text, and converting it to JPEG and back through JS would be work nobody reads.
            if (!hasVision) {
              // Pages rendered but nothing recognised in them, and no text layer either: the document reaches the model
              // empty. Only when pages DID render, because otherwise the reason is the render and the cut notice says it.
              if (
                rendered.pages.length > 0 &&
                recognised.length === 0 &&
                result.pages.length === 0
              ) {
                notices.push({
                  title: `Couldn't read any text in ${row.filename}.`,
                  description:
                    "Choose a model that sees images, then attach it again.",
                  tone: "warning",
                });
              }
              continue;
            }
            for (const page of rendered.pages) {
              const attachment = await pageToAttachment(page, row.filename);
              // A page that would not convert is a page the model never sees, which is exactly what the toast is for.
              if (attachment === null) {
                cutCauses.add("error");
                continue;
              }
              if (attachment.sizeBytes > budget) {
                cutCauses.add("bytes");
                break;
              }
              budget -= attachment.sizeBytes;
              try {
                pageRows.push(
                  await attachments.add({
                    messageId: userMessage.id,
                    filename: attachment.filename,
                    mimeType: attachment.mimeType,
                    data: attachment.data,
                    // Its JPEG is already deleted and a derived page is never shown, so there is no path worth storing.
                    uri: null,
                    sizeBytes: attachment.sizeBytes,
                    textContent: null,
                    // Marks it as ours, not something the user picked: the bubble hides it, the wire keeps it.
                    derivedFrom: row.id,
                  }),
                );
              } catch (err) {
                // Best-effort like the picks above: a failed page must not reject the send and strand the pending row.
                // It still counts as a page the model will not see, which is what the cut toast exists to say.
                console.warn("useSendMessage: page write failed:", err);
                cutCauses.add("error");
              }
            }
          } finally {
            // Deletes the rendered files too, which is why it can only happen once OCR and the conversion are done.
            await closePdfRender(row.uri ?? "");
          }
        }
        if (cutCauses.size > 0) {
          notices.push({
            title: "Some pages were left out",
            description: describePageCuts(cutCauses),
            tone: "warning",
          });
        }
        // Fresh array and Map: the first patch handed the previous ones to the cache, and mutating those in place
        // changes a cached snapshot behind React's back, so the memoised rows never notice the pages arriving.
        if (pageRows.length > 0) {
          const withPages = [...insertedAttachments, ...pageRows];
          const patched = new Map(updatedAttachments);
          patched.set(userMessage.id, withPages);
          try {
            await patchChatCache(
              queryClient,
              chats,
              chatId,
              queryClient.getQueryData<UseChatData>(queryKeys.chat(chatId)),
              [...updatedMessages],
              patched,
            );
          } catch (err) {
            // The rows are already written, so a failed patch costs a redraw, never the turn: rejecting here would
            // strand the pending assistant row on the typing dots with nothing to retry.
            console.warn("useSendMessage: could not show the pages", err);
          }
        }
      }
      // Replay the full history each send (`/api/chat` is stateless), read from SQLite because a cold cache (sending in a
      // just-opened chat) would replay EMPTY. Every user turn re-folds its own rows, so a PDF three questions back is there.
      let wireMessages: WireChatMessage[];
      let hasUntrustedContext = false;
      try {
        const dbForWire = await messages.listByChat(chatId);
        const attachmentRows = await attachments.listByChatForWire(
          chatId,
          hasVision,
        );
        const history = dbForWire.filter(
          (m) => m.id !== placeholderAssistant.id,
        );
        // Any replayed document, image or web-derived answer is text the user did not type, so memory stays read-only.
        hasUntrustedContext = hasUntrustedHistory(
          history,
          attachmentRows.length,
        );
        const wire = toWireHistory(history, attachmentRows, hasVision);
        wireMessages = wire.messages;
        if (wire.isTruncated) {
          notices.push({
            title: "Document trimmed",
            description:
              "Too much text to send in full; the newest parts were kept.",
            tone: "warning",
          });
        }
      } catch (err) {
        await failPending(placeholderAssistant.id, err);
        return;
      }
      // Nothing quiet may overwrite a failure the user has already been shown.
      const notice = hasSaidFailure ? null : topNotice(notices);
      if (notice !== null) toast(notice);
      await runStreamWithContext(
        model.name,
        placeholderAssistant.id,
        wireMessages,
        // Thinking is optional: force it on only when the chat's preference is on AND the model supports it; otherwise omit the flag so the model decides for itself.
        forceThink || undefined,
        input.webSearch === true && hasTools,
        hasUntrustedContext,
      );
    },
    [
      attachments,
      chatId,
      chats,
      failPending,
      forceThink,
      hasTools,
      hasVision,
      messages,
      model,
      queryClient,
      runStreamWithContext,
      toast,
    ],
  );
  const regenerate = React.useCallback(
    async (assistantMessageId: MessageId): Promise<void> => {
      if (!model) {
        throw new Error("No model selected");
      }
      // Source of truth for current order. The cache reflects optimistic state; SQLite would lag a streaming flush. We rebuild from SQLite to keep DB and cache consistent post-regenerate.
      const dbMessages = await messages.listByChat(chatId);
      const { assistantIndex, priorUser } = locateAssistantTurn(
        dbMessages,
        assistantMessageId,
        "Regenerate",
      );
      // Truncate the assistant turn AND every later turn: regenerate re-asks from the prior user turn, matching the
      // head-sliced cache below. Deleting only the target row left the tail on disk to resurface, re-homed, on refetch.
      await messages.deleteAfter(chatId, priorUser.id);
      // Reload the user message's attachments so the regenerated turn carries the same wire payload as the original send.
      const persistedAttachments = await attachments.listByMessage(
        priorUser.id,
      );
      const placeholderAssistant = await messages.append({
        chatId,
        role: "assistant",
        content: "",
        thinking: null,
        model: model.name,
        thinkingTimeStart: null,
        thinkingTimeEnd: null,
        status: "pending",
      });
      await bumpSidebar(chats, queryClient, chatId);
      // Patch the cache: keep messages up to and including the prior user message, then append the new placeholder so the streaming reducer can patch the same tail it expects.
      const headSlice = dbMessages.slice(0, assistantIndex);
      const updatedMessages: DbMessage[] = [...headSlice, placeholderAssistant];
      const existing = queryClient.getQueryData<UseChatData>(
        queryKeys.chat(chatId),
      );
      // Regenerate drops every message after the prior user turn; prune their orphaned attachment entries and
      // re-assert the prior user turn's attachments from the DB so its chips survive even on a cold cache.
      const preservedAttachments = pruneAttachmentMap(existing, updatedMessages, {
        messageId: priorUser.id,
        rows: persistedAttachments,
      });
      await patchChatCache(
        queryClient,
        chats,
        chatId,
        existing,
        updatedMessages,
        preservedAttachments,
      );

      // Wire history for regenerate: every turn UP TO AND INCLUDING the user message we're re-asking. `headSlice` already excludes the assistant turn being replaced.
      let wireMessages: WireChatMessage[];
      let hasUntrustedContext = false;
      try {
        const attachmentRows = await attachments.listByChatForWire(
          chatId,
          hasVision,
        );
        hasUntrustedContext = hasUntrustedHistory(
          headSlice,
          attachmentRows.length,
        );
        const wire = toWireHistory(headSlice, attachmentRows, hasVision);
        wireMessages = wire.messages;
        if (wire.isTruncated) {
          toast({
            title: "Document trimmed",
            description:
              "Too much text to send in full; the newest parts were kept.",
            tone: "warning",
          });
        }
      } catch (err) {
        await failPending(placeholderAssistant.id, err);
        return;
      }
      await runStreamWithContext(
        model.name,
        placeholderAssistant.id,
        wireMessages,
        // Thinking: force on only if the chat's preference is on and supported; otherwise omit so the model decides.
        forceThink || undefined,
        // Web search is sticky: regenerate with it when it's currently on (and supported), so retrying for a better answer keeps searching.
        webSearchEnabled && hasTools,
        hasUntrustedContext,
      );
    },
    [
      attachments,
      chatId,
      chats,
      failPending,
      forceThink,
      hasTools,
      hasVision,
      messages,
      model,
      queryClient,
      runStreamWithContext,
      toast,
      webSearchEnabled,
    ],
  );
  // Retry mutates the failed row in place so FlashList keys and FKs survive; the bubble animates from error chip back to dots.
  const retry = React.useCallback(
    async (assistantMessageId: MessageId): Promise<void> => {
      if (!model) {
        throw new Error("No model selected");
      }
      const dbMessages = await messages.listByChat(chatId);
      const { assistantIndex, priorUser } = locateAssistantTurn(
        dbMessages,
        assistantMessageId,
        "Retry",
      );
      // Reset to a fresh pending placeholder, keeping the row id stable.
      await messages.update(assistantMessageId, {
        content: "",
        thinking: null,
        status: "pending",
        errorCode: null,
        webSearchFailed: false,
      });
      const persistedAttachments = await attachments.listByMessage(
        priorUser.id,
      );
      await bumpSidebar(chats, queryClient, chatId);
      // Cache patch so the bubble shows pending while the stream warms up.
      const headSlice = dbMessages.slice(0, assistantIndex);
      const resetAssistant: DbMessage = {
        ...dbMessages[assistantIndex],
        content: "",
        thinking: null,
        status: "pending",
        errorCode: null,
        webSearchFailed: false,
        updatedAt: Date.now(),
      };
      const updatedMessages: DbMessage[] = [...headSlice, resetAssistant];
      const existing = queryClient.getQueryData<UseChatData>(
        queryKeys.chat(chatId),
      );
      // The cache keeps head + the reset row; prune orphaned attachment entries for any dropped tail and
      // re-assert the prior user turn's attachments from the DB so its chips survive even on a cold cache.
      const preservedAttachments = pruneAttachmentMap(existing, updatedMessages, {
        messageId: priorUser.id,
        rows: persistedAttachments,
      });
      await patchChatCache(
        queryClient,
        chats,
        chatId,
        existing,
        updatedMessages,
        preservedAttachments,
      );

      let wireMessages: WireChatMessage[];
      let hasUntrustedContext = false;
      try {
        const attachmentRows = await attachments.listByChatForWire(
          chatId,
          hasVision,
        );
        hasUntrustedContext = hasUntrustedHistory(
          headSlice,
          attachmentRows.length,
        );
        const wire = toWireHistory(headSlice, attachmentRows, hasVision);
        wireMessages = wire.messages;
        if (wire.isTruncated) {
          toast({
            title: "Document trimmed",
            description:
              "Too much text to send in full; the newest parts were kept.",
            tone: "warning",
          });
        }
      } catch (err) {
        await failPending(assistantMessageId, err);
        return;
      }
      await runStreamWithContext(
        model.name,
        assistantMessageId,
        wireMessages,
        // Thinking: force on only if the chat's preference is on and supported; otherwise omit so the model decides.
        forceThink || undefined,
        // Web search is sticky: retry with it when it's currently on (and supported).
        webSearchEnabled && hasTools,
        hasUntrustedContext,
      );
    },
    [
      attachments,
      chatId,
      chats,
      failPending,
      forceThink,
      hasTools,
      hasVision,
      messages,
      model,
      queryClient,
      runStreamWithContext,
      toast,
      webSearchEnabled,
    ],
  );
  // Retry's shape minus the wipe: the row keeps its id, text, reasoning and provenance, and only its status goes pending.
  const continueTurn = React.useCallback(
    async (assistantMessageId: MessageId): Promise<void> => {
      if (!model) {
        throw new Error("No model selected");
      }
      const dbMessages = await messages.listByChat(chatId);
      const { assistantIndex } = locateAssistantTurn(
        dbMessages,
        assistantMessageId,
        "Continue",
      );
      const partial = dbMessages[assistantIndex];
      // The UI offers it only here; refusing anything else keeps the button from ever quietly doing a Retry.
      if (
        assistantIndex !== dbMessages.length - 1 ||
        partial.status !== "interrupted" ||
        partial.content.length === 0
      ) {
        throw new Error("Continue: only the last interrupted answer with text");
      }
      const pendingRow: DbMessage = {
        ...partial,
        status: "pending",
        errorCode: null,
        updatedAt: Date.now(),
      };
      const existing = queryClient.getQueryData<UseChatData>(
        queryKeys.chat(chatId),
      );
      // Cache first: pending hides the Continue chip and Regenerate before any write gives a second tap a window.
      await patchChatCache(
        queryClient,
        chats,
        chatId,
        existing,
        [...dbMessages.slice(0, assistantIndex), pendingRow],
        new Map(existing?.attachmentsByMessage ?? []),
      );
      // Nothing was sent yet, so a failed start keeps the half answer continuable instead of handing it to error + Retry.
      const revertToInterrupted = async (err: unknown): Promise<never> => {
        await messages
          .update(assistantMessageId, { status: "interrupted" })
          .catch((revertErr: unknown) => {
            console.warn("useSendMessage: continue revert failed", revertErr);
          });
        queryClient.setQueryData(queryKeys.chat(chatId), existing);
        throw new Error("Continue: could not start", { cause: err });
      };
      try {
        await messages.update(assistantMessageId, {
          status: "pending",
          errorCode: null,
        });
        await bumpSidebar(chats, queryClient, chatId);
      } catch (err) {
        await revertToInterrupted(err);
      }
      // Unlike retry, the slice keeps the partial: the model must see its own half answer to resume it, not rewrite it.
      const headSlice = dbMessages.slice(0, assistantIndex + 1);
      let wireMessages: WireChatMessage[];
      let hasUntrustedContext = false;
      try {
        const attachmentRows = await attachments.listByChatForWire(
          chatId,
          hasVision,
        );
        hasUntrustedContext = hasUntrustedHistory(
          headSlice,
          attachmentRows.length,
        );
        const wire = toWireHistory(headSlice, attachmentRows, hasVision);
        wireMessages = withContinueInstruction(wire.messages);
        if (wire.isTruncated) {
          toast({
            title: "Document trimmed",
            description:
              "Too much text to send in full; the newest parts were kept.",
            tone: "warning",
          });
        }
      } catch (err) {
        return revertToInterrupted(err);
      }
      await runStreamWithContext(
        model.name,
        assistantMessageId,
        wireMessages,
        forceThink || undefined,
        webSearchEnabled && hasTools,
        hasUntrustedContext,
        {
          content: partial.content,
          thinking: partial.thinking,
          hasReadWeb: partial.hasReadWeb,
          hasWebSearchFailed: partial.webSearchFailed,
        },
      );
    },
    [
      attachments,
      chatId,
      chats,
      forceThink,
      hasTools,
      hasVision,
      messages,
      model,
      queryClient,
      runStreamWithContext,
      toast,
      webSearchEnabled,
    ],
  );
  // Edit a user turn in place, drop everything after it (now stale), then re-stream from the edited turn. Honors the chat's think preference like a fresh send.
  const editAndResend = React.useCallback(
    async (userMessageId: MessageId, newContent: string): Promise<void> => {
      if (!model) {
        throw new Error("No model selected");
      }
      const dbMessages = await messages.listByChat(chatId);
      const userIndex = dbMessages.findIndex(
        (m) => m.id === userMessageId && m.role === "user",
      );
      if (userIndex < 0) {
        throw new Error("Edit: user message not found");
      }
      const userMessage = dbMessages[userIndex];
      // Re-sending an edited prompt: refresh the mode indicators to the modes active now.
      const sentWithWebSearch = webSearchEnabled && hasTools;
      await messages.update(userMessageId, {
        content: newContent,
        sentWithThink: forceThink,
        sentWithWebSearch,
      });
      await messages.deleteAfter(chatId, userMessageId);
      // Attachments stay bound to the user message; vision-gating mirrors `send`.
      const persistedAttachments = await attachments.listByMessage(userMessageId);
      const placeholderAssistant = await messages.append({
        chatId,
        role: "assistant",
        content: "",
        thinking: null,
        model: model.name,
        thinkingTimeStart: null,
        thinkingTimeEnd: null,
        status: "pending",
      });
      await bumpSidebar(chats, queryClient, chatId);
      // Patch the cache: head (unchanged) + edited user + new placeholder. The streaming reducer expects a stable tail row.
      const headSlice = dbMessages.slice(0, userIndex);
      const editedUser: DbMessage = {
        ...userMessage,
        content: newContent,
        sentWithThink: forceThink,
        sentWithWebSearch,
        updatedAt: Date.now(),
      };
      const updatedMessages: DbMessage[] = [
        ...headSlice,
        editedUser,
        placeholderAssistant,
      ];
      const existing = queryClient.getQueryData<UseChatData>(
        queryKeys.chat(chatId),
      );
      // deleteAfter dropped every message past the edited turn; prune their now-orphaned attachment entries and
      // re-assert the edited turn's own attachments from the DB so they survive even on a cold cache.
      const preservedAttachments = pruneAttachmentMap(existing, updatedMessages, {
        messageId: userMessageId,
        rows: persistedAttachments,
      });
      await patchChatCache(
        queryClient,
        chats,
        chatId,
        existing,
        updatedMessages,
        preservedAttachments,
      );
      // The edited turn goes THROUGH the builder rather than being appended by hand: hand-building it left its own
      // documents and images out, so editing a prompt that carried a PDF re-asked the question without the PDF.
      let wireMessages: WireChatMessage[];
      let hasUntrustedContext = false;
      try {
        const attachmentRows = await attachments.listByChatForWire(
          chatId,
          hasVision,
        );
        hasUntrustedContext = hasUntrustedHistory(
          [...headSlice, editedUser],
          attachmentRows.length,
        );
        const editedWire = toWireHistory(
          [...headSlice, { ...userMessage, content: newContent }],
          attachmentRows,
          hasVision,
        );
        wireMessages = editedWire.messages;
        if (editedWire.isTruncated) {
          toast({
            title: "Document trimmed",
            description:
              "Too much text to send in full; the newest parts were kept.",
            tone: "warning",
          });
        }
      } catch (err) {
        await failPending(placeholderAssistant.id, err);
        return;
      }
      await runStreamWithContext(
        model.name,
        placeholderAssistant.id,
        wireMessages,
        // Edit re-runs honoring the chat's sticky modes (matches a fresh send): force think only if on+supported, web search when on+supported.
        forceThink || undefined,
        webSearchEnabled && hasTools,
        hasUntrustedContext,
      );
    },
    [
      attachments,
      chatId,
      chats,
      failPending,
      forceThink,
      hasTools,
      hasVision,
      messages,
      model,
      queryClient,
      runStreamWithContext,
      toast,
      webSearchEnabled,
    ],
  );
  return React.useMemo<UseSendMessageResult>(
    () => ({
      send,
      regenerate,
      retry,
      continueTurn,
      editAndResend,
      abort,
      isStreaming,
    }),
    [send, regenerate, retry, continueTurn, editAndResend, abort, isStreaming],
  );
}
