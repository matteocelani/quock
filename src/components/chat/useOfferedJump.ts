// A dev preview of a scrolled-up thread offers the jump to the latest turn as soon as the thread is longer than the screen.

import { type RefObject, useCallback, useRef } from "react";
import { previewFlag } from "@/lib/dev/previewFlags";
import { AT_BOTTOM_CLAMP_PX } from "@/modules/chat/constants";

export function useOfferedJump(viewportRef: RefObject<number>, setFollow: (isFollowing: boolean) => void): (contentHeight: number) => void {
  const hasOfferedJumpRef = useRef<boolean>(!previewFlag("shouldOfferJump"));
  return useCallback(
    (contentHeight: number): void => {
      if (hasOfferedJumpRef.current || viewportRef.current === 0) return;
      if (contentHeight - viewportRef.current <= AT_BOTTOM_CLAMP_PX) return;
      hasOfferedJumpRef.current = true;
      setFollow(false);
    },
    [setFollow, viewportRef],
  );
}
