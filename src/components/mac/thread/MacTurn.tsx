// One row of the Mac's thread: it reports the pointer for its whole exchange, tells its actions when to show, and holds
// the menu a right click on the reply opens.

import React, { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { ReplyMenuContext, type ReplyMenu } from "@/components/chat/ReplyMenuContext";
import { useMacThread } from "@/components/mac/thread/MacThread";
import { MacControl } from "@/lib/mac/MacControl";
import type { MessageId } from "@/lib/types/ids";

export interface MacTurnState {
  // The actions of the exchange are up: the pointer is on either half of it.
  isHovered: boolean;
  // The chat's last row, whose reply keeps its actions in sight.
  isLast: boolean;
  isScreenReaderOn: boolean;
  setMenu: (menu: ReplyMenu | null) => void;
}

// Outside a thread (a preview, a test) a row is at rest and offers no menu.
export const MacTurnContext = createContext<MacTurnState>({
  isHovered: false,
  isLast: false,
  isScreenReaderOn: false,
  setMenu: () => {},
});

// A reply gives its row the menu, which the row lends to the text views inside it.
export function useReplyMenu(menu: ReplyMenu | null): void {
  const { setMenu } = useContext(MacTurnContext);
  // Before the first paint, so the text views are not built once without the menu and once with it.
  useLayoutEffect(() => {
    setMenu(menu);
    return (): void => setMenu(null);
  }, [menu, setMenu]);
}

export interface MacTurnProps {
  exchangeId: MessageId | null;
  isLast: boolean;
  children: React.ReactNode;
}

// design: 20-conversation.mac.html#Mac · Conversation · hover
export function MacTurn({ exchangeId, isLast, children }: MacTurnProps): React.ReactElement {
  const { hoveredId, isScreenReaderOn, onHover } = useMacThread();
  const [menu, setMenu] = useState<ReplyMenu | null>(null);
  const isHovered = hoveredId !== null && hoveredId === exchangeId;
  const state = useMemo(
    () => ({ isHovered, isLast, isScreenReaderOn, setMenu }),
    [isHovered, isLast, isScreenReaderOn],
  );
  const handleHover = useCallback((next: boolean): void => onHover(exchangeId, next), [exchangeId, onHover]);
  return (
    <MacTurnContext.Provider value={state}>
      <ReplyMenuContext.Provider value={menu}>
        <MacControl
          onHoverChange={handleHover}
          {...(menu !== null ? { contextMenu: menu.items, onItemPress: menu.onItemPress } : {})}
        >
          <View>{children}</View>
        </MacControl>
      </ReplyMenuContext.Provider>
    </MacTurnContext.Provider>
  );
}
