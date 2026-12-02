// Presentational parts of the attach panel: the source tiles (Camera, Photos, Files) and the Thinking switch row.

import React from "react";
import { Text, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { Pressable } from "@/components/ui/Pressable";
import { Switch } from "@/components/ui/Switch";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, motion, strokeWidth } from "@/lib/design/tokens";

interface AttachTileProps {
  icon: LucideIcon;
  label: string;
  isDisabled?: boolean;
  onPress: () => void;
}

function AttachTileImpl({ icon: IconComponent, label, isDisabled = false, onPress }: AttachTileProps): React.ReactElement {
  const colors = useThemeColors();
  const panel = componentLayout.attachPanel;
  return (
    // Not Pressable's `disabled`: that dims the whole tile, where the frames keep its fill and quiet only the glyph and label.
    <Pressable
      {...(isDisabled ? {} : { onPress })}
      haptic={!isDisabled}
      scale={isDisabled ? 1 : motion.scalePressDefault}
      accessibilityState={{ disabled: isDisabled }}
      accessibilityLabel={label}
      className="flex-1"
      style={{ height: panel.tileHeight }}
    >
      {/* The fill and its corners sit on the inner view: Pressable repeats its classes on the scaling layer but not its style. */}
      <View className="items-center justify-center bg-fill-tertiary" style={{ height: panel.tileHeight, gap: 8, borderRadius: panel.tileRadius }}>
        {/* Unavailable keeps its place: the glyph drops to tertiary and the label to secondary, nothing is dimmed whole. */}
        <IconComponent size={iconSize["3xl"]} color={isDisabled ? colors.labelTertiary : colors.foreground} strokeWidth={strokeWidth.medium} />
        <Text className={isDisabled ? "font-sans font-medium text-subhead text-label-secondary" : "font-sans font-medium text-subhead text-foreground"}>{label}</Text>
      </View>
    </Pressable>
  );
}

interface ThinkingRowProps {
  icon: LucideIcon;
  isOn: boolean;
  isDisabled: boolean;
  subtitle: string;
  onToggle: (next: boolean) => void;
}

// A settings-style row inside the tools card: icon box, title with one quiet line, and the switch. Disabled rows stay visible with their reason.
function ThinkingRowImpl({ icon: IconComponent, isOn, isDisabled, subtitle, onToggle }: ThinkingRowProps): React.ReactElement {
  const colors = useThemeColors();
  const panel = componentLayout.attachPanel;
  return (
    <View className="flex-row items-center" style={{ gap: 12, minHeight: 52, paddingVertical: 8, paddingLeft: 16, paddingRight: 14 }}>
      <View
        className="items-center justify-center bg-card"
        style={{ width: panel.iconBox, height: panel.iconBox, borderRadius: panel.iconBoxRadius }}
      >
        <IconComponent size={iconSize.md + 1} color={isDisabled ? colors.labelTertiary : colors.foreground} strokeWidth={strokeWidth.bold} />
      </View>
      <View className="flex-1" style={{ gap: 1 }}>
        <Text className={isDisabled ? "font-sans text-body text-label-secondary" : "font-sans text-body text-foreground"}>Thinking</Text>
        <Text className="font-sans text-footnote text-label-secondary" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Switch value={isOn} onValueChange={onToggle} disabled={isDisabled} accessibilityLabel="Thinking" testID="attach-think-switch" />
    </View>
  );
}

export const AttachTile = React.memo(AttachTileImpl);
export const ThinkingRow = React.memo(ThinkingRowImpl);
