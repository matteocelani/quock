// The files behind attachments. The pickers and the resizer copy every pick into the app's cache and never clean up, so
// this deletes them with their chat: only in those folders, and only a file that no row, draft or work under way still uses.

import { Directory, File, Paths } from "expo-file-system";
import type { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { isMac } from "@/lib/device/idiom";
import type { ChatId } from "@/lib/types/ids";
import { ATTACHMENT_FILE_DIRS, FILES_PER_TURN } from "@/modules/chat/constants";
import { iosAppUri, restoredFile, storedFile } from "@/modules/chat/lib/photoFile";
import { useBranchResumeStore } from "@/modules/chat/stores/branchResume.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";

type Attachments = Pick<AttachmentRepository, "listFiles">;
// A GarageBand song, an .rtfd or an old Pages file is picked as one document and is a folder on disk.
type Entry = File | Directory;

// modules/composer-intake names a pasted or dropped photo this way, in the app's tmp folder.
const PASTED = /^pasted-\d+\./;
// react-native-pdf-page-image leaves a page it drew loose in the cache when the app dies before closing the document.
const PDF_PAGE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\d*\.png$/i;

// iOS gives each document picked to the app as a copy in this folder of tmp; expo-document-picker copies it again and leaves it.
const PICKER_INBOX = /-Inbox\/?$/;

const heldUris = new Map<string, readonly string[]>();
const openWork = new Set<Promise<unknown>>();

// Files in use that no row names yet: a tile in the composer, the drawn pages of a scan. A new call replaces the owner's list.
export function holdFiles(owner: string, uris: readonly string[]): void {
  heldUris.set(owner, uris);
}

export function releaseFiles(owner: string): void {
  heldUris.delete(owner);
}

// A pick or a resize writes its file before anyone can name it, so nothing is swept until such work has ended.
export function keepFilesWhile<T>(work: Promise<T>): Promise<T> {
  openWork.add(work);
  const end = (): void => {
    openWork.delete(work);
  };
  work.then(end, end);
  return work;
}

function nameOf(uri: string): string {
  // A folder's address ends in a slash.
  return uri.replace(/\/$/, "").split("/").at(-1) ?? uri;
}

// Files are told apart by name without extension, a UUID or a row's id: the same whatever the app's folder is called now.
function keyOf(uri: string): string {
  return nameOf(uri).split(".")[0] ?? uri;
}

function isAttachmentFile(uri: string): boolean {
  const folder = uri.split("/").at(-2) ?? "";
  // A Mac's own folders can have these names too, and a dropped folder arrives by its real address.
  if (isMac() && !uri.startsWith(`${iosAppUri() ?? ""}/`)) return false;
  return uri.startsWith("file:") && (ATTACHMENT_FILE_DIRS.includes(folder) || PASTED.test(nameOf(uri)));
}

function draftKeys(): string[] {
  const returned = useComposerRestoreStore.getState().pending?.attachments ?? [];
  const branching = useBranchResumeStore.getState().pending?.attachments ?? [];
  return [...[...heldUris.values()].flat(), ...[...returned, ...branching].map(({ uri }) => uri)].map(keyOf);
}

// Every account's rows count: a branch shares its source's files, and so does a chat of the other account on this phone.
async function keysInUse(attachments: Attachments): Promise<ReadonlySet<string>> {
  // Read on both sides of the wait: a tile sent meanwhile leaves the composer for a row this query may have missed.
  const before = draftKeys();
  const rows = await attachments.listFiles();
  return new Set([
    ...rows.flatMap(({ id, uri }) => (uri === null ? [String(id)] : [String(id), keyOf(uri)])),
    ...before,
    ...draftKeys(),
  ]);
}

async function deleteUnused(files: readonly Entry[], inUse: ReadonlySet<string>): Promise<void> {
  const unused = files.filter(({ uri }) => !inUse.has(keyOf(uri)));
  for (const [index, file] of unused.entries()) {
    // Hundreds at once would hold up a tap. Nothing can start using a file on this list while it waits.
    if (index > 0 && index % FILES_PER_TURN === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    try {
      if (file.exists) file.delete();
    } catch (err) {
      console.warn("attachmentFiles: could not delete a file", err);
    }
  }
}

// Once a photo is resized or re-encoded its row names the copy alone, so deleting the chat would leave the pick behind.
export function discardPicked(uri: string): void {
  if (!isAttachmentFile(uri) || draftKeys().includes(keyOf(uri))) return;
  try {
    const picked = new File(uri);
    if (picked.exists) picked.delete();
  } catch (err) {
    console.warn("attachmentFiles: could not delete a picked file", err);
  }
}

// Files taken out of a draft, or left in the draft of a chat that is gone. A send may be giving one a row meanwhile, and a
// branch may share it, so this waits for such work and asks the rows.
export async function discardUnsent(attachments: Attachments, uris: readonly string[]): Promise<void> {
  const own = uris.filter(isAttachmentFile);
  if (own.length === 0) return;
  try {
    while (openWork.size > 0) await Promise.allSettled([...openWork]);
    await deleteUnused(own.map((uri) => new File(uri)), await keysInUse(attachments));
  } catch (err) {
    console.warn("attachmentFiles: could not delete what a draft left", err);
  }
}

function entriesIn(folder: Directory): Entry[] {
  return folder.exists ? folder.list() : [];
}

function filesIn(folder: Directory): File[] {
  return entriesIn(folder).filter((entry) => entry instanceof File);
}

function listInboxFiles(): Entry[] {
  const app = iosAppUri();
  if (app === null) return [];
  return entriesIn(new Directory(`${app}/tmp`)).flatMap((entry) =>
    entry instanceof Directory && PICKER_INBOX.test(entry.uri) ? entriesIn(entry) : [],
  );
}

// Once the document picker has answered, its files are copies of their own and these are of no use to anyone.
export function discardPickerInbox(): void {
  try {
    for (const file of listInboxFiles()) file.delete();
  } catch (err) {
    console.warn("attachmentFiles: could not empty the document picker's inbox", err);
  }
}

function listAttachmentFiles(): Entry[] {
  const app = iosAppUri();
  return [
    ...listInboxFiles(),
    ...ATTACHMENT_FILE_DIRS.flatMap((name) => entriesIn(new Directory(Paths.cache, name))),
    ...filesIn(Paths.cache).filter(({ uri }) => PDF_PAGE.test(nameOf(uri))),
    ...(app === null ? [] : filesIn(new Directory(`${app}/tmp`)).filter(({ uri }) => PASTED.test(nameOf(uri)))),
  ];
}

// Deletes a chat or some of its turns, then the files only they used. The rows go first, so no file is lost to one that stayed.
export async function deleteWithFiles(attachments: Attachments, chatId: ChatId, deleteRows: () => Promise<void>): Promise<void> {
  const files = await attachments.listFiles(chatId).catch((err: unknown) => {
    console.warn("attachmentFiles: could not list the chat's files", err);
    return [];
  });
  await deleteRows();
  if (files.length === 0) return;
  try {
    const own = files.flatMap((file) => [
      ...(file.uri !== null && isAttachmentFile(file.uri) ? [storedFile(file.uri)] : []),
      restoredFile(file),
    ]);
    await deleteUnused(own, await keysInUse(attachments));
  } catch (err) {
    console.warn("attachmentFiles: could not delete the chat's files", err);
  }
}

// Deletes every file nothing uses any more, whatever chat it came from. False when it could not look.
export async function sweepAttachmentFiles(attachments: Attachments): Promise<boolean> {
  try {
    while (openWork.size > 0) await Promise.allSettled([...openWork]);
    // Listed before the wait inside keysInUse: a file picked from here on is not on the list.
    const files = listAttachmentFiles();
    await deleteUnused(files, await keysInUse(attachments));
    return true;
  } catch (err) {
    console.warn("attachmentFiles: could not sweep the leftover files", err);
    return false;
  }
}

// Delete All Data: every file goes, an unsent draft's too, since no chat is left and the composer goes with the account.
export async function eraseAttachmentFiles(): Promise<void> {
  await deleteUnused(listAttachmentFiles(), new Set());
  const left = listAttachmentFiles().length;
  if (left > 0) throw new Error(`attachmentFiles: ${left} files could not be deleted`);
}
