// Image upload helpers: the heavy decode/resize/re-encode + native byte read are kept OFF the attach path (chips
// paint instantly) and run lazily at send time via materializeImageAttachment, so a mid-attach remove never waits.

import { File } from "expo-file-system";
import {
  ImageManipulator,
  manipulateAsync,
  SaveFormat,
  type ActionResize,
} from "expo-image-manipulator";
import type { UiAttachment } from "@/modules/chat/types";
import { isImageMime } from "@/modules/chat/lib/documentText";
import {
  IMAGE_MAX_UPLOAD_DIMENSION,
  IMAGE_UPLOAD_COMPRESS,
} from "@/modules/chat/constants";

// Enough of a file to tell its format; the last of these bytes is a PNG's color type.
const HEAD_BYTES = 26;
const PNG_COLOR_TYPE_AT = 25;
// Gray and RGB: the two PNG color types that carry neither an alpha channel nor a palette.
const OPAQUE_PNG_COLOR_TYPES: readonly (number | undefined)[] = [0, 2];

interface ImageFormat {
  // Null for what the gateway may not read (HEIC, TIFF, AVIF, GIF, WebP): it goes out re-encoded.
  mimeType: string | null;
  // What it is re-encoded to. JPEG would turn a transparent background black.
  target: SaveFormat.JPEG | SaveFormat.PNG;
}

// A temp file that has served its purpose. Failing to delete it costs cache space, never the send.
export async function deleteFileQuietly(uri: string): Promise<void> {
  try {
    new File(uri).delete();
  } catch (err) {
    console.warn("imageUpload: could not delete a temporary file", err);
  }
}

// Read file bytes NATIVELY via expo-file-system's File.bytes() to keep large multi-MB reads off the JS thread.
export async function readUriAsBytes(uri: string): Promise<Uint8Array> {
  return new File(uri).bytes();
}

// Long-edge resize to IMAGE_MAX_UPLOAD_DIMENSION, or no op at all when the image already fits (never upscale). Pure and
// separate from the native call so the sizing rule is testable, and so a caller can re-encode without resizing.
export function resizeOpsFor(width: number, height: number): ActionResize[] {
  if (Math.max(width, height) <= IMAGE_MAX_UPLOAD_DIMENSION) return [];
  const resize =
    width >= height
      ? { width: IMAGE_MAX_UPLOAD_DIMENSION }
      : { height: IMAGE_MAX_UPLOAD_DIMENSION };
  return [{ resize }];
}

// Read from the bytes, as the gateway does: a name or a MIME type can be wrong.
function readFormat(uri: string): ImageFormat {
  const handle = new File(uri).open();
  let head: Uint8Array;
  try {
    head = handle.readBytes(HEAD_BYTES);
  } finally {
    handle.close();
  }
  const text = String.fromCharCode(...head);
  if (text.startsWith("\xff\xd8\xff")) return { mimeType: "image/jpeg", target: SaveFormat.JPEG };
  if (text.startsWith("\x89PNG")) {
    const isOpaque = OPAQUE_PNG_COLOR_TYPES.includes(head[PNG_COLOR_TYPE_AT]);
    return { mimeType: "image/png", target: isOpaque ? SaveFormat.JPEG : SaveFormat.PNG };
  }
  const canBeTransparent = text.startsWith("GIF8") || /^RIFF[^]{4}WEBPVP8[LX]/.test(text);
  return { mimeType: null, target: canBeTransparent ? SaveFormat.PNG : SaveFormat.JPEG };
}

// The document picker gives no size, so the image is decoded for it. Nothing is written.
async function measureImage(uri: string): Promise<{ width: number; height: number }> {
  const context = ImageManipulator.manipulate(uri);
  try {
    const image = await context.renderAsync();
    const { width, height } = image;
    image.release();
    return { width, height };
  } finally {
    context.release();
  }
}

// Shrink an oversized image to IMAGE_MAX_UPLOAD_DIMENSION on its long edge before upload (full-resolution images stall the
// cloud vision model) and re-encode what is neither JPEG nor PNG. A small JPEG or PNG keeps its own bytes.
async function fitForUpload(att: UiAttachment): Promise<{ uri: string; mimeType: string }> {
  const { mimeType, target } = readFormat(att.uri);
  try {
    const { originalWidth, originalHeight } = att;
    const { width, height } =
      originalWidth && originalHeight ? { width: originalWidth, height: originalHeight } : await measureImage(att.uri);
    const ops = resizeOpsFor(width, height);
    if (ops.length === 0 && mimeType !== null) return { uri: att.uri, mimeType };
    const { uri } = await manipulateAsync(att.uri, ops, { compress: IMAGE_UPLOAD_COMPRESS, format: target });
    return { uri, mimeType: `image/${target}` };
  } catch (err) {
    if (mimeType === null) throw err;
    // iOS cannot redraw a CMYK JPEG, which the gateway may still read.
    console.warn("imageUpload: could not resize an image, sending it whole", err);
    return { uri: att.uri, mimeType };
  }
}

// Re-encode to JPEG unconditionally, resizing only if oversized. For a source that is NOT already JPEG (a rendered PDF
// page is PNG on both platforms), the pass-through above would leave PNG bytes under an image/jpeg label.
export async function toJpegUri(
  uri: string,
  width: number,
  height: number,
): Promise<string> {
  const result = await manipulateAsync(uri, resizeOpsFor(width, height), {
    compress: IMAGE_UPLOAD_COMPRESS,
    format: SaveFormat.JPEG,
  });
  return result.uri;
}

// Produce the upload bytes at send time for an optimistically-attached image (data still undefined): run the
// deferred resize, re-encode and native byte read now. Non-images and already-materialized attachments pass through untouched.
export async function materializeImageAttachment(
  att: UiAttachment,
): Promise<UiAttachment> {
  if (att.data !== undefined || !isImageMime(att.mimeType)) return att;
  const { uri, mimeType } = await fitForUpload(att);
  const data = await readUriAsBytes(uri);
  return { ...att, uri, data, mimeType, sizeBytes: data.byteLength };
}
