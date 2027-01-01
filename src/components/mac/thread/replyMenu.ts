// The right-click menu of a reply, and which item runs what.

import type { ReplyMenu, ReplyMenuItem } from "@/components/chat/ReplyMenuContext";

export interface ReplyMenuHandlers {
  copy: () => void;
  // Missing where the reply cannot do it.
  retry?: () => void;
  branch?: () => void;
  share: () => void;
}

const TITLES: Record<keyof ReplyMenuHandlers, string> = { copy: "Copy", retry: "Retry", branch: "Branch", share: "Share…" };
const ORDER = ["copy", "retry", "branch", "share"] as const;

// While a reply of the chat is being written only Copy works, as in the line of actions.
export function replyMenu(handlers: ReplyMenuHandlers, isBusy: boolean): ReplyMenu {
  const items = ORDER.flatMap((id): ReplyMenuItem[] =>
    handlers[id] === undefined ? [] : [{ id, title: TITLES[id], isDisabled: isBusy && id !== "copy" }],
  );
  return {
    items,
    onItemPress: (pressed): void => {
      const id = ORDER.find((known) => known === pressed);
      if (id !== undefined) handlers[id]?.();
    },
  };
}
