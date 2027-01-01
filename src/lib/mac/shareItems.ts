// The system's share sheet; on the Mac, its menu at the click that asked for it.

import { Share } from "react-native";
import { macShell } from "@/lib/mac/macShell";

export type SharedItems = { message: string; url?: string } | { url: string };

export async function shareItems(items: SharedItems): Promise<void> {
  const text = "message" in items ? items.message : null;
  const url = items.url ?? null;
  // A link shared with itself as its text would go out twice.
  if (macShell.share(text === url ? null : text, url)) return;
  await Share.share(items);
}
