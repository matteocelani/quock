// When a sent message is long enough to be folded behind "Show more" in the thread.

import { USER_MESSAGE_COLLAPSE_CHARS, USER_MESSAGE_COLLAPSE_LINES } from "@/modules/chat/constants";

export function shouldCollapseUserMessage(content: string): boolean {
  if (content.length > USER_MESSAGE_COLLAPSE_CHARS) return true;
  return content.split("\n").length > USER_MESSAGE_COLLAPSE_LINES;
}
