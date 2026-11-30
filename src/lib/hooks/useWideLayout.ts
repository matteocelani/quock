// Tablet and desktop layout switch: from this window width up, the chats list stays beside the conversation.
// The width and the column sizes live in the design tokens.

import { useWindowDimensions } from "react-native";
import { componentLayout } from "@/lib/design/tokens";

export function useWideLayout(): boolean {
  const { width } = useWindowDimensions();
  return width >= componentLayout.wide.minWidth;
}
