// The menu a right click on a reply opens, for the parts of it that draw their own menu over the row's: the native text
// view answers the click before the row does. Null off the Mac, where a reply has no such menu.

import { createContext } from "react";
import type { MacMenuItem } from "@/lib/mac/types";

export interface ReplyMenu {
  items: readonly ReplyMenuItem[];
  onItemPress: (id: string) => void;
}

export type ReplyMenuItem = MacMenuItem & { id: string; title: string };

export const ReplyMenuContext = createContext<ReplyMenu | null>(null);
