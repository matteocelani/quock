import { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MessageRepository } from "@/lib/db/messageRepository";
import { openTestDb } from "@/lib/db/testSqlite";
import * as idiom from "@/lib/device/idiom";
import { asChatId, type ChatId } from "@/lib/types/ids";
import { deleteWithFiles, discardPicked, discardPickerInbox, discardUnsent, eraseAttachmentFiles, holdFiles, keepFilesWhile, releaseFiles, sweepAttachmentFiles } from "@/modules/chat/lib/attachmentFiles";
import { Directory, disk, File, moveContainer, phone } from "@/modules/chat/lib/testFileSystem";
import { useBranchResumeStore } from "@/modules/chat/stores/branchResume.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";

jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));

const BYTES = new Uint8Array([1, 2, 3]);
const APP = "file:///var/APP";
const CACHE = `${APP}/Library/Caches`;
const PAGE = `${CACHE}/0F8FAD5B-D9CB-469F-A165-70867728950E.png`;

describe("the files behind attachments", () => {
  let account = "";
  let chats: ChatRepository;
  let messages: MessageRepository;
  let attachments: AttachmentRepository;
  let warn: jest.SpyInstance;

  beforeEach(async () => {
    disk.clear();
    phone.container = APP;
    account = "";
    warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const db = await openTestDb();
    chats = new ChatRepository(db, () => account);
    messages = new MessageRepository(db);
    attachments = new AttachmentRepository(db);
  });
  afterEach(() => {
    useComposerRestoreStore.setState({ pending: null });
    jest.restoreAllMocks();
  });

  const file = (path: string): string => {
    const uri = `${CACHE}/${path}`;
    disk.set(uri, BYTES);
    return uri;
  };
  const paths = (): string[] => [...disk.keys()].map((uri) => uri.slice(phone.container.length)).sort();
  async function chatWith(...uris: string[]): Promise<ChatId> {
    const { id } = await chats.create("Kyoto");
    const message = await messages.append({
      chatId: id, role: "user", content: "Where?", thinking: null, model: null, thinkingTimeStart: null, thinkingTimeEnd: null,
    });
    for (const uri of uris) await attachments.add({ messageId: message.id, filename: "a", mimeType: "image/jpeg", uri, data: BYTES });
    return id;
  }
  const remove = (id: ChatId): Promise<void> => deleteWithFiles(attachments, id, () => chats.delete(id));

  it("discards a pick only from the app's own folders, and not while a tile uses it", () => {
    const own = file("ImagePicker/a.jpg");
    const held = file("ImagePicker/b.jpg");
    const outside = "file:///var/mobile/Documents/mine.jpg";
    disk.set(outside, BYTES);
    holdFiles("tile", [held]);
    [own, held, outside].forEach(discardPicked);
    releaseFiles("tile");
    expect([...disk.keys()].sort()).toEqual([held, outside].sort());
  });

  it("discards what a draft let go of, but not what was sent meanwhile or is still in another draft", async () => {
    const [dropped, sent, held] = [file("DocumentPicker/a.pdf"), file("DocumentPicker/b.pdf"), file("DocumentPicker/c.pdf")];
    const outside = "file:///Users/me/notes.pdf";
    disk.set(outside, BYTES);
    holdFiles("other draft", [held]);
    let endSend = (): void => undefined;
    void keepFilesWhile(new Promise<void>((resolve) => { endSend = resolve; }));
    const done = discardUnsent(attachments, [dropped, sent, held, outside]);
    await chatWith(sent);
    endSend();
    await done;
    releaseFiles("other draft");
    expect([...disk.keys()].sort()).toEqual([sent, held, outside].sort());
  });

  it("never deletes a Mac file outside the app, whatever its folder is called", () => {
    const original = "file:///Users/me/DocumentPicker/mine.pdf";
    disk.set(original, BYTES);
    const mac = jest.spyOn(idiom, "isMac").mockReturnValue(true);
    discardPicked(original);
    const copy = file("DocumentPicker/a.pdf");
    discardPicked(copy);
    mac.mockRestore();
    expect([...disk.keys()]).toEqual([original]);
  });

  it("empties the folder iOS hands picked documents over in, once the picker has answered", () => {
    const picked = file("DocumentPicker/a.pdf");
    const other = `${APP}/tmp/other.pdf`;
    for (const uri of [`${APP}/tmp/com.quock-Inbox/bill.pdf`, other]) disk.set(uri, BYTES);
    discardPickerInbox();
    expect([...disk.keys()]).toEqual([picked, other]);
  });

  it("erases every file, a draft's too, and says so when one stays", async () => {
    const draft = file("ImagePicker/draft.jpg");
    holdFiles("tile", [draft]);
    disk.set(`${APP}/tmp/com.quock-Inbox/bill.pdf`, BYTES);
    await eraseAttachmentFiles();
    releaseFiles("tile");
    expect(disk.size).toBe(0);
    const stuck = file("ImagePicker/stuck.jpg");
    jest.spyOn(File.prototype, "delete").mockImplementation(() => {
      throw new Error("denied");
    });
    await expect(eraseAttachmentFiles()).rejects.toThrow("1 files could not be deleted");
    expect(disk.has(stuck)).toBe(true);
  });

  // A GarageBand song, an .rtfd or an old Pages file is a folder that the Files app shows as one document.
  it("takes a document that is a folder too, from both of the picker's places, and counts one that stays", async () => {
    const song = (): void => {
      for (const part of ["projectData", "Media/take.wav"]) {
        disk.set(`${APP}/tmp/com.quock-Inbox/Song.band/${part}`, BYTES);
        file(`DocumentPicker/0F8FAD5B.band/${part}`);
      }
    };
    song();
    discardPickerInbox();
    expect(paths()).toEqual(["/Library/Caches/DocumentPicker/0F8FAD5B.band/Media/take.wav", "/Library/Caches/DocumentPicker/0F8FAD5B.band/projectData"]);
    song();
    await sweepAttachmentFiles(attachments);
    expect(paths()).toEqual([]);
    song();
    await eraseAttachmentFiles();
    expect(paths()).toEqual([]);
    song();
    jest.spyOn(Directory.prototype, "delete").mockImplementation(() => {
      throw new Error("denied");
    });
    await expect(eraseAttachmentFiles()).rejects.toThrow("2 files could not be deleted");
  });

  describe("deleting a chat", () => {
    it("deletes its own files, the ones written out again too, and nothing else", async () => {
      const kept = file("ImageManipulator/other.jpg");
      const pasted = `${APP}/tmp/pasted-1.jpg`;
      disk.set(pasted, BYTES);
      const id = await chatWith(file("ImageManipulator/a.jpg"), file("DocumentPicker/b.pdf"), pasted);
      const [first] = await attachments.listFiles(id);
      file(`restored-photos/${first?.id}.jpg`);
      await chatWith(kept);
      const unnamed = file("ImagePicker/just-picked.jpg");
      await remove(id);
      expect([...disk.keys()].sort()).toEqual([kept, unnamed].sort());
      expect(warn).not.toHaveBeenCalled();
    });

    it("deletes files an app update has moved since", async () => {
      const id = await chatWith(file("ImageManipulator/a.jpg"));
      moveContainer("file:///var/NEW");
      await remove(id);
      expect(paths()).toEqual([]);
    });

    it("keeps a file its branch still uses, until the branch goes too", async () => {
      const uri = file("ImageManipulator/shared.jpg");
      const source = await chatWith(uri);
      const [message] = await messages.listByChat(source);
      if (message === undefined) throw new Error("no message");
      const branch = await chats.fork(source, message.id, "Branch");
      await remove(source);
      expect(disk.has(uri)).toBe(true);
      await remove(branch);
      expect(disk.has(uri)).toBe(false);
    });

    it("keeps a file the other account on the phone uses", async () => {
      const uri = file("ImageManipulator/shared.jpg");
      account = "other";
      await chatWith(uri);
      account = "";
      await remove(await chatWith(uri));
      expect(disk.has(uri)).toBe(true);
    });

    it("keeps a file that is back in the composer", async () => {
      const [held, returned] = [file("ImageManipulator/held.jpg"), file("ImageManipulator/returned.jpg")];
      const id = await chatWith(held, returned);
      holdFiles("att-1", [held]);
      useComposerRestoreStore.getState().set({
        chatId: id, text: "Where?", attachments: [{ id: "att-2", filename: "a", uri: returned, sizeBytes: 3, status: "ready" }],
      });
      await remove(id);
      releaseFiles("att-1");
      expect([...disk.keys()]).toEqual([held, returned]);
    });

    it("keeps a file on its way to a branch, whose edit has not stored it yet", async () => {
      const uri = file("DocumentPicker/notes.txt");
      useBranchResumeStore.getState().set({
        chatId: asChatId("branch"), content: "reworded", attachments: [{ id: "att-3", filename: "notes.txt", uri, sizeBytes: 3, status: "ready" }],
      });
      await discardUnsent(attachments, [uri]);
      expect(disk.has(uri)).toBe(true);
      useBranchResumeStore.getState().take(asChatId("branch"));
      await discardUnsent(attachments, [uri]);
      expect(disk.has(uri)).toBe(false);
    });

    it("never touches a file outside the attachment folders", async () => {
      const outside = `${APP}/Documents/SQLite/quock.db`;
      disk.set(outside, BYTES);
      await remove(await chatWith(outside));
      expect(disk.has(outside)).toBe(true);
    });

    it("keeps every file when the chat could not be deleted", async () => {
      const uri = file("ImageManipulator/a.jpg");
      const id = await chatWith(uri);
      await expect(deleteWithFiles(attachments, id, () => Promise.reject(new Error("locked")))).rejects.toThrow("locked");
      expect(disk.has(uri)).toBe(true);
    });

    it("deletes the chat, keeps the files and says so in the log when it cannot tell which are in use", async () => {
      const uri = file("ImageManipulator/a.jpg");
      const id = await chatWith(uri);
      const listFiles = attachments.listFiles.bind(attachments);
      jest.spyOn(attachments, "listFiles").mockImplementation((chat) => (chat === undefined ? Promise.reject(new Error("locked")) : listFiles(chat)));
      await remove(id);
      expect(await chats.get(id)).toBeNull();
      expect(disk.has(uri)).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });

  describe("sweeping what is left", () => {
    it("empties the folders of every file no chat names, and touches nothing outside them", async () => {
      const outside = [`${APP}/Documents/SQLite/quock.db`, `${CACHE}/hub/model.safetensors`, `${CACHE}/loose.png`, `${APP}/tmp/other.jpg`];
      outside.forEach((uri) => disk.set(uri, BYTES));
      for (const path of ["ImagePicker/a.jpg", "ImageManipulator/b.jpg", "DocumentPicker/c.pdf", "restored-photos/99.jpg"]) file(path);
      disk.set(PAGE, BYTES);
      disk.set(`${APP}/tmp/pasted-1.jpg`, BYTES);
      disk.set(`${APP}/tmp/com.quock-Inbox/bill.pdf`, BYTES);
      expect(await sweepAttachmentFiles(attachments)).toBe(true);
      expect([...disk.keys()]).toEqual(outside);
    });

    it("keeps what a chat of any account, a branch or a draft uses, after an app update too", async () => {
      await chatWith(file("ImageManipulator/mine.jpg"));
      account = "other";
      const id = await chatWith(file("DocumentPicker/theirs.pdf"));
      account = "";
      const [row] = await attachments.listFiles(id);
      file(`restored-photos/${row?.id}.pdf`);
      moveContainer("file:///var/NEW");
      const draft = "file:///var/NEW/Library/Caches/ImagePicker/draft.jpg";
      disk.set(draft, BYTES);
      holdFiles("att-1", [draft]);
      const before = paths();
      await sweepAttachmentFiles(attachments);
      expect(paths()).toEqual(before);
      releaseFiles("att-1");
      await sweepAttachmentFiles(attachments);
      expect(paths()).toEqual(before.filter((path) => !path.endsWith("draft.jpg")));
    });

    it("waits for a pick or a resize under way, whose file nothing names yet", async () => {
      const uri = file("ImagePicker/arriving.jpg");
      let finish = (): void => undefined;
      void keepFilesWhile(
        new Promise<void>((resolve) => {
          finish = (): void => {
            holdFiles("att-1", [uri]);
            resolve();
          };
        }),
      );
      const sweep = sweepAttachmentFiles(attachments);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(disk.has(uri)).toBe(true);
      finish();
      await sweep;
      releaseFiles("att-1");
      expect(disk.has(uri)).toBe(true);
    });

    it("keeps a file picked, or a tile sent, while it reads the rows", async () => {
      const sent = file("ImageManipulator/sent.jpg");
      holdFiles("att-1", [sent]);
      jest.spyOn(attachments, "listFiles").mockImplementation(async () => {
        releaseFiles("att-1");
        file("ImagePicker/new.jpg");
        return [];
      });
      await sweepAttachmentFiles(attachments);
      expect(paths()).toEqual(["/Library/Caches/ImageManipulator/sent.jpg", "/Library/Caches/ImagePicker/new.jpg"]);
    });

    it("keeps a photo that reaches the composer while it reads the rows", async () => {
      const pasted = `${APP}/tmp/pasted-1.jpg`;
      disk.set(pasted, BYTES);
      jest.spyOn(attachments, "listFiles").mockImplementation(async () => {
        holdFiles("att-1", [pasted]);
        return [];
      });
      await sweepAttachmentFiles(attachments);
      releaseFiles("att-1");
      expect(disk.has(pasted)).toBe(true);
    });

    it("lets the app take a turn every 50 files", async () => {
      for (let i = 0; i < 120; i += 1) file(`ImagePicker/${i}.jpg`);
      const left: number[] = [];
      const turns = setInterval(() => left.push(disk.size), 0);
      await sweepAttachmentFiles(attachments);
      clearInterval(turns);
      expect(left).toEqual(expect.arrayContaining([70, 20]));
      expect(disk.size).toBe(0);
    });

    it("deletes nothing when the chats cannot be read", async () => {
      const uri = file("ImagePicker/a.jpg");
      jest.spyOn(attachments, "listFiles").mockRejectedValue(new Error("locked"));
      expect(await sweepAttachmentFiles(attachments)).toBe(false);
      expect(disk.has(uri)).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });
});
