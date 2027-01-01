import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { openTestDb } from "@/lib/db/testSqlite";
import { queryKeys } from "@/lib/hooks/queryKeys";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { disk, phone } from "@/modules/chat/lib/testFileSystem";
import type { UiAttachment } from "@/modules/chat/types";

jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
const mockRunStream = jest.fn((..._args: unknown[]): Promise<void> => Promise.resolve());
let mockDb: { chats: ChatRepository; messages: MessageRepository; attachments: AttachmentRepository; memory: object };
jest.mock("@/lib/contexts/ApiContext", () => ({ useApi: (): object => ({ client: {} }) }));
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): (() => void) => () => undefined }));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({
  useChatComposerModes: (): object => ({ thinkEnabled: false, webSearchEnabled: false }),
}));
jest.mock("@/modules/chat/hooks/useUpdateReplyUnread", () => ({ useUpdateReplyUnread: (): (() => void) => () => undefined }));
jest.mock("@/modules/chat/hooks/useUpdateChatAutoTitle", () => ({ useUpdateChatAutoTitle: (): object => ({ generate: jest.fn() }) }));
jest.mock("@/modules/chat/lib/streamPipeline", () => ({ runStream: (...args: unknown[]): Promise<void> => mockRunStream(...args) }));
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

  it("gives a file added in an edit to the message, beside the one it had, and once however often it is sent again", async () => {
    const id = ids[0];
    if (id === undefined) throw new Error("no turn");
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const wrapper = ({ children }: React.PropsWithChildren): React.ReactElement => React.createElement(QueryClientProvider, { client }, children);
    const { result } = renderHook(() => useSendMessage(chatId), { wrapper });
    const notes: UiAttachment = {
      id: "att-1", filename: "notes.txt", uri: uriOf("notes"), mimeType: "text/plain", sizeBytes: 5, status: "ready", data: new TextEncoder().encode("maple"),
    };
    const namesOf = async (): Promise<string[]> => (await mockDb.attachments.listByMessage(id)).map(({ filename }) => filename);
    let storedWith: Promise<string[]> | null = null;
    await act(() => result.current.editAndResend(id, "Again", { attachments: [notes], onStored: () => (storedWith = namesOf()) }));
    expect(await storedWith).toEqual(["first", "notes.txt"]);
    const cached = client.getQueryData<UseChatData>(queryKeys.chat(chatId));
    expect(cached?.attachmentsByMessage.get(id)?.map(({ filename }) => filename)).toEqual(["first", "notes.txt"]);
    expect(JSON.stringify(mockRunStream.mock.calls.at(-1))).toContain("maple");
    const reply = (await mockDb.messages.listByChat(chatId)).at(-1);
    if (reply === undefined) throw new Error("no reply");
    await act(() => result.current.retry(reply.id));
    expect(JSON.stringify(mockRunStream.mock.calls.at(-1))).toContain("maple");
    await act(() => result.current.editAndResend(id, "Once more"));
    expect(await namesOf()).toEqual(["first", "notes.txt"]);
  });
});
