// A lasting fact in the page: glyph, title, detail, and at most two buttons. Above the composer or in the thread.

import React, { useState } from "react";
import { View } from "react-native";
import { HStack } from "@/components/ui/HStack";
import { Icon, type IconProps } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macNotice } from "@/lib/design/tokens/components/mac";

export interface MacNoticeProps {
  icon: IconProps["icon"];
  tone?: IconProps["tone"];
  // Left out above the composer, where one sentence says it all.
  title?: string;
  detail?: string;
  // `MacButton`s, the one that solves it last.
  children?: React.ReactNode;
  // The buttons go under the words at any width, for a card with three or with a long detail.
  isStacked?: boolean;
  testID?: string;
}

export function MacNotice({
  icon,
  tone = "muted",
  title,
  detail,
  children,
  isStacked: isAlwaysStacked = false,
  testID,
}: MacNoticeProps): React.ReactElement {
  const [width, setWidth] = useState<number>(Number.POSITIVE_INFINITY);
  const isStacked = (isAlwaysStacked || width < macNotice.stackBelow) && children !== undefined;
  const buttons =
    children === undefined ? null : (
      <HStack isWrapping={isStacked} style={{ gap: macNotice.buttonGap, ...(isStacked ? { marginTop: macNotice.gap } : {}) }}>{children}</HStack>
    );
  return (
    <View
      accessibilityLiveRegion="polite"
      onLayout={(event): void => setWidth(event.nativeEvent.layout.width)}
      className="bg-mac-group"
      style={{
        borderRadius: macNotice.radius,
        paddingHorizontal: macNotice.padX,
        paddingVertical: macNotice.padY,
      }}
      {...(testID !== undefined ? { testID } : {})}
    >
      <HStack align={isStacked ? "start" : "center"} style={{ gap: macNotice.gap }}>
        <Icon icon={icon} size={macNotice.glyph} tone={tone} />
        <Stack className="flex-1" style={{ gap: macNotice.textGap }}>
          {title !== undefined ? <Text variant="headline">{title}</Text> : null}
          {detail !== undefined ? (
            <Text variant="callout" tone={title === undefined ? "default" : "muted"}>
              {detail}
            </Text>
          ) : null}
          {isStacked ? buttons : null}
        </Stack>
        {isStacked ? null : buttons}
      </HStack>
    </View>
  );
}
