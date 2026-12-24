// The Sources row under a web-search reply: up to three site chips and a "+N" count. Any chip opens the Sources sheet.

import React from "react";
import Globe from "lucide-react-native/icons/globe";
import { Chip } from "@/components/patterns/Chip";
import { HStack } from "@/components/ui/HStack";
import { Pressable } from "@/components/ui/Pressable";
import { componentLayout } from "@/lib/design/tokens";
import type { DbMessageSource } from "@/lib/db/types";
import { useTextScale } from "@/lib/device/textScale";
import { sourceChips } from "@/modules/chat/lib/sources";

export interface SourcesRowProps {
  sources: readonly DbMessageSource[];
  onOpen: () => void;
}

// design: 20-conversation.html#Conversation · sources
function SourcesRowImpl({
  sources,
  onOpen,
}: SourcesRowProps): React.ReactElement | null {
  const { isLarge } = useTextScale();
  if (sources.length === 0) return null;
  const { domains, moreCount } = sourceChips(sources);
  return (
    <Pressable
      onPress={onOpen}
      scale={1}
      accessibilityLabel={`Sources, ${sources.length}`}
      testID="reply-sources"
    >
      {/* One line at standard sizes (the last chip may run past the margin, as drawn); accessibility sizes wrap. */}
      <HStack gap={componentLayout.sourcesRow.gap} isWrapping={isLarge}>
        {domains.map((domain) => (
          <Chip key={domain} variant="source" icon={Globe} label={domain} />
        ))}
        {moreCount > 0 ? <Chip variant="source" label={`+${moreCount}`} /> : null}
      </HStack>
    </Pressable>
  );
}

export const SourcesRow = React.memo(SourcesRowImpl);
