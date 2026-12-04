// The Sources row under a web-search reply: up to three site chips and a "+N" count. Any chip opens the Sources sheet.

import clsx from "clsx";
import React from "react";
import { Text, View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import type { DbMessageSource } from "@/lib/db/types";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { sourceChips } from "@/modules/chat/lib/sources";

const CHIP_ICON_SIZE = 13;
const CHIP_ICON_STROKE = 2;

export interface SourcesRowProps {
  sources: readonly DbMessageSource[];
  onOpen: () => void;
}

// design: 20-conversation.html#Conversation · sources
function SourcesRowImpl({
  sources,
  onOpen,
}: SourcesRowProps): React.ReactElement | null {
  const colors = useThemeColors();
  const isLarge = useIsLargeText();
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
      <View className={clsx("flex-row items-center", isLarge && "flex-wrap")} style={{ gap: 6 }}>
        {domains.map((domain) => (
          <View
            key={domain}
            className="flex-row items-center rounded-full bg-fill-tertiary"
            style={{
              minHeight: chip.height,
              paddingLeft: chip.padLeft,
              paddingRight: chip.padRight,
              gap: chip.gap,
            }}
          >
            <Globe
              size={CHIP_ICON_SIZE}
              color={colors.labelSecondary}
              strokeWidth={CHIP_ICON_STROKE}
            />
            <Text
              className="font-sans text-caption-1 font-medium text-foreground"
              numberOfLines={1}
            >
              {domain}
            </Text>
          </View>
        ))}
        {moreCount > 0 ? (
          <View
            className="items-center justify-center rounded-full bg-fill-tertiary"
            style={{ minHeight: chip.height, paddingHorizontal: chip.moreInset }}
          >
            <Text className="font-sans text-caption-1 font-semibold text-label-secondary">
              {`+${moreCount}`}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

export const SourcesRow = React.memo(SourcesRowImpl);
