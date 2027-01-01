import React, { useContext } from "react";
import { MacTurnContext } from "@/components/mac/thread/MacTurn";
import { HStack } from "@/components/ui/HStack";
import { macThread } from "@/lib/design/tokens/components/macThread";

const ACTIONS = macThread.actions;

export interface MacActionRowProps {
  side: "user" | "reply";
  // What the line holds in sight at all times ("5 sources"); the line then takes the room of its text.
  leading?: React.ReactNode;
  children?: React.ReactNode;
  testID?: string;
}

// The line of actions under a message. Hidden, it stays mounted, so the keyboard and VoiceOver reach it, and its margins
// give its height back to the gap it hangs in.
export function MacActionRow({ side, leading, children, testID }: MacActionRowProps): React.ReactElement {
  const { isHovered, isLast, isScreenReaderOn } = useContext(MacTurnContext);
  const isShown = isHovered || isScreenReaderOn || (isLast && side === "reply");
  const margins =
    side === "user" ? ACTIONS.user : leading === undefined ? ACTIONS.reply : ACTIONS.withSources;
  return (
    <HStack justify={side === "user" ? "end" : "start"} style={{ height: ACTIONS.height, gap: ACTIONS.sourcesAfter, ...margins }} testID={testID}>
      {leading}
      <HStack style={{ gap: ACTIONS.gap, ...(isShown ? null : { opacity: ACTIONS.hidden }) }}>{children}</HStack>
    </HStack>
  );
}
