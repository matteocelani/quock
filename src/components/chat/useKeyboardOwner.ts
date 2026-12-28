// Whether the keyboard on screen is the composer's own, so the composer lifts only for its field.

import { useCallback, useEffect, useRef, useState } from "react";

export interface KeyboardOwner {
  isOwner: boolean;
  noteFocus: (isFocused: boolean) => void;
}

export function useKeyboardOwner(isKeyboardVisible: boolean): KeyboardOwner {
  const [isOwner, setIsOwner] = useState<boolean>(false);
  const isFocusedRef = useRef<boolean>(false);
  const isVisibleRef = useRef<boolean>(isKeyboardVisible);
  isVisibleRef.current = isKeyboardVisible;
  // A focused field keeps its claim with no keyboard up: a hardware keyboard hides the one on screen without a blur,
  // and unplugging it brings that one back without a new focus.
  useEffect(() => {
    if (!isKeyboardVisible && !isFocusedRef.current) setIsOwner(false);
  }, [isKeyboardVisible]);
  const noteFocus = useCallback((isFocused: boolean): void => {
    isFocusedRef.current = isFocused;
    if (isFocused) setIsOwner(true);
    // With the keyboard still up the claim outlives the blur, so the composer rides it down.
    else if (!isVisibleRef.current) setIsOwner(false);
  }, []);
  return { isOwner, noteFocus };
}
