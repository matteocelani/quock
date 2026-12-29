// The files behind attachments. The pickers and the resizer copy every pick into the app's cache and never clean up, so
// this deletes them with their chat: only in those folders, and only a file that no row, draft or work under way still uses.

import { Image } from "expo-image";
import { Directory, File, Paths } from "expo-file-system";
import type { AttachmentRepository } from "@/lib/db/attachmentRepository";
import type { ChatId } from "@/lib/types/ids";
import { ATTACHMENT_FILE_DIRS } from "@/modules/chat/constants";
import { iosAppUri, restoredFile, storedFile } from "@/modules/chat/lib/photoFile";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";

type Attachments = Pick<AttachmentRepository, "listFiles">;

// modules/composer-intake names a pasted or dropped photo this way, in the app's tmp folder.
const PASTED = /^pasted-\d+\./;
// react-native-pdf-page-image leaves a page it drew loose in the cache when the app dies before closing the document.
const PDF_PAGE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\d*\.png$/i;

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
  return uri.slice(uri.lastIndexOf("/") + 1);
}

// Files are told apart by name without extension, a UUID or a row's id: the same whatever the app's folder is called now.
function keyOf(uri: string): string {
  return nameOf(uri).split(".")[0] ?? uri;
}

function isAttachmentFile(uri: string): boolean {
  const folder = uri.split("/").at(-2) ?? "";
  return uri.startsWith("file:") && (ATTACHMENT_FILE_DIRS.includes(folder) || PASTED.test(nameOf(uri)));
}

function draftKeys(): string[] {
  const returned = useComposerRestoreStore.getState().pending?.attachments ?? [];
  return [...[...heldUris.values()].flat(), ...returned.map(({ uri }) => uri)].map(keyOf);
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

function deleteUnused(files: readonly File[], inUse: ReadonlySet<string>): void {
  for (const file of files) {
    if (inUse.has(keyOf(file.uri))) continue;
    try {
      if (file.exists) file.delete();
    } catch (err) {
      console.warn("attachmentFiles: could not delete a file", err);
    }
  }
}

// expo-image keeps its own copy of every photo it drew; the ones still in a chat are drawn from their files again.
function forgetDrawnPhotos(): void {
  Image.clearDiskCache().catch((err: unknown) => console.warn("attachmentFiles: could not empty the image cache", err));
}

function filesIn(folder: Directory): File[] {
  return folder.exists ? folder.list().filter((entry) => entry instanceof File) : [];
}

function listAttachmentFiles(): File[] {
  const app = iosAppUri();
  return [
    ...ATTACHMENT_FILE_DIRS.flatMap((name) => filesIn(new Directory(Paths.cache, name))),
    ...filesIn(Paths.cache).filter(({ uri }) => PDF_PAGE.test(nameOf(uri))),
    ...(app === null ? [] : filesIn(new Directory(`${app}/tmp`)).filter(({ uri }) => PASTED.test(nameOf(uri)))),
  ];
}

// Deletes one chat, then the files only it used. The rows go first, so files are never lost to a chat that stayed.
export async function deleteChatWithFiles(attachments: Attachments, chatId: ChatId, deleteChat: () => Promise<void>): Promise<void> {
  const files = await attachments.listFiles(chatId).catch((err: unknown) => {
    console.warn("attachmentFiles: could not list the chat's files", err);
    return [];
  });
  await deleteChat();
  if (files.length === 0) return;
  try {
    const own = files.flatMap((file) => [
      ...(file.uri !== null && isAttachmentFile(file.uri) ? [storedFile(file.uri)] : []),
      restoredFile(file),
    ]);
    deleteUnused(own, await keysInUse(attachments));
    forgetDrawnPhotos();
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
    deleteUnused(files, await keysInUse(attachments));
    forgetDrawnPhotos();
    return true;
  } catch (err) {
    console.warn("attachmentFiles: could not sweep the leftover files", err);
    return false;
  }
}
