// Size class of the window: tracks the live window, so a Mac resize or an iPad rotation re-lays out.

import { useWindowDimensions } from "react-native";
import { isRegularWidth, isSidebarTiled } from "@/lib/design/layout";

export interface Layout {
  width: number;
  height: number;
  isRegular: boolean;
  isSidebarTiled: boolean;
}

export function useLayout(): Layout {
  const { width, height } = useWindowDimensions();
  return {
    width,
    height,
    isRegular: isRegularWidth(width),
    isSidebarTiled: isSidebarTiled(width, height),
  };
}
