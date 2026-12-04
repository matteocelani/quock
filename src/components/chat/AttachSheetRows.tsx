// Presentational parts of the attach panel: the source tiles (Camera, Photos, Files) and the Thinking switch row.

import React from "react";
import { Text, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { ListRow } from "@/components/ui/ListRow";
import { Pressable } from "@/components/ui/Pressable";
import { Switch } from "@/components/ui/Switch";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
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
    >
      {/* The fill and its corners sit on the inner view: Pressable repeats its classes on the scaling layer but not its style.
          The tile grows with the text; its word shrinks to fit the third of the panel rather than being cut. */}
      <View
        className="items-center justify-center bg-fill-tertiary"
        style={{ minHeight: panel.tileHeight, paddingVertical: panel.tilePadY, paddingHorizontal: panel.tilePadX, gap: panel.tileGap, borderRadius: panel.tileRadius }}
      >
        {/* Unavailable keeps its place: the glyph drops to tertiary and the label to secondary, nothing is dimmed whole. */}
        <IconComponent size={iconSize["3xl"]} color={isDisabled ? colors.labelTertiary : colors.foreground} strokeWidth={strokeWidth.medium} />
        <Text
          className={isDisabled ? "font-sans font-medium text-subhead text-label-secondary" : "font-sans font-medium text-subhead text-foreground"}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={panel.labelMinScale}
        >
          {label}
        </Text>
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

// The tools card's row (.q-row): icon box, title with one quiet line, and the switch. An unavailable row stays with its reason.
function ThinkingRowImpl({ icon: IconComponent, isOn, isDisabled, subtitle, onToggle }: ThinkingRowProps): React.ReactElement {
  const colors = useThemeColors();
  const isLarge = useIsLargeText();
  const panel = componentLayout.attachPanel;
  const row = componentLayout.listSection;
  const box = isLarge ? row.iconTileLarge : row.iconTile;
  return (
    <ListRow
      // On the panel's fill the icon box takes the card surface, as the frames draw it.
      leading={
        <View
          className="items-center justify-center bg-card"
          style={{ width: box, height: box, borderRadius: isLarge ? row.iconTileLargeRadius : row.iconTileRadius }}
        >
          <IconComponent size={panel.rowGlyph} color={isDisabled ? colors.labelTertiary : colors.foreground} strokeWidth={strokeWidth.bold} />
        </View>
      }
      label="Thinking"
      subtitle={subtitle}
      bodyGap={panel.rowBodyGap}
      tone={isDisabled ? "muted" : "default"}
      trailing={<Switch value={isOn} onValueChange={onToggle} disabled={isDisabled} accessibilityLabel="Thinking" testID="attach-think-switch" />}
    />
  );
}

export const AttachTile = React.memo(AttachTileImpl);
export const ThinkingRow = React.memo(ThinkingRowImpl);
