import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor, type RenderHookResult } from "@testing-library/react-native";
import React from "react";
import { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { openTestDb } from "@/lib/db/testSqlite";
import type { DbAttachment } from "@/lib/db/types";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { bytesToBase64 } from "@/lib/encoding/base64";
import { disk, moveContainer, phone } from "@/modules/chat/lib/testFileSystem";
import { usePhotoUri, type UsePhotoUriResult } from "@/modules/chat/hooks/usePhotoUri";

jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));

jest.mock("@/lib/encoding/base64", () => {
  const actual = jest.requireActual<typeof import("@/lib/encoding/base64")>("@/lib/encoding/base64");
  return { ...actual, bytesToBase64: jest.fn(actual.bytesToBase64) };
});

let mockAttachments: AttachmentRepository;
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => ({ attachments: mockAttachments }) }));

const BYTES = new Uint8Array([1, 2, 3]);
const OLD_APP = "file:///var/OLD";
const NEW_APP = "file:///var/NEW";
const STORED_URI = `${OLD_APP}/Library/Caches/ImageManipulator/kyoto.jpg`;

function Wrapper({ children }: React.PropsWithChildren): React.ReactElement {
  const [client] = React.useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("usePhotoUri", () => {
  let chatId: ChatId;
  let messageId: MessageId;
  let getData: jest.SpyInstance;

  beforeEach(async () => {
    disk.clear();
    disk.set(STORED_URI, BYTES);
    phone.container = OLD_APP;
    phone.isFull = false;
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
  // A new phone, or iOS making room during an update: the path is old and no file came along.
  const loseFiles = (): void => {
    disk.clear();
    phone.container = NEW_APP;
  };

  it("draws a photo from its file, reading no bytes, while that is there", async () => {
    const { result } = await openChat();
    expect(result.current.uri).toBe(STORED_URI);
    expect(getData).not.toHaveBeenCalled();
  });

  it.each([
    ["the cache", STORED_URI],
    ["the folder a pasted photo lands in", `${OLD_APP}/tmp/pasted-1.jpg`],
  ])("draws it from %s after an app update moved the files, reading no bytes", async (_name, stored) => {
    const [photo] = await mockAttachments.listByMessage(messageId);
    if (photo === undefined) throw new Error("no photo in the chat");
    disk.set(stored, BYTES);
    moveContainer(NEW_APP);
    const files = [...disk.keys()];
    const { result } = await openChat([{ ...photo, uri: stored }]);
    const moved = stored.replace(OLD_APP, NEW_APP);
    expect(result.current.uri).toBe(moved);
    const open = jest.fn<void, [string]>();
    act(() => result.current.withUri(open));
    expect(open).toHaveBeenCalledWith(moved);
    expect(getData).not.toHaveBeenCalled();
    expect([...disk.keys()]).toEqual(files);
  });

  it("encodes a photo kept without a file once, however often it is opened", async () => {
    const [photo] = await mockAttachments.listByMessage(messageId);
    if (photo === undefined) throw new Error("no photo in the chat");
    jest.mocked(bytesToBase64).mockClear();
    const { result } = await openChat([{ ...photo, uri: null }]);
    const open = jest.fn<void, [string]>();
    act(() => result.current.withUri(open));
    act(() => result.current.withUri(open));
    expect(open.mock.calls).toEqual([["data:image/png;base64,AQID"], ["data:image/png;base64,AQID"]]);
    expect(bytesToBase64).toHaveBeenCalledTimes(1);
  });

  it("writes it out again when its file was lost, reading the database only once", async () => {
    loseFiles();
    const first = await openChat();
    await waitFor(() => expect(first.result.current.uri).toMatch(/^file:\/\/\/var\/NEW\/.+\.jpg$/));
    const uri = first.result.current.uri;
    expect([...disk]).toEqual([[uri, BYTES]]);
    first.unmount();
    const second = await openChat();
    expect(second.result.current.uri).toBe(uri);
    expect(getData).toHaveBeenCalledTimes(1);
  });

  it("draws it after iOS emptied the cache folder", async () => {
    disk.clear();
    const { result } = await openChat();
    await waitFor(() => expect(disk.get(result.current.uri ?? "")).toEqual(BYTES));
  });

  it("gives the viewer and Share a file that exists, even when it went after the photo was drawn", async () => {
    const { result } = await openChat();
    disk.clear();
    const open = jest.fn<void, [string]>();
    act(() => result.current.withUri(open));
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(disk.get(open.mock.calls[0]?.[0] ?? "")).toEqual(BYTES);
  });

  it("draws it on a message edited or asked again, whose rows are read whole", async () => {
    loseFiles();
    const { result } = await openChat(await mockAttachments.listByMessage(messageId));
    await waitFor(() => expect(disk.get(result.current.uri ?? "")).toEqual(BYTES));
  });

  it("draws it from memory when the disk has no room for its file", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    loseFiles();
    phone.isFull = true;
    const { result } = await openChat();
    await waitFor(() => expect(result.current.uri).toBe("data:image/png;base64,AQID"));
  });
});
