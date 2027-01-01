import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";
import React from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { documentTrimmedToast } from "@/lib/hooks/toastCatalog";
import { asChatId, asFactId, asMessageId } from "@/lib/types/ids";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { hasPendingRewrite } from "@/modules/chat/stores/chatBusy.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import type { UiAttachment } from "@/modules/chat/types";
import { ATTACHMENT_MAX_TOTAL_BYTES, DOCUMENT_TEXT_MAX_CHARS, PDF_OCR_MAX_PAGES } from "@/modules/chat/constants";
import { CONTINUE_INSTRUCTION } from "@/modules/chat/lib/sendHelpers";
import { noTextReadNotice, ocrTextNotStoredNotice, pageCutNotice } from "@/modules/chat/lib/sendNotices";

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
const mockAdd = jest.fn((row: object) => Promise.resolve({ ...row, id: 7 }));
const mockListForWire = jest.fn((): Promise<object[]> => Promise.resolve([]));
const mockMarkTrimmed = jest.fn((): Promise<void> => Promise.resolve());
const mockToAttachment = jest.fn();
const mockClose = jest.fn((): Promise<void> => Promise.resolve());
let mockHasVision = false;
let mockHasConfirmedTools = false;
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
    deleteAfter: (): Promise<void> => Promise.resolve(),
    restartAsVersion: (id: number): Promise<object> =>
      Promise.resolve({ id, role: "assistant", content: "", status: "pending" }),
  },
  attachments: {
    listByChatForWire: mockListForWire,
    listByMessage: (): Promise<[]> => Promise.resolve([]),
    listFiles: (): Promise<[]> => Promise.resolve([]),
    markTextTrimmed: mockMarkTrimmed,
    listByChatForUi: mockListForUi,
    setTextContent: mockSetText,
    add: mockAdd,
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
  pageToAttachment: (page: object): unknown => mockToAttachment(page),
  closePdfRender: (): Promise<void> => mockClose(),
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
jest.mock("@/modules/chat/hooks/useSendBlock", () => ({ useCanSearchWeb: (): boolean => false }));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({
  useHasConfirmedToolsCapability: (): boolean => mockHasConfirmedTools,
  useHasThinkingCapability: (): boolean => false,
  useHasVisionCapability: (): boolean => mockHasVision,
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
      .registerSender({ chatId: CHAT, send: jest.fn(), take: () => [] });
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

  it("keeps an edited message when Stop comes while the scan added to it is read", async () => {
    mockAppend.mockReset().mockResolvedValueOnce(placeholder);
    mockList.mockResolvedValue([question]);
    const finishPage = hold(mockPages, { pages: [], isCutShort: false });
    const onStored = jest.fn();
    const sent = sender.editAndResend(question.id, "Sum it up again", { attachments: [scan], onStored });
    await flushPromises();
    expect(onStored).toHaveBeenCalledTimes(1);
    useStreamingStore.getState().abort(CHAT);
    finishPage();
    await sent;
    expect(mockRunStream).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
    expect(thread()).toEqual([
      expect.objectContaining({ id: question.id, content: "Sum it up again" }),
      expect.objectContaining({ id: placeholder.id, status: "interrupted" }),
    ]);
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

describe("useSendMessage replaying the chat's history", () => {
  type Sender = ReturnType<typeof useSendMessage>;
  const reply = { role: "assistant", content: "B", hasReadWeb: false };
  const cut = { id: asMessageId(4), role: "assistant", content: "Half", status: "interrupted" };
  const past = [
    { id: asMessageId(1), role: "user", content: "A" },
    { ...reply, id: asMessageId(2) },
    { id: asMessageId(3), role: "user", content: "C" },
  ];
  const report = {
    id: 9,
    messageId: asMessageId(1),
    filename: "report.txt",
    mimeType: "text/plain",
    data: new TextEncoder().encode("x".repeat(DOCUMENT_TEXT_MAX_CHARS + 1)),
    textContent: null,
    derivedFrom: null,
  };
  // Each way of asking, the words that follow "A" and "B", and whether the last reply is part of what is asked.
  const paths: [string, (s: Sender) => Promise<void>, string[], boolean][] = [
    ["a send", (s) => s.send({ text: "D" }), ["C", "Half", "D"], true],
    ["a retry", (s) => s.retry(cut.id), ["C"], false],
    ["a continue", (s) => s.continueTurn(cut.id), ["C", "Half", CONTINUE_INSTRUCTION], true],
    ["an edit", (s) => s.editAndResend(asMessageId(3), "C2"), ["C2"], false],
  ];

  function start(rows: object[]): Sender {
    mockSendModel = { name: "glm-5.2" };
    mockHasConfirmedTools = true;
    const question = { id: asMessageId(5), role: "user", content: "D" };
    const placeholder = { id: asMessageId(6), role: "assistant", content: "" };
    mockAppend.mockImplementation((row: { role: string }) =>
      Promise.resolve(row.role === "user" ? question : placeholder),
    );
    // A send reads the chat after its own rows are in it; the others read it before they change it.
    mockList.mockImplementation(() =>
      Promise.resolve(mockAppend.mock.calls.length > 0 ? [...rows, question, placeholder] : rows),
    );
    mockListForUi.mockResolvedValue(new Map());
    mockUpdate.mockResolvedValue(undefined);
    return renderSendMessage();
  }
  const sentWire = (): WireChatMessage[] => mockRunStream.mock.calls[0][3];
  // The pipeline is handed the notes to edit only when nothing in the chat was written by someone else.
  const canEditMemory = (): boolean => mockRunStream.mock.calls[0][6] !== undefined;

  afterEach(() => {
    mockSendModel = null;
    mockHasConfirmedTools = false;
    mockList.mockReset();
    mockAppend.mockReset();
    mockListForWire.mockReset().mockResolvedValue([]);
    jest.clearAllMocks();
  });

  it.each(paths)("asks %s behind the turns before it", async (_name, ask, rest) => {
    await ask(start([...past, cut]));
    expect(sentWire().slice(1).map((m) => m.content)).toEqual(["A", "B", ...rest]);
    expect(canEditMemory()).toBe(true);
    expect(mockListForWire).toHaveBeenCalledWith("chat-1", false);
    expect(mockToast).not.toHaveBeenCalled();
  });

  it.each(paths)("says once in %s that a document was cut, tags it, and keeps the notes closed", async (_name, ask) => {
    const sender = start([...past, cut]);
    mockListForWire.mockResolvedValue([report]);
    await ask(sender);
    expect(sentWire()[1].content).toContain("report.txt");
    expect(mockToast.mock.calls).toEqual([[documentTrimmedToast()]]);
    expect(mockMarkTrimmed.mock.calls).toEqual([[[report.id]]]);
    expect(canEditMemory()).toBe(false);
  });

  it.each(paths)("closes the notes in %s when a reply it replays read the web", async (_name, ask, _rest, hasLast) => {
    await ask(start([...past, { ...cut, hasReadWeb: true }]));
    expect(canEditMemory()).toBe(!hasLast);
  });

  it.each(paths)("asks nothing in %s when the attachments cannot be read", async (name, ask) => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const sender = start([...past, cut]);
    mockListForWire.mockRejectedValue(new Error("disk"));
    const asked = ask(sender);
    if (name === "a continue") await expect(asked).rejects.toThrow("Continue: could not start");
    else await asked;
    expect(mockRunStream).not.toHaveBeenCalled();
    expect(mockUpdate).toHaveBeenLastCalledWith(
      name === "a retry" || name === "a continue" ? cut.id : asMessageId(6),
      expect.objectContaining({ status: name === "a continue" ? "interrupted" : "error" }),
    );
  });
});

describe("useSendMessage reading a scanned PDF", () => {
  const CHAT = asChatId("chat-1");
  const question = { id: asMessageId(1), role: "user", content: "Sum it up" };
  const placeholder = { id: asMessageId(2), role: "assistant", content: "" };
  const page = (n: number): object => ({ page: n, uri: `file:///${n}.png` });
  const jpeg = (sizeBytes: number): object => ({
    filename: "scan.pdf, page 1",
    mimeType: "image/jpeg",
    data: new Uint8Array(1),
    sizeBytes,
  });

  async function sendScan(hasVision: boolean): Promise<QueryClient> {
    const client = newQueryClient();
    mockHasVision = hasVision;
    await renderSendMessage(client).send({
      text: question.content,
      attachments: [
        { id: "s", filename: "scan.pdf", mimeType: "application/pdf", uri: "file:///scan.pdf", sizeBytes: 1, status: "ready" },
      ],
    });
    expect(mockRunStream).toHaveBeenCalledTimes(1);
    expect(mockClose).toHaveBeenCalledTimes(1);
    return client;
  }
  const pagesAdded = (): object[] => mockAdd.mock.calls.slice(1).map(([row]) => row);

  beforeEach(() => {
    mockSendModel = { name: "glm-5.2" };
    mockExtract.mockResolvedValue({ pages: [], pageCount: 2 });
    mockPages.mockResolvedValue({ pages: [page(1), page(2)], isCutShort: false });
    mockOcr.mockResolvedValue([{ page: 1, text: "Total 12", isFromOcr: true }]);
    mockSetText.mockResolvedValue(undefined);
    mockToAttachment.mockResolvedValue(jpeg(10));
    mockDb.chats.get.mockResolvedValue({ id: CHAT });
    mockAppend.mockResolvedValueOnce(question).mockResolvedValueOnce(placeholder);
    mockList.mockResolvedValue([question, placeholder]);
    mockListForUi.mockResolvedValue(new Map());
  });
  afterEach(() => {
    mockSendModel = null;
    mockHasVision = false;
    [mockExtract, mockPages, mockOcr, mockSetText, mockToAttachment, mockList].forEach((m) => m.mockReset());
    jest.clearAllMocks();
  });

  it("stores the text it read, and keeps the pages for a model that sees them", async () => {
    const client = await sendScan(true);
    expect(mockSetText.mock.calls).toEqual([
      [7, JSON.stringify({ pages: [{ page: 1, text: "Total 12", isFromOcr: true }], pageCount: 2 })],
    ]);
    expect(pagesAdded()).toEqual([1, 2].map(() => ({ ...jpeg(10), messageId: question.id, uri: null, textContent: null, derivedFrom: 7 })));
    const cached = client.getQueryData<UseChatData>(queryKeys.chat(CHAT));
    expect(cached?.attachmentsByMessage.get(question.id)).toHaveLength(3);
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("names every reason a page was left out, and stops at the first that does not fit", async () => {
    mockExtract.mockResolvedValue({ pages: [], pageCount: PDF_OCR_MAX_PAGES + 1 });
    mockPages.mockResolvedValue({ pages: [page(1), page(2), page(3)], isCutShort: false });
    mockToAttachment.mockResolvedValueOnce(null).mockResolvedValueOnce(jpeg(ATTACHMENT_MAX_TOTAL_BYTES + 1));
    await sendScan(true);
    expect(mockPages.mock.calls[0][1]).toHaveLength(PDF_OCR_MAX_PAGES);
    expect(mockToAttachment).toHaveBeenCalledTimes(2);
    expect(pagesAdded()).toEqual([]);
    expect(mockToast.mock.calls).toEqual([[pageCutNotice(new Set(["pages", "bytes", "error"]))]]);
  });

  it("goes on when a page or the text cannot be stored, and says so", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockAdd.mockImplementationOnce((row) => Promise.resolve({ ...row, id: 7 })).mockRejectedValueOnce(new Error("disk"));
    await sendScan(true);
    expect(pagesAdded()).toHaveLength(2);
    expect(mockToast.mock.calls).toEqual([[pageCutNotice(new Set(["error"]))]]);
  });

  it("says when the text it read could not be kept", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockSetText.mockRejectedValue(new Error("disk"));
    await sendScan(false);
    expect(mockToast.mock.calls).toEqual([[ocrTextNotStoredNotice("scan.pdf")]]);
  });

  it("converts no page for a model without vision, and says when there was nothing to read", async () => {
    mockOcr.mockResolvedValue([]);
    await sendScan(false);
    expect(mockToAttachment).not.toHaveBeenCalled();
    expect(mockSetText).not.toHaveBeenCalled();
    expect(mockToast.mock.calls).toEqual([[noTextReadNotice("scan.pdf")]]);
  });
});
