// Whether the keyboard on screen is the composer's own, so the composer lifts only for its field.

import { useCallback, useEffect, useRef, useState } from "react";
import { isKeyboardDownAtRest, useKeyboardSettled } from "@/lib/device/settledKeyboard";

export interface KeyboardOwner {
  isOwner: boolean;
  noteFocus: (isFocused: boolean) => void;
}

export function useKeyboardOwner(isFieldMounted: boolean): KeyboardOwner {
  const [isOwner, setIsOwner] = useState<boolean>(false);
  const isFocusedRef = useRef<boolean>(false);
  // A focused field keeps its claim with no keyboard up: a hardware keyboard hides the one on screen without a blur,
  // and unplugging it brings that one back without a new focus.
  const release = useCallback((height: number): void => {
    if (height === 0 && !isFocusedRef.current) setIsOwner(false);
  }, []);
  useKeyboardSettled(release);
  const noteFocus = useCallback((isFocused: boolean): void => {
    isFocusedRef.current = isFocused;
    if (isFocused) setIsOwner(true);
    // With the keyboard up or still moving the claim outlives the blur, so the composer rides it down.
    else if (isKeyboardDownAtRest()) setIsOwner(false);
  }, []);
  // React delivers no blur to a field that unmounts, so the claim would hold for the next field's keyboard.
  useEffect(() => {
    if (!isFieldMounted) noteFocus(false);
  }, [isFieldMounted, noteFocus]);
  return { isOwner, noteFocus };
}
