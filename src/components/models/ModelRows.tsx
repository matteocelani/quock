// The model picker's building blocks: the card of rows, the "in use" card and the capability filter chips.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Brain from "lucide-react-native/icons/brain";
import Check from "lucide-react-native/icons/check";
import Eye from "lucide-react-native/icons/eye";
import Trash2 from "lucide-react-native/icons/trash-2";
import { type LucideIcon } from "lucide-react-native";
import type { CloudModel } from "@/modules/models/api/models";
import { IconButton } from "@/components/ui/IconButton";
import { Pressable } from "@/components/ui/Pressable";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, iconSize, opacity, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { formatBytes } from "@/modules/chat/lib/formatBytes";
import { formatModelName } from "@/modules/models/lib/formatModelName";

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

interface ActiveModelCardProps {
  model: CloudModel;
  capabilities: readonly string[];
}
export function ActiveModelCard({ model, capabilities }: ActiveModelCardProps): React.ReactElement {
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
      <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary">In use</Text>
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
  // Only for a model stored on this phone: frees its space.
  onRemove?: () => void;
}
export function ModelRow({ model, capabilities, isSelected, isLast, onPress, onRemove }: ModelRowProps): React.ReactElement {
  const colors = useThemeColors();
  const subtitle = model.isOnDevice ? `On this device · ${formatBytes(model.bytes ?? 0)}` : model.description;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={formatModelName(model.name)}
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
          <Text className="font-sans font-medium text-body text-foreground" numberOfLines={1}>
            {formatModelName(model.name)}
          </Text>
          {subtitle ? (
            <Text className="font-sans text-subhead text-label-secondary" numberOfLines={componentLayout.modelPicker.descriptionMaxLines}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {CAPABILITY_CHOICES.filter((c) => capabilities.includes(c.key)).map((c) => (
          <c.icon key={c.key} size={iconSize.lg} color={colors.labelSecondary} strokeWidth={strokeWidth.regular} />
        ))}
        {isSelected ? <Check size={iconSize.xl} color={colors.primary} strokeWidth={strokeWidth.bold} /> : null}
        {onRemove ? (
          <IconButton
            icon={Trash2}
            onPress={onRemove}
            tone="muted"
            accessibilityLabel={`Remove ${formatModelName(model.name)} from this device`}
            testID={`model-remove-${model.name.replace(/:/g, "-")}`}
          />
        ) : null}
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
