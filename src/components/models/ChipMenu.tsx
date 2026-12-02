// The long-press menu on a size chip: the chip lifts, the page dims behind it and a glass menu opens under it, with a
// title line, the actions, and the destructive one after a gap. Rendered in the sheet's overlay slot, so it covers the
// whole display.

import React, { useCallback, useRef, useState } from "react";
import { Pressable as RNPressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { BlurView } from "expo-blur";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Pressable } from "@/components/ui/Pressable";
import { HAIRLINE_ROOM } from "@/components/models/ModelRows";
import { componentLayout } from "@/lib/design/tokens";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";

type ViewRef = React.RefObject<React.ElementRef<typeof View> | null>;

export interface ChipMenuItem {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  isDestructive?: boolean;
}

export interface ChipMenuState {
  rect: { x: number; y: number; width: number; height: number };
  title: string;
  items: readonly ChipMenuItem[];
  // The chip again, drawn lifted (a raised tile with a shadow), exactly where it was.
  chip: React.ReactElement;
}

const MENU_WIDTH = 250;
const MENU_GAP = 10;
const MENU_RADIUS = 22;
const EDGE = 8;

interface ChipMenuProps {
  menu: ChipMenuState | null;
  onDismiss: () => void;
}
export function ChipMenu({ menu, onDismiss }: ChipMenuProps): React.ReactElement | null {
  const colors = useThemeColors();
  const { resolved } = useTheme();
  const { width, height } = useWindowDimensions();
  if (!menu) return null;
  const regular = menu.items.filter((i) => i.isDestructive !== true);
  const destructive = menu.items.filter((i) => i.isDestructive === true);
  const left = Math.max(EDGE, Math.min(menu.rect.x, width - MENU_WIDTH - EDGE));
  // The menu opens below the chip, or above it when there is no room underneath.
  const estimatedHeight = 34 + menu.items.length * 44 + (destructive.length > 0 ? 8 : 0);
  const below = menu.rect.y + menu.rect.height + MENU_GAP;
  const top = below + estimatedHeight > height - EDGE ? Math.max(EDGE, menu.rect.y - MENU_GAP - estimatedHeight) : below;
  const run = (item: ChipMenuItem): void => {
    onDismiss();
    item.onPress();
  };
  const renderItem = (item: ChipMenuItem, index: number): React.ReactElement => {
    const Icon = item.icon;
    const ink = item.isDestructive === true ? colors.destructive : colors.foreground;
    return (
      <Pressable key={item.label} onPress={(): void => run(item)} accessibilityRole="menuitem" accessibilityLabel={item.label}>
        <View
          className="flex-row items-center justify-between"
          style={{
            minHeight: 44,
            paddingHorizontal: 16,
            paddingTop: index === 0 ? 0 : HAIRLINE_ROOM,
            borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: colors.separator,
          }}
        >
          <Text className="font-sans text-body" style={{ color: ink }}>
            {item.label}
          </Text>
          <Icon size={19} color={ink} strokeWidth={2} />
        </View>
      </Pressable>
    );
  };
  return (
    <View style={StyleSheet.absoluteFill} testID="model-chip-menu">
      <RNPressable style={StyleSheet.absoluteFill} onPress={onDismiss} accessibilityLabel="Dismiss menu">
        <BlurView intensity={componentLayout.modelPicker.menuBlur} tint="default" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: componentLayout.glassOrb.tint[resolved].clear }]} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrimExcerpt }]} />
      </RNPressable>
      <View pointerEvents="none" style={{ position: "absolute", left: menu.rect.x, top: menu.rect.y }}>
        {menu.chip}
      </View>
      <GlassOrb variant="regular" borderRadius={MENU_RADIUS} style={{ position: "absolute", left, top, width: MENU_WIDTH }}>
        <View
          className="items-center justify-center"
          style={{
            minHeight: 34,
            paddingTop: 6,
            paddingBottom: 6 + HAIRLINE_ROOM,
            paddingHorizontal: 16,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.separator,
          }}
        >
          <Text className="font-sans text-footnote text-label-secondary text-center" numberOfLines={1}>
            {menu.title}
          </Text>
        </View>
        {regular.map(renderItem)}
        {destructive.length > 0 ? <View className="bg-fill-tertiary" style={{ height: 8 }} /> : null}
        {destructive.map(renderItem)}
      </GlassOrb>
    </View>
  );
}

// A chip that can open the menu: it measures itself where it is on the display when the long press lands.
export interface UseChipMenuResult {
  menu: ChipMenuState | null;
  open: (anchor: ViewRef, config: Omit<ChipMenuState, "rect">) => void;
  close: () => void;
}
export function useChipMenu(): UseChipMenuResult {
  const [menu, setMenu] = useState<ChipMenuState | null>(null);
  const open = useCallback<UseChipMenuResult["open"]>((anchor, config) => {
    anchor.current?.measureInWindow((x, y, width, height) => setMenu({ ...config, rect: { x, y, width, height } }));
  }, []);
  const close = useCallback((): void => setMenu(null), []);
  return { menu, open, close };
}

export function useAnchorRef(): ViewRef {
  return useRef<React.ElementRef<typeof View> | null>(null);
}
