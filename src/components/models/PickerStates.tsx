// The picker's quiet states: a centred message with its actions, loading skeleton rows, an inline notice, the buttons
// the states share and the link card that leads into the Ollama library.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import ArrowDownToLine from "lucide-react-native/icons/arrow-down-to-line";
import Info from "lucide-react-native/icons/info";
import { type LucideIcon } from "lucide-react-native";
import { HAIRLINE_ROOM, useSheetMetrics } from "@/components/models/ModelRows";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { Section } from "@/components/patterns/Section";
import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/patterns/ListRow";
import { Spinner } from "@/components/ui/Spinner";
import { Tile } from "@/components/ui/Tile";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const MP = componentLayout.modelPicker;

export interface PickerStateAction {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  isPrimary?: boolean;
  testID?: string;
}
interface PickerStateProps {
  icon: LucideIcon;
  title: string;
  // Two lines at most: what happened, then what still works.
  lines: readonly string[];
  actions: readonly PickerStateAction[];
  testID?: string;
}

// Offline, could not load and no cloud models share one shape: a tile, what happened, what still works, what to do next.
export function PickerState({ icon: Icon, title, lines, actions, testID }: PickerStateProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="flex-1 justify-center" testID={testID}>
      <View className="items-center" style={{ paddingHorizontal: MP.state.padX, gap: MP.state.gap }}>
        <View style={{ marginBottom: MP.state.tileGap }}>
          <Tile size="sm" isRaised hasShadow={false}>
            <Icon size={MP.state.icon} color={colors.labelSecondary} strokeWidth={strokeWidth.medium} />
          </Tile>
        </View>
        <Text className="font-sans font-semibold text-headline text-foreground text-center">{title}</Text>
        {lines.map((line) => (
          <Text key={line} className="font-sans text-subhead text-label-secondary text-center">
            {line}
          </Text>
        ))}
        <View style={{ gap: MP.state.actionsGap, paddingTop: MP.state.actionsTop, alignSelf: "stretch" }}>
          {actions.map((a) => (
            <Button
              key={a.label}
              icon={a.icon}
              onPress={a.onPress}
              variant={a.isPrimary === true ? "primary" : "secondary"}
              size="lg"
              isFullWidth
              testID={a.testID}
            >
              {a.label}
            </Button>
          ))}
        </View>
      </View>
    </View>
  );
}

// Bar widths per skeleton row: a name, a line and the context label, varied so it does not read as a pattern.
const SKELETON_ROWS: readonly (readonly [number, number])[] = [
  [112, 212],
  [96, 182],
  [132, 250],
  [64, 121],
  [118, 224],
  [140, 250],
  [80, 152],
  [104, 197],
];
// Grey bars where the rows will be: the list's shape arrives before its content does.
export function ModelSkeleton(): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const bones = MP.skeleton;
  return (
    <View style={{ gap: m.listGap }} testID="model-loading">
      <View className="flex-row items-center justify-center" style={{ gap: MP.notice.gap, paddingVertical: bones.labelPadY }}>
        <Spinner size={iconSize.md} color={colors.labelSecondary} />
        <Text className="font-sans text-footnote text-label-secondary">Loading models…</Text>
      </View>
      <Section isRaised hasSeparators={false}>
        {SKELETON_ROWS.map(([name, line], index) => (
          <View key={index} className="flex-row items-center" style={{ gap: m.rowGap, paddingLeft: MP.rowPadX }}>
            <View className="bg-fill-tertiary" style={{ width: MP.logo.sm.tile, height: MP.logo.sm.tile, borderRadius: MP.logo.sm.radius }} />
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
              <View className="flex-1" style={{ gap: bones.barGap }}>
                <View className="bg-fill-secondary" style={{ width: name, height: bones.name.height, borderRadius: bones.name.radius }} />
                <View className="bg-fill-tertiary" style={{ width: line, height: bones.line.height, borderRadius: bones.line.radius }} />
              </View>
              <View
                className="bg-fill-tertiary"
                style={{ width: MP.contextMinWidth, height: bones.context.height, borderRadius: bones.context.radius }}
              />
            </View>
          </View>
        ))}
      </Section>
    </View>
  );
}

// One quiet line above the list, no card: used when the model in use was removed.
export function PickerNotice({ text }: { text: string }): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center" style={{ gap: MP.notice.gap, paddingHorizontal: MP.notice.padX }}>
      <Info size={iconSize.md} color={colors.labelSecondary} strokeWidth={strokeWidth.heavy} />
      <Text className="flex-1 font-sans text-footnote text-label-secondary">{text}</Text>
    </View>
  );
}

interface LibraryLinkCardProps {
  title: string;
  subtitle: string;
  onPress: () => void;
  // "md" is Get more models (a full-size card row); "sm" the Search the Ollama library row under search results.
  size?: "md" | "sm";
  testID?: string;
}
export function LibraryLinkCard({ title, subtitle, onPress, size = "md", testID }: LibraryLinkCardProps): React.ReactElement {
  const colors = useThemeColors();
  const link = MP.libraryLink[size];
  return (
    <Section isRaised hasSeparators={false}>
      <ListRow
        leading={
          <ProviderLogo provider={null} size={size}>
            <ArrowDownToLine size={link.glyph} color={colors.primary} strokeWidth={strokeWidth.bold} />
          </ProviderLogo>
        }
        label={title}
        subtitle={subtitle}
        tone="accent"
        titleVariant={size === "md" ? "headline" : "body"}
        subtitleLines={1}
        bodyGap={MP.familyCard.lineGap}
        accessory="chevron"
        minHeight={link.minHeight}
        padY={link.padY}
        padLeft={MP.rowPadX}
        onPress={onPress}
        testID={testID}
      />
    </Section>
  );
}
