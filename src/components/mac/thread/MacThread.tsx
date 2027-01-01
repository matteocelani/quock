// What the Mac's thread shares between its rows: the exchange under the pointer, the reading size, whether VoiceOver is
// on, and what the page around it does for a notice's buttons.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { THREAD_KEYS, type ThreadKeysOptions, useThreadKeys } from "@/components/mac/thread/useThreadKeys";
import { macWindow } from "@/lib/design/tokens/components/mac";
import { ReadingScaleContext } from "@/lib/device/readingScale";
import { MacKeys } from "@/lib/mac/MacKeys";
import { useMacTextScale } from "@/lib/stores/macPrefs.store";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import type { MessageId } from "@/lib/types/ids";

// A button whose handler is missing is not drawn.
export interface MacThreadActions {
  // Starts the Ollama app, or brings it forward.
  onOpenOllama?: () => void;
  // Opens the model menu of this chat; "local" on the models of this Mac.
  onChooseModel?: (where: "any" | "local") => void;
}

interface MacThreadState {
  hoveredId: MessageId | null;
  isScreenReaderOn: boolean;
  onHover: (id: MessageId | null, isHovered: boolean) => void;
}

const MacThreadContext = createContext<MacThreadState | null>(null);
const MacThreadActionsContext = createContext<MacThreadActions>({});

export function useMacThread(): MacThreadState {
  const state = useContext(MacThreadContext);
  if (state === null) throw new Error("useMacThread must be used inside MacThread");
  return state;
}

export function useMacThreadActions(): MacThreadActions {
  return useContext(MacThreadActionsContext);
}

// Shows at once and leaves after a moment, as useMacHover does, but one exchange at a time over the whole thread.
function useHoveredExchange(): Pick<MacThreadState, "hoveredId" | "onHover"> {
  const [hoveredId, setHoveredId] = useState<MessageId | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => (): void => clearTimeout(timer.current), []);
  const overRef = useRef<MessageId | null>(null);
  const onHover = useCallback((id: MessageId | null, isHovered: boolean): void => {
    // The row being left can report after the one being entered, whose hover must stand.
    if (!isHovered && overRef.current !== id) return;
    clearTimeout(timer.current);
    overRef.current = isHovered ? id : null;
    if (isHovered) setHoveredId(id);
    else timer.current = setTimeout(() => setHoveredId(null), macWindow.hoverOutMs);
  }, []);
  return { hoveredId, onHover };
}

function useIsScreenReaderOn(): boolean {
  const [isOn, setIsOn] = useState<boolean>(false);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled()
      .then(setIsOn)
      .catch((err: unknown) => console.warn("MacThread: could not read VoiceOver's state", err));
    const subscription = AccessibilityInfo.addEventListener("screenReaderChanged", setIsOn);
    return (): void => subscription.remove();
  }, []);
  return isOn;
}

export interface MacThreadProps {
  actions?: MacThreadActions;
  // What the keys move; absent where nothing scrolls.
  keys?: ThreadKeysOptions | undefined;
  children: React.ReactNode;
}

const NO_ACTIONS: MacThreadActions = {};
const FILL = { flex: 1 } as const;

// design: 20-conversation.mac.html#Mac · Conversation · large text
export function MacThread({ actions = NO_ACTIONS, keys, children }: MacThreadProps): React.ReactElement {
  const { hoveredId, onHover } = useHoveredExchange();
  const isScreenReaderOn = useIsScreenReaderOn();
  const handleKey = useThreadKeys(keys);
  const typeInComposer = useMacWindowStore((s) => s.typeInComposer);
  const state = useMemo(() => ({ hoveredId, isScreenReaderOn, onHover }), [hoveredId, isScreenReaderOn, onHover]);
  return (
    <ReadingScaleContext.Provider value={useMacTextScale()}>
      <MacThreadActionsContext.Provider value={actions}>
        <MacThreadContext.Provider value={state}>
          <MacKeys keys={THREAD_KEYS} onKey={handleKey} onType={typeInComposer} style={FILL}>
            {children}
          </MacKeys>
        </MacThreadContext.Provider>
      </MacThreadActionsContext.Provider>
    </ReadingScaleContext.Provider>
  );
}
