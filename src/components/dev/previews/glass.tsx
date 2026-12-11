// Dev only: the system glass lab. A loud backdrop scrolls under every glass so refraction and the press can be judged; the
// regression probes below it live in ../glassProbes.

import clsx from "clsx";
import Menu from "lucide-react-native/icons/menu";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import {
  AncestorProbe,
  EnteringProbe,
  GrowProbe,
  LabTag,
  OverBlurProbe,
} from "@/components/dev/glassProbes";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { isNativeGlassSupported } from "@/lib/native/NativeGlass";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const STRIPES = [
  "bg-primary",
  "bg-accent",
  "bg-destructive",
  "bg-signature",
  "bg-secondary",
  "bg-muted",
  "bg-surface-raised",
  "bg-surface-raised-card",
  "bg-surface-raised-tile",
] as const;

function StripeBackdrop(): React.ReactElement {
  const rows = Array.from({ length: 40 }, (_, i) => i);
  return (
    <ScrollView
      className="absolute inset-0"
      contentContainerClassName="pt-10"
    >
      {rows.map((i) => (
        <View
          key={i}
          className={clsx(
            "h-20 justify-center px-4",
            i % 3 === 2 ? "bg-card" : STRIPES[i % STRIPES.length],
          )}
        >
          <Text variant="title1" weight="bold">
            Liquid glass row {i + 1}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

function OrbsCompare(): React.ReactElement {
  const [taps, setTaps] = useState(0);
  const colors = useThemeColors();
  return (
    <View>
      <LabTag text={`regular · clear · tinted · taps ${taps}`} />
      <HStack gap={16}>
        <GlassOrb
          variant="regular"
          isInteractive
          onPress={() => setTaps((n) => n + 1)}
          accessibilityLabel="System"
          testID="glass-system-orb"
        >
          <View className="h-14 w-14 items-center justify-center">
            <Icon icon={Menu} size="orb" />
          </View>
        </GlassOrb>
        <GlassOrb
          variant="clear"
          isInteractive
          onPress={() => undefined}
          accessibilityLabel="Clear"
        >
          <View className="h-14 w-14 items-center justify-center">
            <Icon icon={Menu} size="orb" />
          </View>
        </GlassOrb>
        <GlassOrb
          variant="regular"
          tintColor={colors.primary}
          isInteractive
          onPress={() => undefined}
          accessibilityLabel="Send"
        >
          <View className="h-14 w-14 items-center justify-center">
            <Icon
              icon={ArrowUp}
              size="orb"
              color={colors.primaryForeground}
            />
          </View>
        </GlassOrb>
      </HStack>
    </View>
  );
}

function Lab(): React.ReactElement {
  return (
    <View className="flex-1 bg-card">
      <StripeBackdrop />
      <Stack
        pointerEvents="box-none"
        gap={20}
        className="absolute left-5.25 right-5.25 top-20"
      >
        <LabTag
          text={
            isNativeGlassSupported
              ? "native glass: ON"
              : "native glass: unavailable"
          }
        />
        <GrowProbe />
        <AncestorProbe />
        <EnteringProbe />
        <OverBlurProbe />
        <OrbsCompare />
      </Stack>
    </View>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  Lab: () => <Lab />,
};
