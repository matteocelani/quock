// The Sources row under a web-search reply: up to three site chips and a "+N" count. Any chip opens the Sources sheet.

import React from "react";
import { View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import type { DbMessageSource } from "@/lib/db/types";
import { useTextScale } from "@/lib/device/textScale";
import { sourceChips } from "@/modules/chat/lib/sources";

const CHIP_ICON_SIZE = 13;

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
  const chip = componentLayout.sourceChip;
  return (
    <Pressable
      onPress={onOpen}
      scale={1}
      accessibilityLabel={`Sources, ${sources.length}`}
      testID="reply-sources"
    >
      {/* One line at standard sizes (the last chip may run past the margin, as drawn); accessibility sizes wrap. */}
      <HStack gap={6} isWrapping={isLarge}>
        {domains.map((domain) => (
          <HStack
            key={domain}
            gap={chip.gap}
            className="rounded-full bg-fill-tertiary"
            style={{
              minHeight: chip.height,
              paddingLeft: chip.padLeft,
              paddingRight: chip.padRight,
            }}
          >
            <Icon icon={Globe} size={CHIP_ICON_SIZE} tone="muted" />
            <Text variant="caption1" weight="medium" numberOfLines={1}>
              {domain}
            </Text>
          </HStack>
        ))}
        {moreCount > 0 ? (
          <View
            className="items-center justify-center rounded-full bg-fill-tertiary"
            style={{ minHeight: chip.height, paddingHorizontal: chip.moreInset }}
          >
            <Text variant="caption1" weight="semibold" tone="muted">
              {`+${moreCount}`}
            </Text>
          </View>
        ) : null}
      </HStack>
    </Pressable>
  );
}

export const SourcesRow = React.memo(SourcesRowImpl);
