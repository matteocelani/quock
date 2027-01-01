// Follows which of Quock's windows are open and which the person is in, as the system tells it; mounted once, at the app root.

import { useEffect } from "react";
import { onMacShell } from "@/lib/mac/macShell";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

export function useMacFrontWindow(): void {
  useEffect(
    () =>
      onMacShell("onWindow", ({ front, open }) => {
        const { setFrontWindow, setOpenWindows } = useMacWindowStore.getState();
        setOpenWindows(open);
        setFrontWindow(front);
      }),
    [],
  );
}
