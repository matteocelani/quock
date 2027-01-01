// What the menu of a sent photo does with its file: on the clipboard as a picture, or in the system's save panel.

import * as Clipboard from "expo-clipboard";
import { Directory, File, Paths } from "expo-file-system";
import { macShell } from "@/lib/mac/macShell";
import { shareItems } from "@/lib/mac/shareItems";
import { PHOTO_EXPORT_DIR } from "@/modules/chat/constants";
import { fileLabel } from "@/modules/chat/lib/attachmentLabel";

const DATA_URI = /^data:[^,]*;base64,/;
const EXTENSION = /\.[a-z0-9]+$/i;

function base64Of(uri: string): Promise<string> {
  const head = DATA_URI.exec(uri)?.[0];
  return head === undefined ? new File(uri).base64() : Promise.resolve(uri.slice(head.length));
}

export async function copyPhoto(uri: string): Promise<void> {
  await Clipboard.setImageAsync(await base64Of(uri));
}

// The panel and the share menu name the file after the one they are given, so the photo is first copied under the name it
// was sent with. The folder holds one copy at a time, and a resized photo keeps the extension of what it now is.
async function namedCopy(uri: string, filename: string): Promise<File> {
  const folder = new Directory(Paths.cache, PHOTO_EXPORT_DIR);
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true, idempotent: true });
  const extension = EXTENSION.exec(uri)?.[0] ?? EXTENSION.exec(filename)?.[0] ?? ".jpg";
  const name = fileLabel(filename, 0).title.replace(/[/:]/g, "-");
  const copy = new File(folder, `${name}${extension}`);
  copy.write(await base64Of(uri), { encoding: "base64" });
  return copy;
}

export async function savePhoto(uri: string, filename: string): Promise<void> {
  macShell.exportFile((await namedCopy(uri, filename)).uri);
}

export async function sharePhoto(uri: string, filename: string): Promise<void> {
  await shareItems({ url: (await namedCopy(uri, filename)).uri });
}
