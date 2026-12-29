// The one place that says where a sent photo can be drawn from. Its stored path is absolute and in the cache folder, so an
// app update (the folder moves) or iOS making room breaks it; the bytes in SQLite then write the file out again.

import { Directory, File, Paths } from "expo-file-system";
import type { AttachmentRepository } from "@/lib/db/attachmentRepository";
import type { DbAttachment } from "@/lib/db/types";
import { bytesToBase64 } from "@/lib/encoding/base64";
import { RESTORED_PHOTOS_DIR } from "@/modules/chat/constants";

const FILE_SCHEME = "file:";
const EXTENSION = /\.[a-z0-9]+$/i;

function bytesToDataUri(bytes: Uint8Array, mime: string | null): string {
  return `data:${mime ?? "image/jpeg"};base64,${bytesToBase64(bytes)}`;
}

// Named by row id, which SQLite never gives twice. The extension is the lost file's own: a resized photo is a JPEG
// whatever its row says.
function restoredFile(photo: DbAttachment): File {
  const extension = EXTENSION.exec(photo.uri ?? "")?.[0] ?? ".jpg";
  return new File(Paths.cache, RESTORED_PHOTOS_DIR, `${photo.id}${extension}`);
}

// Where the photo can be drawn from right now, or undefined when its file has to be restored. Reads no bytes.
export function findPhotoUri(photo: DbAttachment): string | undefined {
  // A row from before paths were stored carries its bytes.
  if (photo.uri === null) return bytesToDataUri(photo.data, photo.mimeType);
  if (!photo.uri.startsWith(FILE_SCHEME) || new File(photo.uri).exists) return photo.uri;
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
