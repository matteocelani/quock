// Presentational parts of the attach panel: the source tiles (Camera, Photos, Files) and the Thinking switch row.

import React from "react";
import { View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { Row } from "@/components/patterns/Row";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Switch } from "@/components/ui/Switch";
import { Text } from "@/components/ui/Text";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, motion } from "@/lib/design/tokens";
import { textScaleCap } from "@/lib/design/tokens/foundation";
import { typeRamp } from "@/lib/design/tokens/type";

interface AttachTileProps {
  icon: LucideIcon;
  label: string;
  isDisabled?: boolean;
  onPress: () => void;
}

function AttachTileImpl({ icon: IconComponent, label, isDisabled = false, onPress }: AttachTileProps): React.ReactElement {
  const colors = useThemeColors();
  const { fontScale } = useTextScale();
  const panel = componentLayout.attachPanel;
  // Pixel snapping can leave a box a hair short of its line, and a word that shrinks to fit then drops to React Native's 4pt.
  const labelHeight = typeRamp.subhead.lineHeight * Math.min(fontScale, textScaleCap.control) + panel.labelSlack;
  return (
    // Not Pressable's `disabled`: that dims the whole tile, where the frames keep its fill and quiet only the glyph and label.
    <Pressable
      {...(isDisabled ? {} : { onPress })}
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
        <Icon icon={IconComponent} size="3xl" stroke="medium" color={isDisabled ? colors.labelTertiary : colors.foreground} />
        <Text
          variant="subhead"
          weight="medium"
          tone={isDisabled ? "muted" : "default"}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={panel.labelMinScale}
          cap="control"
          style={{ minHeight: labelHeight }}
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
  const { isLarge } = useTextScale();
  const panel = componentLayout.attachPanel;
  const row = componentLayout.listSection;
  const box = isLarge ? row.ax.iconTile : row.iconTile;
  return (
    <Row
      preset="sheet"
      // On the panel's fill the icon box takes the card surface, as the frames draw it.
      leading={
        <View
          className="items-center justify-center bg-card"
          style={{ width: box, height: box, borderRadius: isLarge ? row.ax.iconTileRadius : row.iconTileRadius }}
        >
          <Icon icon={IconComponent} size={panel.rowGlyph} color={isDisabled ? colors.labelTertiary : colors.foreground} />
        </View>
      }
      label="Thinking"
      subtitle={subtitle}
      // The panel is a compact control: its text stops where the composer's toggles do, so it fits above the card at AX sizes.
      textCap="control"
      tone={isDisabled ? "muted" : "default"}
      trailing={<Switch isOn={isOn} onValueChange={onToggle} isDisabled={isDisabled} accessibilityLabel="Thinking" testID="attach-think-switch" />}
    />
  );
}

export const AttachTile = React.memo(AttachTileImpl);
export const ThinkingRow = React.memo(ThinkingRowImpl);
