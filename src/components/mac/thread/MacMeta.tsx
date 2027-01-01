import React from "react";
import { HStack } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { grow, useReadingScale } from "@/lib/device/readingScale";

export interface MacMetaProps {
  // Before the words, in their own colours.
  leading?: React.ReactNode;
  text: string;
  trailing?: React.ReactNode;
  // The words take the width and wrap; otherwise they hug.
  isWrapping?: boolean;
  testID?: string;
}

// A small quiet line of the thread: what the model does, what a reply did, where a chat comes from.
export function MacMeta({ leading, text, trailing, isWrapping = false, testID }: MacMetaProps): React.ReactElement {
  const scale = useReadingScale();
  return (
    <HStack style={{ gap: grow(macThread.metaGap, scale) }} testID={testID}>
      {leading}
      <Text variant="callout" tone="muted" className={isWrapping ? "shrink" : undefined}>
        {text}
      </Text>
      {trailing}
    </HStack>
  );
}
