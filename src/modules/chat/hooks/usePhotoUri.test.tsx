import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor, type RenderHookResult } from "@testing-library/react-native";
import React from "react";
import { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { openTestDb } from "@/lib/db/testSqlite";
import type { DbAttachment } from "@/lib/db/types";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { usePhotoUri, type UsePhotoUriResult } from "@/modules/chat/hooks/usePhotoUri";

// The phone's disk: path to bytes. The cache folder's own path changes when the app is updated.
const mockDisk = new Map<string, Uint8Array>();
let mockCache = "";
let mockIsDiskFull = false;
jest.mock("expo-file-system", () => {
  class FakeFile {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join("/");
    }
    get exists(): boolean {
      return mockDisk.has(this.uri);
    }
    write(data: Uint8Array): void {
      if (mockIsDiskFull) throw new Error("No space left on device");
      mockDisk.set(this.uri, data);
    }
    move(to: FakeFile): void {
      mockDisk.set(to.uri, mockDisk.get(this.uri) ?? new Uint8Array());
      mockDisk.delete(this.uri);
    }
    create(): void {
      return undefined;
    }
  }
  return {
    File: FakeFile,
    Directory: FakeFile,
    Paths: {
      get cache(): string {
        return mockCache;
      },
    },
  };
});

let mockAttachments: AttachmentRepository;
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => ({ attachments: mockAttachments }) }));

const BYTES = new Uint8Array([1, 2, 3]);
const OLD_CACHE = "file:///old/Caches";
const NEW_CACHE = "file:///new/Caches";
const STORED_URI = `${OLD_CACHE}/ImageManipulator/kyoto.jpg`;

function Wrapper({ children }: React.PropsWithChildren): React.ReactElement {
  const [client] = React.useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("usePhotoUri", () => {
  let chatId: ChatId;
  let messageId: MessageId;
  let getData: jest.SpyInstance;

  beforeEach(async () => {
    mockDisk.clear();
    mockDisk.set(STORED_URI, BYTES);
    mockCache = OLD_CACHE;
    mockIsDiskFull = false;
    const db = await openTestDb();
    mockAttachments = new AttachmentRepository(db);
    getData = jest.spyOn(mockAttachments, "getData");
    chatId = (await new ChatRepository(db, () => "").create("Kyoto")).id;
    const message = await new MessageRepository(db).append({
      chatId, role: "user", content: "Where is this?", thinking: null, model: null, thinkingTimeStart: null, thinkingTimeEnd: null,
    });
    messageId = message.id;
    // PNG in the row, JPEG on disk: what resizing a screenshot leaves.
    await mockAttachments.add({ messageId, filename: "kyoto.png", mimeType: "image/png", uri: STORED_URI, data: BYTES });
  });
  afterEach(() => jest.restoreAllMocks());

  async function openChat(rows?: DbAttachment[]): Promise<RenderHookResult<UsePhotoUriResult, unknown>> {
    const [photo] = rows ?? (await mockAttachments.listByChatForUi(chatId)).get(messageId) ?? [];
    if (photo === undefined) throw new Error("no photo in the chat");
    return renderHook(() => usePhotoUri(photo), { wrapper: Wrapper });
  }
  const updateApp = (): void => {
    mockDisk.clear();
    mockCache = NEW_CACHE;
  };

  it("draws a photo from its file, reading no bytes, while that is there", async () => {
    const { result } = await openChat();
    expect(result.current.uri).toBe(STORED_URI);
    expect(getData).not.toHaveBeenCalled();
  });

  it("draws it after an app update moved the folder, reading the database only once", async () => {
    updateApp();
    const first = await openChat();
    await waitFor(() => expect(first.result.current.uri).toMatch(/^file:\/\/\/new\/Caches\/.+\.jpg$/));
    const uri = first.result.current.uri;
    expect([...mockDisk]).toEqual([[uri, BYTES]]);
    first.unmount();
    const second = await openChat();
    expect(second.result.current.uri).toBe(uri);
    expect(getData).toHaveBeenCalledTimes(1);
  });

  it("draws it after iOS emptied the cache folder", async () => {
    mockDisk.clear();
    const { result } = await openChat();
    await waitFor(() => expect(mockDisk.get(result.current.uri ?? "")).toEqual(BYTES));
  });

  it("gives the viewer and Share a file that exists, even when it went after the photo was drawn", async () => {
    const { result } = await openChat();
    mockDisk.clear();
    const open = jest.fn<void, [string]>();
    act(() => result.current.withUri(open));
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(mockDisk.get(open.mock.calls[0]?.[0] ?? "")).toEqual(BYTES);
  });

  it("draws it on a message edited or asked again, whose rows are read whole", async () => {
    updateApp();
    const { result } = await openChat(await mockAttachments.listByMessage(messageId));
    await waitFor(() => expect(mockDisk.get(result.current.uri ?? "")).toEqual(BYTES));
  });

  it("draws it from memory when the disk has no room for its file", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    updateApp();
    mockIsDiskFull = true;
    const { result } = await openChat();
    await waitFor(() => expect(result.current.uri).toBe("data:image/png;base64,AQID"));
  });
});
