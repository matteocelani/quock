// The picker's quiet states: a centred message with its actions, loading skeleton rows, an inline notice, the buttons
// the states share and the link card that leads into the Ollama library.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import ArrowDownToLine from "lucide-react-native/icons/arrow-down-to-line";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Info from "lucide-react-native/icons/info";
import { type LucideIcon } from "lucide-react-native";
import { HAIRLINE_ROOM, ModelCard } from "@/components/models/ModelRows";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { Pressable } from "@/components/ui/Pressable";
import { Spinner } from "@/components/ui/Spinner";
import { useThemeColors } from "@/lib/theme/ThemeContext";

interface PickerButtonProps {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
  // "primary" is the accent pill, "secondary" the quiet fill; "sm" is the 34pt size used inside a card.
  variant?: "primary" | "secondary";
  size?: "md" | "sm";
  testID?: string;
}
export function PickerButton({
  label,
  icon: Icon,
  onPress,
  variant = "secondary",
  size = "md",
  testID,
}: PickerButtonProps): React.ReactElement {
  const colors = useThemeColors();
  const isPrimary = variant === "primary";
  const isSmall = size === "sm";
  const ink = isPrimary ? colors.primaryForeground : colors.foreground;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID}>
      <View
        className="flex-row items-center justify-center rounded-full"
        style={{
          height: isSmall ? 34 : 50,
          paddingHorizontal: isSmall ? 14 : 20,
          gap: 8,
          backgroundColor: isPrimary ? colors.primary : colors.fillSecondary,
          alignSelf: isSmall ? "flex-start" : "stretch",
        }}
      >
        {Icon ? <Icon size={isSmall ? 15 : 18} color={ink} strokeWidth={2.2} /> : null}
        <Text className={isSmall ? "font-sans font-semibold text-subhead" : "font-sans font-semibold text-body"} style={{ color: ink }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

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
      <View className="items-center" style={{ paddingHorizontal: 20, gap: 6 }}>
        <View
          className="items-center justify-center bg-surface-raised-card"
          style={{
            width: 60,
            height: 60,
            borderRadius: 19,
            marginBottom: 10,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          <Icon size={26} color={colors.labelSecondary} strokeWidth={1.8} />
        </View>
        <Text className="font-sans font-semibold text-headline text-foreground text-center">{title}</Text>
        <Text className="font-sans text-subhead text-label-secondary text-center">{lines.join("\n")}</Text>
        <View style={{ gap: 10, paddingTop: 18, alignSelf: "stretch" }}>
          {actions.map((a) => (
            <PickerButton
              key={a.label}
              label={a.label}
              icon={a.icon}
              onPress={a.onPress}
              variant={a.isPrimary === true ? "primary" : "secondary"}
              testID={a.testID}
            />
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
  return (
    <View style={{ gap: 14 }} testID="model-loading">
      <View className="flex-row items-center justify-center" style={{ gap: 8, paddingVertical: 2 }}>
        <Spinner size={16} color={colors.labelSecondary} />
        <Text className="font-sans text-footnote text-label-secondary">Loading models…</Text>
      </View>
      <ModelCard>
        {SKELETON_ROWS.map(([name, line], index) => (
          <View key={index} className="flex-row items-center" style={{ gap: 12, paddingLeft: 14 }}>
            <View className="bg-fill-tertiary items-center justify-center" style={{ width: 30, height: 30, borderRadius: 9 }} />
            <View
              className="flex-1 flex-row items-center"
              style={{
                minHeight: 44,
                paddingTop: 8 + (index === 0 ? 0 : HAIRLINE_ROOM),
                paddingBottom: 8,
                paddingRight: 14,
                borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: colors.separator,
              }}
            >
              <View className="flex-1" style={{ gap: 7 }}>
                <View className="bg-fill-secondary" style={{ width: name, height: 12, borderRadius: 6 }} />
                <View className="bg-fill-tertiary" style={{ width: line, height: 9, borderRadius: 5 }} />
              </View>
              <View className="bg-fill-tertiary" style={{ width: 26, height: 10, borderRadius: 5 }} />
            </View>
          </View>
        ))}
      </ModelCard>
    </View>
  );
}

// One quiet line above the list, no card: used when the model in use was removed.
export function PickerNotice({ text }: { text: string }): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center" style={{ gap: 8, paddingHorizontal: 4 }}>
      <Info size={16} color={colors.labelSecondary} strokeWidth={2.2} />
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
  const isLarge = useIsLargeText();
  const isMd = size === "md";
  const tile = isMd ? 36 : 30;
  return (
    <ModelCard>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} testID={testID}>
        <View
          className="flex-row items-center"
          style={{
            minHeight: isMd ? 60 : 52,
            paddingHorizontal: 14,
            paddingVertical: isMd ? 12 : 8,
            gap: 12,
          }}
        >
          <View
            className="items-center justify-center bg-surface-raised-tile"
            style={{
              width: tile,
              height: tile,
              borderRadius: isMd ? 11 : 9,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.separator,
            }}
          >
            <ArrowDownToLine size={isMd ? 19 : 17} color={colors.primary} strokeWidth={2} />
          </View>
          <View className="flex-1" style={{ gap: 1 }}>
            <Text
              className={isMd ? "font-sans font-semibold text-headline text-primary" : "font-sans text-body text-primary"}
              numberOfLines={isLarge ? undefined : 1}
            >
              {title}
            </Text>
            <Text className="font-sans text-footnote text-label-secondary" numberOfLines={isLarge ? undefined : 1}>
              {subtitle}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.labelTertiary} strokeWidth={2.2} />
        </View>
      </Pressable>
    </ModelCard>
  );
}
