import { useEffect, useState } from "react";
import { macShell, onMacShell, type MacSidebar } from "@/lib/mac/macShell";

// The window's own sidebar, which AppKit sizes, hides and lays over the page; null off the Mac and until it is read.
export function useMacSidebar(): MacSidebar | null {
  const [sidebar, setSidebar] = useState<MacSidebar | null>(null);
  useEffect(() => {
    let isCurrent = true;
    const stop = onMacShell("onSidebar", ({ width, inset, isVisible, isOverlay }) => {
      setSidebar({ width, inset, isVisible, isOverlay });
    });
    macShell
      .getSidebar()
      .then((found) => {
        if (isCurrent && found !== null) setSidebar(found);
      })
      .catch((err: unknown) => console.warn("[mac] the sidebar was not read:", err));
    return () => {
      isCurrent = false;
      stop();
    };
  }, []);
  return sidebar;
}
