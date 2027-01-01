// Follows which of Quock's windows are open and which the person is in, as the system tells it; mounted once, at the app root.

import { useEffect } from "react";
import { macShell, onMacShell, type MacWindows } from "@/lib/mac/macShell";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

function take({ front, open }: MacWindows): void {
  const { setFrontWindow, setOpenWindows } = useMacWindowStore.getState();
  setOpenWindows(open);
  setFrontWindow(front);
}

export function useMacFrontWindow(): void {
  useEffect(() => {
    // Windows the system brought back may have been up before this listened. Anything heard since is newer than the read.
    let isReadWanted = true;
    const stop = onMacShell("onWindow", (windows) => {
      isReadWanted = false;
      take(windows);
    });
    macShell
      .getWindows()
      .then((found) => {
        if (isReadWanted && found !== null) take(found);
      })
      .catch((err: unknown) => console.warn("[mac] the windows were not read:", err));
    return () => {
      isReadWanted = false;
      stop();
    };
  }, []);
}
