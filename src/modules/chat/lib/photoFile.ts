// The one place that says where a sent photo can be drawn from. Its stored path is absolute, so an app update, which moves
// the app's folder, breaks it; a file iOS removed to make room is written out again from the bytes in SQLite.

import { Directory, File, Paths } from "expo-file-system";
import type { AttachmentRepository } from "@/lib/db/attachmentRepository";
import type { DbAttachment } from "@/lib/db/types";
import { bytesToBase64 } from "@/lib/encoding/base64";
import { RESTORED_PHOTOS_DIR } from "@/modules/chat/constants";

const FILE_SCHEME = "file:";
const IOS_CACHE = "/Library/Caches";
const IN_IOS_APP = /\/(?:Library\/Caches|tmp)\/.+$/;
const EXTENSION = /\.[a-z0-9]+$/i;

function bytesToDataUri(bytes: Uint8Array, mime: string | null): string {
  return `data:${mime ?? "image/jpeg"};base64,${bytesToBase64(bytes)}`;
}

// The app's own folder on iOS, which every update renames; null on Android, where it never moves.
export function iosAppUri(): string | null {
  const { uri } = Paths.cache;
  const end = uri.indexOf(IOS_CACHE);
  return end === -1 ? null : uri.slice(0, end);
}

// The file a stored path names, looked for where the app's folder is now.
export function storedFile(uri: string): File {
  const app = iosAppUri();
  const inside = IN_IOS_APP.exec(uri)?.[0];
  return new File(app === null || inside === undefined ? uri : `${app}${inside}`);
}

// Named by row id, which SQLite never gives twice. The extension is the lost file's own: a resized photo is a JPEG
// whatever its row says.
export function restoredFile(photo: Pick<DbAttachment, "id" | "uri">): File {
  const extension = EXTENSION.exec(photo.uri ?? "")?.[0] ?? ".jpg";
  return new File(Paths.cache, RESTORED_PHOTOS_DIR, `${photo.id}${extension}`);
}

// Where the photo can be drawn from right now, or undefined when its file has to be restored. Reads no bytes.
export function findPhotoUri(photo: DbAttachment): string | undefined {
  // A row from before paths were stored carries its bytes.
  if (photo.uri === null) return bytesToDataUri(photo.data, photo.mimeType);
  if (!photo.uri.startsWith(FILE_SCHEME)) return photo.uri;
  const stored = storedFile(photo.uri);
  if (stored.exists) return stored.uri;
  const restored = restoredFile(photo);
  return restored.exists ? restored.uri : undefined;
}

export async function restorePhoto(
  photo: DbAttachment,
  attachments: Pick<AttachmentRepository, "getData">,
): Promise<string> {
  const data = await attachments.getData(photo.id);
  if (data === null) throw new Error("photoFile: the photo is no longer stored");
  try {
    const file = restoredFile(photo);
    if (file.exists) return file.uri;
    new Directory(Paths.cache, RESTORED_PHOTOS_DIR).create({ intermediates: true, idempotent: true });
    // Moved into place only once whole, so an app closed halfway never leaves half a photo under the final name.
    const partial = new File(Paths.cache, RESTORED_PHOTOS_DIR, `${photo.id}.partial`);
    partial.write(data);
    partial.move(file);
    return restoredFile(photo).uri;
  } catch (err) {
    // A full disk is also what empties the cache: the photo is then drawn from memory.
    console.warn("photoFile: could not write the photo out again", err);
    return bytesToDataUri(data, photo.mimeType);
  }
}
