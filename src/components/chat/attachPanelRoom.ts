// How tall the + panel may grow: a tall composer (an edit, its files, the keyboard) leaves it little, and what ran under
// the header could not be read or reached.

import { createContext, useContext } from "react";

export interface AttachPanelRoomInput {
  windowHeight: number;
  // Where the header's controls end.
  headerBottom: number;
  // Everything from the panel's foot to the window's bottom edge.
  below: number;
  // Kept free between the panel and the header.
  gap: number;
}

export function attachPanelRoom({ windowHeight, headerBottom, below, gap }: AttachPanelRoomInput): number {
  return Math.max(0, windowHeight - headerBottom - below - gap);
}

const AttachPanelRoomContext = createContext<number>(Number.POSITIVE_INFINITY);
export const AttachPanelRoomProvider = AttachPanelRoomContext.Provider;

// Unbounded where nothing measures the room, as in a preview.
export function useAttachPanelRoom(): number {
  return useContext(AttachPanelRoomContext);
}
