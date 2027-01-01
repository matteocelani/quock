import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { openTestDb } from "@/lib/db/testSqlite";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { disk, phone } from "@/modules/chat/lib/testFileSystem";

jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
let mockDb: { chats: ChatRepository; messages: MessageRepository; attachments: AttachmentRepository; memory: object };
jest.mock("@/lib/contexts/ApiContext", () => ({ useApi: (): object => ({ client: {} }) }));
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): (() => void) => () => undefined }));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({
  useChatComposerModes: (): object => ({ thinkEnabled: false, webSearchEnabled: false }),
}));
jest.mock("@/modules/chat/hooks/useUpdateReplyUnread", () => ({ useUpdateReplyUnread: (): (() => void) => () => undefined }));
jest.mock("@/modules/chat/hooks/useUpdateChatAutoTitle", () => ({ useUpdateChatAutoTitle: (): object => ({ generate: jest.fn() }) }));
jest.mock("@/modules/chat/lib/streamPipeline", () => ({ runStream: (): Promise<void> => Promise.resolve() }));
jest.mock("@/modules/chat/hooks/useSendBlock", () => ({ useCanSearchWeb: (): boolean => false }));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({
  useHasConfirmedToolsCapability: (): boolean => false,
  useHasThinkingCapability: (): boolean => false,
  useHasVisionCapability: (): boolean => false,
}));
jest.mock("@/modules/models/hooks/useChatModel", () => ({
  useChatModel: (): object => ({ model: { name: "glm-5.2" }, sendModel: { name: "glm-5.2" } }),
}));

const BYTES = new Uint8Array([1]);
const uriOf = (name: string): string => `file:///APP/Library/Caches/ImageManipulator/${name}.jpg`;

describe("the files of turns an edit or a retry deletes", () => {
  let chatId: ChatId;
  let ids: MessageId[];

  beforeEach(async () => {
    disk.clear();
    phone.container = "file:///APP";
    const db = await openTestDb();
    mockDb = {
      chats: new ChatRepository(db, () => ""),
      messages: new MessageRepository(db),
      attachments: new AttachmentRepository(db),
      memory: { list: (): Promise<[]> => Promise.resolve([]) },
    };
    chatId = (await mockDb.chats.create("Kyoto")).id;
    ids = [];
    for (const [role, name] of [["user", "first"], ["assistant", null], ["user", "later"], ["assistant", null]] as const) {
      const { id } = await mockDb.messages.append({
        chatId, role, content: "Hi", thinking: null, model: null, thinkingTimeStart: null, thinkingTimeEnd: null, status: "complete",
      });
      ids.push(id);
      if (name === null) continue;
      disk.set(uriOf(name), BYTES);
      await mockDb.attachments.add({ messageId: id, filename: name, mimeType: "image/jpeg", uri: uriOf(name), data: BYTES });
    }
  });

  it.each([
    ["edit", 0],
    ["retry", 1],
  ] as const)("go with them on %s, and the turn that stays keeps its own", async (action, index) => {
    const id = ids[index];
    if (id === undefined) throw new Error("no turn");
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const wrapper = ({ children }: React.PropsWithChildren): React.ReactElement => React.createElement(QueryClientProvider, { client }, children);
    const { result } = renderHook(() => useSendMessage(chatId), { wrapper });
    await act(() => (action === "edit" ? result.current.editAndResend(id, "Again") : result.current.retry(id, { shouldDeleteLater: true })));
    expect([...disk.keys()]).toEqual([uriOf("first")]);
  });
});
