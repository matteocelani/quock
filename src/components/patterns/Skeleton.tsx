// Placeholder shapes for a list that is still being read: grey bars in the list's own rhythm, so its shape arrives
// before its content does. Every shape is built from one bar.

import clsx from "clsx";
import React from "react";
import { StyleSheet, View } from "react-native";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import { HStack } from "@/components/ui/HStack";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";
import { HAIRLINE_ROOM, useSheetMetrics } from "@/lib/design/sheetMetrics";
import { componentLayout, iconSize } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

// chatList = the chats drawer's buckets · modelList = the model sheet's cloud rows.
export type SkeletonShape = "chatList" | "modelList";

interface SkeletonBarProps {
  width: number;
  height: number;
  // Left out for a pill.
  radius?: number;
  fill?: "secondary" | "tertiary";
}

function SkeletonBar({ width, height, radius, fill = "secondary" }: SkeletonBarProps): React.ReactElement {
  return (
    <View
      className={clsx(fill === "secondary" ? "bg-fill-secondary" : "bg-fill-tertiary", radius === undefined && "rounded-full")}
      style={{ width, height, ...(radius !== undefined ? { borderRadius: radius } : null) }}
    />
  );
}

const DRAWER = componentLayout.drawer;
const CHATS = componentLayout.skeleton.chatList;

function ChatListSkeleton(): React.ReactElement {
  return (
    <View testID="chats-skeleton" accessibilityLabel="Loading chats" accessibilityRole="progressbar">
      {CHATS.sections.map((section, index) => (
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
            <Row key={`${section.label}-${rowIndex}`} preset="drawer">
              <SkeletonBar width={width} height={CHATS.rowHeight} />
            </Row>
          ))}
        </View>
      ))}
    </View>
  );
}

const MP = componentLayout.modelPicker;
const MODELS = componentLayout.skeleton.modelList;

function ModelListSkeleton(): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  return (
    <View style={{ gap: m.listGap }} testID="model-loading">
      <HStack gap={MP.notice.gap} justify="center" style={{ paddingVertical: MODELS.labelPadY }}>
        <Spinner size={iconSize.md} color={colors.labelSecondary} />
        <Text variant="footnote" tone="muted">
          Loading models…
        </Text>
      </HStack>
      <Section isRaised hasSeparators={false}>
        {MODELS.rows.map(([name, line], index) => (
          <View key={index} className="flex-row items-center" style={{ gap: m.rowGap, paddingLeft: MP.rowPadX }}>
            <SkeletonBar width={MP.logo.sm.tile} height={MP.logo.sm.tile} radius={MP.logo.sm.radius} fill="tertiary" />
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
                <SkeletonBar width={line} height={MODELS.line.height} radius={MODELS.line.radius} fill="tertiary" />
              </View>
              <SkeletonBar width={MP.contextMinWidth} height={MODELS.context.height} radius={MODELS.context.radius} fill="tertiary" />
            </View>
          </View>
        ))}
      </Section>
    </View>
  );
}

export interface SkeletonProps {
  shape: SkeletonShape;
}

export function Skeleton({ shape }: SkeletonProps): React.ReactElement {
  return shape === "chatList" ? <ChatListSkeleton /> : <ModelListSkeleton />;
}
