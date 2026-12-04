// The uppercase group label (.q-section label): footnote, semibold, secondary ink, the list's own tracking.

import React from "react";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";

export interface LabelProps {
  children: string;
  // A VoiceOver heading, so a swipe by headings walks the groups (the chats drawer's days).
  isHeader?: boolean;
  testID?: string;
}

export function Label({ children, isHeader = false, testID }: LabelProps): React.ReactElement {
  return (
    <Text
      variant="footnote"
      weight="semibold"
      tone="muted"
      className="uppercase"
      style={{ letterSpacing: componentLayout.listSection.labelTracking }}
      testID={testID}
      {...(isHeader ? { accessibilityRole: "header" as const } : {})}
    >
      {children}
    </Text>
  );
}
