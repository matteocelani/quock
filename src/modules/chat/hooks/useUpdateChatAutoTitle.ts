// Replaces a new chat's placeholder title (its first line) with a short generated one once the first reply has landed.

import { useQueryClient } from "@tanstack/react-query";
import React from "react";
import type { ApiClient } from "@/lib/api/client";
import { useApi } from "@/lib/contexts/ApiContext";
import { useDb } from "@/lib/contexts/DbContext";
import type { ChatSummary } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { isMac } from "@/lib/device/idiom";
import type { ChatId } from "@/lib/types/ids";
import { requestChatTitle } from "@/modules/chat/api/chatTitle";
import type { OllamaModelDetails } from "@/modules/models/api/ollamaModels";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import {
  buildTitleRequest,
  placeholderChatTitle,
  sanitizeChatTitle,
} from "@/modules/chat/lib/chatTitle";

const FIRST_TURN_ROWS = 2;
// Chats whose title a reply or leaving the app stopped before it was written: the next reply to land there asks for it again.
const untitled = new Set<ChatId>();

export interface AutoTitleChat {
  // Titles an untitled chat with its first line at send time, so the drawer never shows a blank row.
  writePlaceholder: (chatId: ChatId, firstMessage: string) => Promise<void>;
  // Swaps that placeholder for a generated title after the first reply, or after a later one when a reply stopped the
  // title before it was written; a chat the user renamed is left alone. `via` is the client the reply went through.
  generate: (chatId: ChatId, model: string, via?: ApiClient) => Promise<void>;
}

// Both are best-effort and silent: the title is cosmetic, so a failure never fails the send.
export function useUpdateChatAutoTitle(): AutoTitleChat {
  const { client } = useApi();
  const { chats, messages } = useDb();
  const queryClient = useQueryClient();
  const writePlaceholder = React.useCallback(
    async (chatId: ChatId, firstMessage: string): Promise<void> => {
      try {
        const current = await chats.get(chatId);
        const placeholder = placeholderChatTitle(firstMessage);
        if (
          current &&
          current.title.trim().length === 0 &&
          placeholder.length > 0
        ) {
          await chats.rename(chatId, placeholder);
        }
      } catch (err) {
        console.warn("useUpdateChatAutoTitle: placeholder title failed", err);
      }
    },
    [chats],
  );
  const generate = React.useCallback(
    async (chatId: ChatId, model: string, via: ApiClient = client): Promise<void> => {
      try {
        const rows = await messages.listByChat(chatId);
        const isAskedAgain = untitled.delete(chatId);
        if (rows.length !== FIRST_TURN_ROWS && !isAskedAgain) return;
        const [user, reply] = rows;
        if (user.role !== "user" || reply.role !== "assistant") return;
        if (reply.status !== "complete" || reply.content.trim().length === 0)
          return;
        const placeholder = placeholderChatTitle(user.content);
        const before = await chats.get(chatId);
        if (before === null || before.title !== placeholder) return;
        const raw = await requestChatTitle(
          via,
          model,
          buildTitleRequest(user.content, reply.content),
          queryClient.getQueryData<OllamaModelDetails>(queryKeys.ollamaDetails(model))?.thinking.includes(false),
        );
        if (raw === null) {
          untitled.add(chatId);
          return;
        }
        const title = sanitizeChatTitle(raw, isMac());
        if (title === null) return;
        // Read again at write time: a rename made while the title was being generated wins.
        const current = await chats.get(chatId);
        if (current === null || current.title !== placeholder) return;
        await chats.rename(chatId, title);
        queryClient.setQueryData<UseChatData>(queryKeys.chat(chatId), (prev) =>
          prev === undefined
            ? prev
            : { ...prev, chat: { ...prev.chat, title } },
        );
        queryClient.setQueryData<ChatSummary[]>(queryKeys.chats(), (prev) =>
          prev?.map((c) => (c.id === chatId ? { ...c, title } : c)),
        );
        await queryClient.invalidateQueries({ queryKey: queryKeys.chats() });
      } catch (err) {
        console.warn("useUpdateChatAutoTitle: title generation failed", err);
      }
    },
    [chats, client, messages, queryClient],
  );
  return React.useMemo(
    () => ({ writePlaceholder, generate }),
    [writePlaceholder, generate],
  );
}
