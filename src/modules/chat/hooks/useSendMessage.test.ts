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
const mockExtract = jest.fn();
const mockOcr = jest.fn();
const mockSetText = jest.fn();
const mockToast = jest.fn();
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
    setTextContent: mockSetText,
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
  useToast: (): jest.Mock => mockToast,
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
  extractPdfText: (): unknown => mockExtract(),
  renderPdfPages: (...args: unknown[]): unknown => mockPages(...args),
  closePdfRender: (): Promise<void> => Promise.resolve(),
}));
jest.mock("@/modules/chat/lib/pdfOcr", () => ({
  ocrPages: (): unknown => mockOcr(),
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

  let client: QueryClient;
  let sender: ReturnType<typeof useSendMessage>;
  let closeComposer: () => void;
  const isBusy = (): boolean =>
    hasPendingRewrite(CHAT) ||
    useStreamingStore.getState().streamingChatIds.has(CHAT);
  const thread = (): UseChatData["messages"] | undefined =>
    client.getQueryData<UseChatData>(queryKeys.chat(CHAT))?.messages;
  const sendScan = (): Promise<void> =>
    sender.send({ text: question.content, attachments: [scan] });

  // Lets the held step end on demand.
  function hold(step: jest.Mock, result: object): () => void {
    let finish: () => void = () => undefined;
    step.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = (): void => resolve(result);
      }),
    );
    return () => finish();
  }

  beforeEach(() => {
    client = newQueryClient();
    mockSendModel = { name: "glm-5.2" };
    mockExtract.mockResolvedValue({ pages: [], pageCount: 1 });
    mockPages.mockResolvedValue({ pages: [], isCutShort: false });
    mockOcr.mockResolvedValue([]);
    mockDb.chats.get.mockResolvedValue({ id: CHAT });
    mockAppend
      .mockResolvedValueOnce(question)
      .mockResolvedValueOnce(placeholder);
    mockList.mockResolvedValue([question, placeholder]);
    mockListForUi.mockResolvedValue(new Map());
    closeComposer = useComposerRestoreStore
      .getState()
      .registerSender({ chatId: CHAT, send: jest.fn() });
    sender = renderSendMessage(client);
  });
  afterEach(() => closeComposer());

  function expectKeptAsStopped(): void {
    expect(mockRunStream).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
    expect(thread()).toEqual([
      question,
      expect.objectContaining({ id: placeholder.id, status: "interrupted" }),
    ]);
    expect(useComposerRestoreStore.getState().pending).toBeNull();
    expect(isBusy()).toBe(false);
  }

  it("counts as a reply under way, and Stop puts the message back in the field unsent", async () => {
    const finishPage = hold(mockPages, { pages: [], isCutShort: true });
    const sent = sendScan();
    expect(isBusy()).toBe(true);
    await flushPromises();
    expect(useStreamingStore.getState().streamingChatIds.has(CHAT)).toBe(true);

    useStreamingStore.getState().abort(CHAT);
    // Until the turn is taken back its rows are still on screen, and nothing may edit or retry them.
    expect(isBusy()).toBe(true);
    finishPage();
    await sent;

    expect(mockRunStream).not.toHaveBeenCalled();
    expect(mockDelete.mock.calls).toEqual([[placeholder.id], [question.id]]);
    expect(thread()).toEqual([]);
    expect(useComposerRestoreStore.getState().pending).toEqual({
      chatId: CHAT,
      text: question.content,
      attachments: [scan],
    });
    expect(mockToast).not.toHaveBeenCalled();
    expect(isBusy()).toBe(false);
  });

  it("keeps the message in the chat when its composer is gone by the time it stops", async () => {
    const finishPage = hold(mockPages, { pages: [], isCutShort: false });
    const sent = sendScan();
    await flushPromises();
    useStreamingStore.getState().abort(CHAT);
    closeComposer();
    finishPage();
    await sent;
    expectKeptAsStopped();
  });

  it("keeps the message in the chat when signing out stops it, even with the composer still there", async () => {
    const finishPage = hold(mockPages, { pages: [], isCutShort: false });
    const sent = sendScan();
    await flushPromises();
    useStreamingStore.getState().abortAll();
    finishPage();
    await sent;
    expectKeptAsStopped();
  });

  it("does not store the half of a scan that was read when it stopped, since Retry would take it for the whole", async () => {
    const finishReading = hold(mockOcr, [{ page: 1, text: "Half" }]);
    const sent = sendScan();
    await flushPromises();
    useStreamingStore.getState().abortAll();
    finishReading();
    await sent;
    expectKeptAsStopped();
    expect(mockSetText).not.toHaveBeenCalled();
  });

  it("asks nothing, and says nothing, when signing out comes before the message is even on screen", async () => {
    const finishReading = hold(mockExtract, {
      pages: [],
      pageCount: 0,
      failure: "password",
    });
    const sent = sendScan();
    await flushPromises();
    useStreamingStore.getState().abortAll();
    finishReading();
    await sent;
    expectKeptAsStopped();
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("keeps a message that failed before it was sent when its composer is gone, and marks it unread", async () => {
    closeComposer();
    mockList.mockRejectedValue(new Error("disk"));
    client.setQueryData(queryKeys.chat(CHAT), {
      chat: { id: CHAT },
      messages: [],
      attachmentsByMessage: new Map(),
    });
    await sendScan();
    expect(mockDelete).not.toHaveBeenCalled();
    expect(thread()?.at(-1)).toMatchObject({ status: "error" });
    expect(mockMarkUnread).toHaveBeenCalledWith(CHAT);
  });
});

describe("useSendMessage holding its chat", () => {
  const CHAT = asChatId("chat-1");
  const question = { id: asMessageId(1), role: "user", content: "Hi" };
  const placeholder = { id: asMessageId(2), role: "assistant", content: "" };
  const expectFree = (): void => {
    expect(hasPendingRewrite(CHAT)).toBe(false);
    expect(useStreamingStore.getState().streamingChatIds.size).toBe(0);
    expect(useStreamingStore.getState().abortControllers.size).toBe(0);
  };

  beforeEach(() => {
    mockAppend.mockReset();
    mockSendModel = { name: "glm-5.2" };
    mockAppend
      .mockResolvedValueOnce(question)
      .mockResolvedValueOnce(placeholder);
    mockList.mockResolvedValue([question, placeholder]);
    mockListForUi.mockResolvedValue(new Map());
  });
  afterEach(() => {
    mockSendModel = null;
    mockRunStream.mockReset();
    mockAppend.mockReset();
    jest.clearAllMocks();
  });

  it("refuses every other turn from the tap to the end of the reply, as an old toast's Try Again would start", async () => {
    let finish: () => void = () => undefined;
    mockRunStream.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const { send, retry, continueTurn, editAndResend } = renderSendMessage();
    const first = send({ text: question.content });
    await expect(retry(placeholder.id)).rejects.toThrow("busy");
    await flushPromises();
    await flushPromises();
    expect(mockRunStream).toHaveBeenCalledTimes(1);

    await expect(send({ text: "again" })).rejects.toThrow("busy");
    await expect(retry(placeholder.id)).rejects.toThrow("busy");
    await expect(continueTurn(placeholder.id)).rejects.toThrow("busy");
    await expect(editAndResend(question.id, "Hey")).rejects.toThrow("busy");
    expect(mockAppend).toHaveBeenCalledTimes(2);

    finish();
    await first;
    expectFree();
  });

  it("lets the chat go when the turn throws, before it is on screen or once it streams", async () => {
    mockAppend.mockReset();
    mockAppend.mockRejectedValueOnce(new Error("disk"));
    const { send } = renderSendMessage();
    await expect(send({ text: question.content })).rejects.toThrow("disk");
    expectFree();

    mockAppend
      .mockResolvedValueOnce(question)
      .mockResolvedValueOnce(placeholder);
    mockRunStream.mockRejectedValueOnce(new Error("network"));
    await expect(send({ text: question.content })).rejects.toThrow("network");
    expectFree();
  });

  it("leaves no question behind when its reply row cannot be written, so Try Again does not double it", async () => {
    mockAppend.mockReset();
    mockAppend
      .mockResolvedValueOnce(question)
      .mockRejectedValueOnce(new Error("disk"));
    await expect(
      renderSendMessage().send({ text: question.content }),
    ).rejects.toThrow("disk");
    expect(mockDelete.mock.calls).toEqual([[question.id]]);
  });
});
