// The model picker's building blocks: the card of rows, the "in use" card and the capability filter chips.

import React from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Brain from "lucide-react-native/icons/brain";
import Check from "lucide-react-native/icons/check";
import Eye from "lucide-react-native/icons/eye";
import { type LucideIcon } from "lucide-react-native";
import type { CloudModel } from "@/modules/models/api/models";
import { Pressable } from "@/components/ui/Pressable";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, iconSize, opacity, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { splitModelName } from "@/modules/models/lib/localModels";

export type CapabilityFilter = "vision" | "thinking";
interface CapabilityChoice {
  key: CapabilityFilter;
  label: string;
  icon: LucideIcon;
}
// `/api/show` also reports `completion` and `tools`, deliberately not shown: every cloud model has both. These two are
// the capabilities a user actually feels in the app. Fixed order, since `/api/show` answers in no particular order.
export const CAPABILITY_CHOICES: readonly CapabilityChoice[] = [
  { key: "vision", label: "Sees images", icon: Eye },
  { key: "thinking", label: "Thinking", icon: Brain },
];

interface FilterChipProps {
  choice: CapabilityChoice;
  count: number;
  isOn: boolean;
  onPress: () => void;
}
export function FilterChip({ choice, count, isOn, onPress }: FilterChipProps): React.ReactElement {
  const colors = useThemeColors();
  const Icon = choice.icon;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={choice.label}
      testID={`model-filter-${choice.key}`}
    >
      <View
        className="flex-row items-center rounded-full"
        style={{
          height: componentLayout.modelPicker.chipHeight,
          paddingHorizontal: componentLayout.modelPicker.chipPadX,
          gap: 6,
          backgroundColor: isOn ? withAlpha(colors.primary, opacity.pillToggleWash) : colors.fillTertiary,
        }}
      >
        <Icon size={iconSize.md} color={isOn ? colors.primary : colors.foreground} strokeWidth={strokeWidth.bold} />
        <Text className={isOn ? "font-sans font-medium text-subhead text-primary" : "font-sans font-medium text-subhead text-foreground"}>
          {choice.label}
        </Text>
        <Text className="font-sans text-subhead text-label-secondary">{count}</Text>
      </View>
    </Pressable>
  );
}

interface CapabilityChipsProps {
  capabilities: readonly string[];
}
function CapabilityChips({ capabilities }: CapabilityChipsProps): React.ReactElement | null {
  const colors = useThemeColors();
  const shown = CAPABILITY_CHOICES.filter((c) => capabilities.includes(c.key));
  if (shown.length === 0) return null;
  return (
    <View className="flex-row flex-wrap" style={{ gap: 8 }}>
      {shown.map((c) => (
        <View key={c.key} className="flex-row items-center rounded-full bg-fill-tertiary" style={{ height: 32, paddingHorizontal: 12, gap: 6 }}>
          <c.icon size={iconSize.md} color={colors.foreground} strokeWidth={strokeWidth.bold} />
          <Text className="font-sans font-medium text-subhead text-foreground">{c.key === "vision" ? "Vision" : "Thinking"}</Text>
        </View>
      ))}
    </View>
  );
}

// Accessibility text sizes (AX1 and up) stack the rows and spell the facts out.
const LARGE_TEXT_SCALE = 1.6;
export function useIsLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}

// A pinned variant ("31b", "e2b") beside the name, the way the design tags it.
export function ModelTag({ label }: { label: string }): React.ReactElement {
  return (
    <View className="rounded-md bg-fill-tertiary justify-center" style={{ height: 20, paddingHorizontal: 6 }}>
      <Text className="font-sans font-medium text-caption-1 text-label-secondary">{label}</Text>
    </View>
  );
}

interface ActiveModelCardProps {
  model: CloudModel;
  capabilities: readonly string[];
  // "In use" in a chat's picker; "Default" when the picker edits the default model.
  label?: string;
}
export function ActiveModelCard({ model, capabilities, label = "In use" }: ActiveModelCardProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="bg-surface-raised-card"
      style={{
        borderRadius: componentLayout.modelPicker.cardRadius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        padding: componentLayout.modelPicker.cardPad,
        gap: 10,
      }}
    >
      <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary">{label}</Text>
      <Text className="font-sans font-bold text-title-2 text-foreground">{formatModelName(model.name)}</Text>
      {model.description ? (
        <Text className="font-sans text-callout text-label-secondary">{model.description}</Text>
      ) : null}
      <CapabilityChips capabilities={capabilities} />
    </View>
  );
}

interface ModelRowProps {
  model: CloudModel;
  capabilities: readonly string[];
  isSelected: boolean;
  isLast: boolean;
  onPress: () => void;
  // Stacks the name, the facts spelled out and the description, for accessibility text sizes.
  isLargeText?: boolean;
}
export function ModelRow({ model, capabilities, isSelected, isLast, onPress, isLargeText = false }: ModelRowProps): React.ReactElement {
  const colors = useThemeColors();
  const { family, tag } = splitModelName(model.name);
  const shown = CAPABILITY_CHOICES.filter((c) => capabilities.includes(c.key));
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={tag ? `${family} ${tag}` : family}
      accessibilityState={{ selected: isSelected }}
      testID={`model-row-${model.name.replace(/:/g, "-")}`}
    >
      <View
        className="flex-row items-center"
        style={{
          minHeight: componentLayout.modelPicker.rowMinHeight,
          paddingHorizontal: componentLayout.modelPicker.rowPadX,
          paddingVertical: 12,
          gap: 12,
          borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: colors.separator,
        }}
      >
        <View className="flex-1" style={{ gap: 2 }}>
          <View className="flex-row flex-wrap items-center" style={{ gap: 6 }}>
            <Text className="font-sans font-medium text-body text-foreground" numberOfLines={isLargeText ? undefined : 1}>
              {family}
            </Text>
            {tag ? <ModelTag label={tag} /> : null}
          </View>
          {isLargeText && shown.length > 0 ? (
            <View className="flex-row flex-wrap" style={{ columnGap: 12 }}>
              {shown.map((c) => (
                <View key={c.key} className="flex-row items-center" style={{ gap: 4 }}>
                  <c.icon size={iconSize.md} color={colors.labelSecondary} strokeWidth={strokeWidth.regular} />
                  <Text className="font-sans text-subhead text-label-secondary">{c.key === "vision" ? "Sees images" : "Thinking"}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {model.description ? (
            <Text className="font-sans text-subhead text-label-secondary" numberOfLines={componentLayout.modelPicker.descriptionMaxLines}>
              {model.description}
            </Text>
          ) : null}
        </View>
        {isLargeText
          ? null
          : shown.map((c) => (
              <c.icon key={c.key} size={iconSize.lg} color={colors.labelSecondary} strokeWidth={strokeWidth.regular} />
            ))}
        {isSelected ? <Check size={iconSize.xl} color={colors.primary} strokeWidth={strokeWidth.bold} /> : null}
      </View>
    </Pressable>
  );
}

interface ModelGroupProps {
  title?: string;
  children: React.ReactNode;
}
export function ModelGroup({ title, children }: ModelGroupProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View style={{ gap: 8 }}>
      {title ? (
        <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary" style={{ paddingLeft: componentLayout.modelPicker.cardRadius / 2 }}>
          {title}
        </Text>
      ) : null}
      <View
        className="bg-surface-raised-card overflow-hidden"
        style={{ borderRadius: componentLayout.modelPicker.cardRadius, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }}
      >
        {children}
      </View>
    </View>
  );
}
