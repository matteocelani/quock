// Placeholder shapes for a list that is still being read: grey bars in the list's own rhythm, so its shape arrives
// before its content does. Every shape is built from one bar.

import clsx from "clsx";
import React from "react";
import { StyleSheet, View } from "react-native";
import { Section } from "@/components/patterns/Section";
import { HStack } from "@/components/ui/HStack";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";
import { componentLayout, iconSize, modelSheetMetrics } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";

// chatList = the chats drawer's buckets · modelList = the model sheet's cloud rows.
export type SkeletonShape = "chatList" | "modelList";

interface SkeletonBarProps {
  width: number;
  height: number;
  // Left out for a pill.
  radius?: number;
  tone?: "secondary" | "tertiary";
}

function SkeletonBar({ width, height, radius, tone = "secondary" }: SkeletonBarProps): React.ReactElement {
  return (
    <View
      className={clsx(tone === "secondary" ? "bg-fill-secondary" : "bg-fill-tertiary", radius === undefined && "rounded-full")}
      style={{ width, height, ...(radius !== undefined ? { borderRadius: radius } : null) }}
    />
  );
}

const DRAWER = componentLayout.drawer;
const CHATS = componentLayout.skeleton.chatList;
// Section label and row widths from the frame, so the placeholder keeps the list's rhythm.
const CHAT_SECTIONS: readonly { label: number; rows: readonly number[] }[] = [
  { label: 46, rows: [176, 138, 204] },
  { label: 64, rows: [150, 192] },
  { label: 92, rows: [210, 124, 168, 186, 142, 198, 160] },
];

function ChatListSkeleton(): React.ReactElement {
  return (
    <View testID="chats-skeleton" accessibilityLabel="Loading chats" accessibilityRole="progressbar">
      {CHAT_SECTIONS.map((section, index) => (
        <View key={section.label}>
          <View
            className="justify-center"
            style={{
              height: CHATS.sectionHeight,
              paddingHorizontal: DRAWER.sectionInsetX,
              marginTop: index === 0 ? DRAWER.sectionTopFirst : DRAWER.sectionTop,
              marginBottom: DRAWER.sectionBottom,
            }}
          >
            <SkeletonBar width={section.label} height={CHATS.labelHeight} />
          </View>
          {section.rows.map((width, rowIndex) => (
            <View
              key={`${section.label}-${rowIndex}`}
              className="justify-center"
              style={{ marginHorizontal: DRAWER.rowInset, minHeight: DRAWER.rowMinHeight, paddingHorizontal: DRAWER.rowPadX }}
            >
              <SkeletonBar width={width} height={CHATS.rowHeight} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const MP = componentLayout.modelPicker;
const MODELS = componentLayout.skeleton.modelList;
// The room a model row keeps for its hairline, as the rows themselves do.
const HAIRLINE_ROOM = MP.hairlineBox - StyleSheet.hairlineWidth;
// Bar widths per row: a name, a line and the context label, varied so it does not read as a pattern.
const MODEL_ROWS: readonly (readonly [number, number])[] = [
  [112, 212],
  [96, 182],
  [132, 250],
  [64, 121],
  [118, 224],
  [140, 250],
  [80, 152],
  [104, 197],
];

function ModelListSkeleton(): React.ReactElement {
  const colors = useThemeColors();
  const m = useIsLargeText() ? { ...modelSheetMetrics, ...modelSheetMetrics.ax } : modelSheetMetrics;
  return (
    <View style={{ gap: m.listGap }} testID="model-loading">
      <HStack gap={MP.notice.gap} justify="center" style={{ paddingVertical: MODELS.labelPadY }}>
        <Spinner size={iconSize.md} color={colors.labelSecondary} />
        <Text variant="footnote" tone="muted">
          Loading models…
        </Text>
      </HStack>
      <Section isRaised hasSeparators={false}>
        {MODEL_ROWS.map(([name, line], index) => (
          <View key={index} className="flex-row items-center" style={{ gap: m.rowGap, paddingLeft: MP.rowPadX }}>
            <SkeletonBar width={MP.logo.sm.tile} height={MP.logo.sm.tile} radius={MP.logo.sm.radius} tone="tertiary" />
            <View
              className="flex-1 flex-row items-center"
              style={{
                minHeight: m.rowMinHeight,
                paddingTop: m.rowPadTop + (index === 0 ? 0 : HAIRLINE_ROOM),
                paddingBottom: m.rowPadBottom,
                paddingRight: MP.rowPadX,
                borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: colors.separator,
              }}
            >
              <View className="flex-1" style={{ gap: MODELS.barGap }}>
                <SkeletonBar width={name} height={MODELS.name.height} radius={MODELS.name.radius} />
                <SkeletonBar width={line} height={MODELS.line.height} radius={MODELS.line.radius} tone="tertiary" />
              </View>
              <SkeletonBar width={MP.contextMinWidth} height={MODELS.context.height} radius={MODELS.context.radius} tone="tertiary" />
            </View>
          </View>
        ))}
      </Section>
    </View>
  );
}

export function Skeleton({ shape }: { shape: SkeletonShape }): React.ReactElement {
  return shape === "chatList" ? <ChatListSkeleton /> : <ModelListSkeleton />;
}
