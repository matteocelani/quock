import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";
import React from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asChatId, asFactId, asMessageId } from "@/lib/types/ids";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { hasPendingRewrite } from "@/modules/chat/stores/chatBusy.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import type { UiAttachment } from "@/modules/chat/types";

const mockAppend = jest.fn();
const mockList = jest.fn();
const mockListForUi = jest.fn();
const mockSetModelIfUnset = jest.fn();
const mockRunStream = jest.fn();
const mockSendChat = jest.fn();
const mockUpdate = jest.fn();
const mockMarkUnread = jest.fn();
const mockDelete = jest.fn();
const mockPages = jest.fn();
let mockSendModel: { name: string } | null = null;
const mockDb = {
  chats: {
    setModelIfUnset: mockSetModelIfUnset,
    touchUpdated: jest.fn(),
    get: jest.fn(),
  },
  messages: {
    append: mockAppend,
    listByChat: mockList,
    update: mockUpdate,
    delete: mockDelete,
  },
  attachments: {
    listByChatForWire: (): Promise<[]> => Promise.resolve([]),
    listByChatForUi: mockListForUi,
    add: (row: object): Promise<object> => Promise.resolve({ ...row, id: 7 }),
  },
  memory: {
    list: (): Promise<object[]> =>
      Promise.resolve([
        { id: asFactId(1), content: "Lives in Rome", createdAt: 0 },
      ]),
  },
};

jest.mock("@/lib/contexts/ApiContext", () => ({
  useApi: (): object => ({ client: {} }),
}));
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));
jest.mock("@/lib/hooks/useToast", () => ({
  useToast: (): (() => void) => () => undefined,
}));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({
  useChatComposerModes: (): object => ({
    thinkEnabled: false,
    webSearchEnabled: false,
  }),
}));
jest.mock("@/modules/chat/hooks/useUpdateReplyUnread", () => ({
  useUpdateReplyUnread: (): jest.Mock => mockMarkUnread,
}));
jest.mock("@/modules/chat/hooks/useUpdateChatAutoTitle", () => ({
  useUpdateChatAutoTitle: (): object => ({
    writePlaceholder: jest.fn(),
    generate: jest.fn(),
  }),
}));
jest.mock("@/modules/chat/lib/imageUpload", () => ({
  materializeImageAttachment: (file: object): Promise<object> =>
    Promise.resolve({ ...file, data: new Uint8Array(1) }),
}));
// A scan of one page, whose reading the test holds.
jest.mock("@/modules/chat/lib/pdfDocument", () => ({
  ...jest.requireActual("@/modules/chat/lib/pdfDocument"),
  extractPdfText: (): Promise<object> =>
    Promise.resolve({ pages: [], pageCount: 1 }),
  renderPdfPages: (...args: unknown[]): unknown => mockPages(...args),
  closePdfRender: (): Promise<void> => Promise.resolve(),
}));
jest.mock("@/modules/chat/api/chat", () => ({
  sendChatMessage: (...args: unknown[]): unknown => mockSendChat(...args),
}));
jest.mock("@/modules/chat/lib/streamPipeline", () => ({
  runStream: (...args: unknown[]): unknown => mockRunStream(...args),
}));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({
  useHasConfirmedToolsCapability: (): boolean => false,
  useHasThinkingCapability: (): boolean => false,
  useHasToolsCapability: (): boolean => false,
  useHasVisionCapability: (): boolean => false,
}));
// What the hook answers before the chat's pin is read: the default, here a cloud model.
jest.mock("@/modules/models/hooks/useChatModel", () => ({
  useChatModel: (): object => ({
    model: { name: "glm-5.2" },
    sendModel: mockSendModel,
  }),
}));

// The default collection timer outlives the test and keeps Jest from exiting.
function newQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
}

function renderSender(
  client: QueryClient = newQueryClient(),
): { sender: ReturnType<typeof useSendMessage>; unmount: () => void } {
  const wrapper = ({
    children,
  }: {
    children: React.ReactNode;
  }): React.ReactElement =>
    React.createElement(QueryClientProvider, { client }, children);
  const { result, unmount } = renderHook(
    () => useSendMessage(asChatId("chat-1")),
    { wrapper },
  );
  return { sender: result.current, unmount };
}

function renderSendMessage(
  client?: QueryClient,
): ReturnType<typeof useSendMessage> {
  return renderSender(client).sender;
}

async function flushPromises(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("useSendMessage before the chat's own model is read", () => {
  it("refuses to send, retry, continue or edit instead of using the default", async () => {
    const { send, retry, continueTurn, editAndResend } = renderSendMessage();
    const id = asMessageId(1);
    await expect(send({ text: "private" })).rejects.toThrow(
      "No model selected",
    );
    await expect(retry(id)).rejects.toThrow("No model selected");
    await expect(continueTurn(id)).rejects.toThrow("No model selected");
    await expect(editAndResend(id, "private")).rejects.toThrow(
      "No model selected",
    );
    expect(mockSetModelIfUnset).not.toHaveBeenCalled();
    expect(mockAppend).not.toHaveBeenCalled();
    expect(mockList).not.toHaveBeenCalled();
  });
});

describe("useSendMessage with memory on and a fact saved", () => {
  const question = { id: asMessageId(1), role: "user", content: "Hi" };
  const placeholder = { id: asMessageId(2), role: "assistant", content: "" };

  afterEach(() => {
    mockSendModel = null;
    jest.clearAllMocks();
  });

  async function sentTo(name: string): Promise<WireChatMessage[]> {
    mockSendModel = { name };
    mockAppend
      .mockResolvedValueOnce(question)
      .mockResolvedValueOnce(placeholder);
    mockList.mockResolvedValue([question, placeholder]);
    mockListForUi.mockResolvedValue(new Map());
    await renderSendMessage().send({ text: question.content });
    expect(mockRunStream).toHaveBeenCalledTimes(1);
    return mockRunStream.mock.calls[0][3];
  }

  it("sends the notes to an on-device model that can use them", async () => {
    const wire = await sentTo("qwen3.5:2b-mlx-bf16");
    expect(wire.map((m) => m.role)).toEqual(["system", "user"]);
    expect(wire[0].content).toContain("Lives in Rome");
  });

  it("sends the smallest on-device model the question alone", async () => {
    const wire = await sentTo("qwen3.5:0.8b-mlx-bf16");
    expect(wire.map((m) => m.role)).toEqual(["user"]);
  });
});

describe("useSendMessage in a chat that is not in the cache", () => {
  const CHAT = asChatId("chat-1");
  const earlierQuestion = { id: asMessageId(1), role: "user", content: "A" };
  const earlierReply = { id: asMessageId(2), role: "assistant", content: "B" };
  const question = { id: asMessageId(3), role: "user", content: "C" };
  const placeholder = { id: asMessageId(4), role: "assistant", content: "" };

  afterEach(() => {
    mockSendModel = null;
    jest.clearAllMocks();
  });

  it("caches the whole chat with the new turn at its end, as a Reply from a banner needs", async () => {
    const client = newQueryClient();
    const photo = { id: 9 };
    mockSendModel = { name: "glm-5.2" };
    mockDb.chats.get.mockResolvedValue({ id: CHAT });
    mockAppend
      .mockResolvedValueOnce(question)
      .mockResolvedValueOnce(placeholder);
    mockList.mockResolvedValue([
      earlierQuestion,
      earlierReply,
      question,
      placeholder,
    ]);
    mockListForUi.mockResolvedValue(new Map([[earlierQuestion.id, [photo]]]));

    await renderSendMessage(client).send({ text: question.content });

    const cached = client.getQueryData<UseChatData>(queryKeys.chat(CHAT));
    expect(cached?.messages.map((m) => m.id)).toEqual([1, 2, 3, 4]);
    expect(cached?.attachmentsByMessage.get(earlierQuestion.id)).toEqual([
      photo,
    ]);
  });
});

describe("useSendMessage when its chat is left", () => {
  const question = { id: asMessageId(1), role: "user", content: "Hi" };
  const placeholder = { id: asMessageId(2), role: "assistant", content: "" };

  afterEach(() => {
    mockSendModel = null;
    mockRunStream.mockReset();
    jest.clearAllMocks();
  });

  it("lets the reply go on to its end, and marks it unread", async () => {
    const { runStream } = jest.requireActual<
      typeof import("@/modules/chat/lib/streamPipeline")
    >("@/modules/chat/lib/streamPipeline");
    mockRunStream.mockImplementation(runStream);
    mockUpdate.mockResolvedValue(undefined);
    mockSendModel = { name: "glm-5.2" };
    mockAppend
      .mockResolvedValueOnce(question)
      .mockResolvedValueOnce(placeholder);
    mockList.mockResolvedValue([question, placeholder]);
    mockListForUi.mockResolvedValue(new Map());
    let answer: () => void = () => undefined;
    const isHeld = new Promise<void>((resolve) => (answer = resolve));
    mockSendChat.mockImplementation(async function* () {
      yield { eventName: "chat", content: "Half" };
      await isHeld;
      yield { eventName: "chat", content: " and whole" };
    });
    const { sender, unmount } = renderSender();
    const sent = sender.send({ text: question.content });
    await flushPromises();
    await flushPromises();

    unmount();
    answer();
    await sent;

    expect(mockUpdate).toHaveBeenLastCalledWith(
      placeholder.id,
      expect.objectContaining({ content: "Half and whole", status: "complete" }),
    );
    expect(mockMarkUnread).toHaveBeenCalledTimes(1);
  });
});

describe("useSendMessage while a scanned PDF is read, before anything is sent", () => {
  const CHAT = asChatId("chat-1");
  const question = { id: asMessageId(1), role: "user", content: "Sum it up" };
  const placeholder = { id: asMessageId(2), role: "assistant", content: "" };
  const scan: UiAttachment = {
    id: "scan",
    filename: "scan.pdf",
    mimeType: "application/pdf",
    uri: "file:///scan.pdf",
    sizeBytes: 1,
    status: "ready",
  };

  afterEach(() => {
    mockSendModel = null;
    jest.clearAllMocks();
    useComposerRestoreStore.setState({ pending: null });
  });

  it("counts as a reply under way, and Stop puts the message back in the field unsent", async () => {
    const client = newQueryClient();
    mockSendModel = { name: "glm-5.2" };
    mockDb.chats.get.mockResolvedValue({ id: CHAT });
    mockAppend
      .mockResolvedValueOnce(question)
      .mockResolvedValueOnce(placeholder);
    mockList.mockResolvedValue([question, placeholder]);
    mockListForUi.mockResolvedValue(new Map());
    let finishPage: () => void = () => undefined;
    mockPages.mockReturnValue(
      new Promise((resolve) => {
        finishPage = (): void => resolve({ pages: [], isCutShort: false });
      }),
    );
    const isBusy = (): boolean =>
      hasPendingRewrite(CHAT) ||
      useStreamingStore.getState().streamingChatIds.has(CHAT);
    const sent = renderSendMessage(client).send({
      text: question.content,
      attachments: [scan],
    });
    expect(isBusy()).toBe(true);
    await flushPromises();
    expect(useStreamingStore.getState().streamingChatIds.has(CHAT)).toBe(true);

    useStreamingStore.getState().abort(CHAT);
    finishPage();
    await sent;

    expect(mockRunStream).not.toHaveBeenCalled();
    expect(mockDelete.mock.calls).toEqual([[placeholder.id], [question.id]]);
    expect(
      client.getQueryData<UseChatData>(queryKeys.chat(CHAT))?.messages,
    ).toEqual([]);
    expect(useComposerRestoreStore.getState().pending).toEqual({
      chatId: CHAT,
      text: question.content,
      attachments: [scan],
    });
    expect(isBusy()).toBe(false);
  });
});
