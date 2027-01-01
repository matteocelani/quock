import { useEffect, useState } from "react";
import { macShell, onMacShell, type MacAccent } from "@/lib/mac/macShell";

// The accent colour chosen in System Settings, followed while the app runs; null off the Mac and until it is read.
export function useMacAccent(): MacAccent | null {
  const [accent, setAccent] = useState<MacAccent | null>(null);
  useEffect(() => {
    let isCurrent = true;
    macShell
      .accentColors()
      .then((colors) => {
        if (isCurrent) setAccent(colors);
      })
      .catch((err: unknown) => console.warn("[mac] the accent colour did not load:", err));
    const stop = onMacShell("onAccent", ({ colors }) => setAccent(colors));
    return () => {
      isCurrent = false;
      stop();
    };
  }, []);
  return accent;
}
