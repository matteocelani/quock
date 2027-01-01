// An empty chat: the bear on its light, a greeting, a question. Centred in the room above the composer, a little high.

import clsx from "clsx";
import React, { useState } from "react";
import { View } from "react-native";
import QuockSvg from "@/assets/icons/Quock.svg";
import { SignatureAura } from "@/components/ui/SignatureAura";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macHome } from "@/lib/design/tokens/components/mac";
import { boxShadow } from "@/lib/design/tokens/foundation";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { heroCopyFor } from "@/modules/chat/lib/greeting";

export interface MacEmptyChatProps {
  // The toolbar's bottom edge.
  top: number;
  composerHeight: number;
}

// design: 10-window.mac.html#Mac · Home · empty
export function MacEmptyChat({ top, composerHeight }: MacEmptyChatProps): React.ReactElement {
  const colors = useThemeColors();
  const { user } = useAuth();
  const hero = heroCopyFor(new Date().getHours(), user?.firstname);
  const [room, setRoom] = useState<number>(0);
  const [group, setGroup] = useState<{ top: number; bottom: number }>({ top: 0, bottom: 0 });
  // It rests where it is until files or a long text bring the composer up to it, then gives way, and goes with no room left.
  const lift = Math.max(0, group.bottom + macHome.clearance - (room + macHome.bottom - composerHeight));
  return (
    <View
      pointerEvents="none"
      className="absolute left-0 right-0 items-center justify-center"
      style={{ top, bottom: macHome.bottom, paddingBottom: macHome.lift }}
      onLayout={({ nativeEvent: { layout } }): void => setRoom(layout.height)}
      testID="home-canvas"
    >
      <View
        className={clsx("items-center", lift > group.top && "opacity-0")}
        style={{ transform: [{ translateY: -lift }] }}
        onLayout={({ nativeEvent: { layout } }): void => setGroup({ top: layout.y, bottom: layout.y + layout.height })}
      >
        <View className="items-center justify-center">
          <SignatureAura size={macHome.aura} />
          <View
            className="items-center justify-center border-separator bg-mac-composer"
            style={{ width: macHome.tile, height: macHome.tile, borderRadius: macHome.tileRadius, borderWidth: macHome.border, boxShadow: boxShadow.stateTile }}
          >
            <QuockSvg width={macHome.tileGlyph} height={macHome.tileGlyph} color={colors.foreground} />
          </View>
        </View>
        <Stack align="center" style={{ marginTop: macHome.tileGap, gap: macHome.textGap }}>
          <Text variant="title1" weight="semibold" className="text-center">{hero.title}</Text>
          <Text tone="muted" className="text-center">{hero.subtitle}</Text>
        </Stack>
      </View>
    </View>
  );
}
