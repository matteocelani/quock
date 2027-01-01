import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { openTestDb } from "@/lib/db/testSqlite";
import type { ChatId } from "@/lib/types/ids";
import { useAttachmentDraft } from "@/modules/chat/hooks/useAttachmentDraft";
import { useClearAllChats } from "@/modules/chat/hooks/useClearAllChats";
import { useDeleteChat } from "@/modules/chat/hooks/useDeleteChat";
import { useDeleteDeviceData } from "@/modules/chat/hooks/useDeviceStorage";
import { buildAttachment } from "@/modules/chat/lib/attachmentDraft";
import { sweepAttachmentFiles } from "@/modules/chat/lib/attachmentFiles";
import { closePdfRender, renderPdfPages } from "@/modules/chat/lib/pdfDocument";
import { disk, phone } from "@/modules/chat/lib/testFileSystem";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): (() => void) => jest.fn() }));
const PAGE = "file:///APP/Library/Caches/0f8fad5b-d9cb-469f-a165-70867728950e.png";
jest.mock("react-native-pdf-page-image", () => ({
  __esModule: true,
  default: {
    open: (): Promise<void> => Promise.resolve(),
    generate: (): Promise<object> => Promise.resolve({ uri: "file:///APP/Library/Caches/0f8fad5b-d9cb-469f-a165-70867728950e.png", width: 1, height: 1 }),
    close: (): Promise<void> => Promise.resolve(),
  },
}));
let mockFinishResize = (): void => undefined;
jest.mock("@/modules/chat/lib/imageUpload", () => ({
  materializeImageAttachment: (file: object): Promise<object> =>
    new Promise((resolve) => {
      mockFinishResize = (): void => resolve({ ...file, uri: "file:///APP/Library/Caches/ImageManipulator/small.jpg", data: new Uint8Array(1) });
    }),
}));
const mockForgetRequests = jest.fn();
jest.mock("@/modules/chat/lib/backgroundAssertion", () => ({
  ...jest.requireActual<object>("@/modules/chat/lib/backgroundAssertion"),
  forgetRequests: (): void => mockForgetRequests(),
}));
let mockDb: { chats: ChatRepository; attachments: AttachmentRepository };
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));

const BYTES = new Uint8Array([1]);
const CACHE = "file:///APP/Library/Caches";
const uriOf = (name: string): string => `${CACHE}/ImageManipulator/${name}.jpg`;

function Wrapper({ children }: React.PropsWithChildren): React.ReactElement {
  // The default collection timer outlives the test and keeps Jest from exiting.
  const [client] = React.useState(() => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("the files of deleted chats", () => {
  let account = "";
  let messages: MessageRepository;
  let first: ChatId;

  async function chatWith(name: string): Promise<ChatId> {
    disk.set(uriOf(name), BYTES);
    const { id } = await mockDb.chats.create(name);
    const { id: messageId } = await messages.append({
      chatId: id, role: "user", content: "Hi", thinking: null, model: null, thinkingTimeStart: null, thinkingTimeEnd: null,
    });
    await mockDb.attachments.add({ messageId, filename: name, mimeType: "image/jpeg", uri: uriOf(name), data: BYTES });
    return id;
  }

  beforeEach(async () => {
    disk.clear();
    phone.container = "file:///APP";
    const db = await openTestDb();
    messages = new MessageRepository(db);
    mockDb = { chats: new ChatRepository(db, () => account), attachments: new AttachmentRepository(db) };
    account = "other";
    await chatWith("theirs");
    account = "";
    first = await chatWith("first");
    await chatWith("second");
    disk.set(uriOf("leftover"), BYTES);
  });

  it("go with one chat, and only its own", async () => {
    const { result } = renderHook(() => useDeleteChat(), { wrapper: Wrapper });
    await act(() => result.current.mutateAsync(first));
    expect([...disk.keys()]).toEqual(["theirs", "second", "leftover"].map(uriOf));
  });

  it.each([
    ["one chat", (): (() => Promise<void>) => {
      const { result } = renderHook(() => useDeleteChat(), { wrapper: Wrapper });
      return () => result.current.mutateAsync(first);
    }],
    ["Clear chats", (): (() => Promise<void>) => {
      const { result } = renderHook(() => useClearAllChats(), { wrapper: Wrapper });
      return () => result.current.clearAll();
    }],
    ["every account's chats", (): (() => Promise<void>) => {
      const { result } = renderHook(() => useDeleteDeviceData(), { wrapper: Wrapper });
      return () => result.current.clearDeviceData();
    }],
  ])("go with %s only once its reply has been stopped", async (_name, open) => {
    const remove = open();
    const reply = new AbortController();
    let hadFile = false;
    reply.signal.addEventListener("abort", () => {
      hadFile = disk.has(uriOf("first"));
    });
    useStreamingStore.getState().startStream(first, reply);
    await act(remove);
    await waitFor(() => expect(disk.has(uriOf("first"))).toBe(false));
    expect(hadFile).toBe(true);
    useStreamingStore.getState().endStream(first, reply);
  });

  it("go with Clear chats, leftovers included, and the other account keeps its own", async () => {
    const { result } = renderHook(() => useClearAllChats(), { wrapper: Wrapper });
    await act(() => result.current.clearAll());
    await waitFor(() => expect([...disk.keys()]).toEqual([uriOf("theirs")]));
  });

  it("do not keep the system's copy of the last request when Clear chats fails halfway, and it says so", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(mockDb.chats, "reclaimSpace").mockRejectedValue(new Error("disk full"));
    mockForgetRequests.mockClear();
    const { result } = renderHook(() => useClearAllChats(), { wrapper: Wrapper });
    await act(() => expect(result.current.clearAll()).rejects.toThrow("1 of 4 deletion steps failed"));
    expect(mockForgetRequests).toHaveBeenCalledTimes(1);
  });

  it("go with the whole phone's chats, every account's", async () => {
    const { result } = renderHook(() => useDeleteDeviceData(), { wrapper: Wrapper });
    await act(() => result.current.clearDeviceData());
    await waitFor(() => expect([...disk.keys()]).toEqual([]));
  });

  it("never include a photo in the composer, from its pick to its sending", async () => {
    const picked = `${CACHE}/ImagePicker/picked.jpg`;
    const small = uriOf("small");
    disk.set(picked, BYTES);
    const { result } = renderHook(() => useAttachmentDraft());
    act(() => result.current.add(buildAttachment({ filename: "a.jpg", uri: picked, mimeType: "image/jpeg" }, 1)));
    disk.set(small, BYTES);
    const sweep = sweepAttachmentFiles(mockDb.attachments);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(disk.has(picked)).toBe(true);
    await act(async () => mockFinishResize());
    await sweep;
    expect(disk.has(small)).toBe(true);
    act(() => result.current.clear());
    await sweepAttachmentFiles(mockDb.attachments);
    expect(disk.has(small)).toBe(false);
  });

  it("do not leave the full-size pick behind once its small copy is ready", async () => {
    const picked = `${CACHE}/ImagePicker/picked.jpg`;
    disk.set(picked, BYTES);
    const { result } = renderHook(() => useAttachmentDraft());
    act(() => result.current.add(buildAttachment({ filename: "a.jpg", uri: picked, mimeType: "image/jpeg" }, 1)));
    disk.set(uriOf("small"), BYTES);
    await act(async () => mockFinishResize());
    expect(disk.has(picked)).toBe(false);
    expect(disk.has(uriOf("small"))).toBe(true);
  });

  it.each(["removed", "left behind"])("include a photo %s before it was sent", async (how) => {
    const document = `${CACHE}/DocumentPicker/bill.pdf`;
    disk.set(document, BYTES);
    const { result, unmount } = renderHook(() => useAttachmentDraft());
    const tile = buildAttachment({ filename: "bill.pdf", uri: document, data: BYTES, mimeType: "application/pdf" }, 1);
    act(() => result.current.add(tile));
    await sweepAttachmentFiles(mockDb.attachments);
    expect(disk.has(document)).toBe(true);
    if (how === "removed") act(() => result.current.remove(tile.id));
    else unmount();
    await sweepAttachmentFiles(mockDb.attachments);
    expect(disk.has(document)).toBe(false);
  });

  it("never include the pages of a scan while they are being read", async () => {
    disk.set(PAGE, BYTES);
    await renderPdfPages("file:///scan.pdf", [1]);
    await sweepAttachmentFiles(mockDb.attachments);
    expect(disk.has(PAGE)).toBe(true);
    await closePdfRender("file:///scan.pdf");
    await sweepAttachmentFiles(mockDb.attachments);
    expect(disk.has(PAGE)).toBe(false);
  });
});
