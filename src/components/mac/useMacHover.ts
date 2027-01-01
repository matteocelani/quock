import { useCallback, useEffect, useRef, useState } from "react";
import { macWindow } from "@/lib/design/tokens/components/mac";

// Hover shows at once and leaves after a moment, so crossing a gap between two controls does not blink.
export function useMacHover(): [boolean, (isHovered: boolean) => void] {
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => (): void => clearTimeout(timer.current), []);
  const onHoverChange = useCallback((next: boolean): void => {
    clearTimeout(timer.current);
    if (next) setIsHovered(true);
    else timer.current = setTimeout(() => setIsHovered(false), macWindow.hoverOutMs);
  }, []);
  return [isHovered, onHoverChange];
}
