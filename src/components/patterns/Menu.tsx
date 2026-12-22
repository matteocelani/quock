// The design's .q-menu family: the glass context and pull-down menu, and the edit-menu bar shaped like iOS's selection
// menu. Placement, backdrop and dismissal live in MenuLayer; iOS's own native menus never come through here.

// design: 00-components.html#Components · Menus

import React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Check from "lucide-react-native/icons/check";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { type LucideIcon } from "lucide-react-native";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";
import type { Tone } from "@/components/ui/vocabulary";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useTextScale } from "@/lib/device/textScale";
import { baseAnimationDurationMs, springEasing } from "@/lib/design/motion";
import { componentLayout, timingsNamed } from "@/lib/design/tokens";
import { textScaleCap } from "@/lib/design/tokens/foundation";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const M = componentLayout.menu;
const BAR = componentLayout.glassBar;
// One home for the bar height: consumers anchor against this instead of re-deriving it from the internals.
export const MENU_BAR_HEIGHT = BAR.height;
const BAR_ACTION_HEIGHT = BAR.height - BAR.padY * 2;

export interface MenuAction {
  label: string;
  // The glyph on the trailing edge of the row.
  icon?: LucideIcon;
  onPress: () => void;
  tone?: Extract<Tone, "default" | "destructive">;
  // Defined on a picker's rows: draws the leading check column, ticked on the current choice.
  isChecked?: boolean;
  isDisabled?: boolean;
  accessibilityLabel?: string;
}

// Rows of one group, hairlines between them; groups are set apart by the 8pt band.
export type MenuSection = readonly MenuAction[];

export interface MenuProps {
  sections: readonly MenuSection[];
  // The footnote line naming what the menu acts on.
  title?: string;
  width?: number;
  style?: ViewStyle;
  testID?: string;
}

// Large text widens the menu, up to the display less its insets, so labels wrap by word, not by letter.
export function useMenuWidth(width: number = M.width): number {
  const { display } = useDevice().regions;
  const grown = width * useGlyphScale();
  return Math.min(display.width - M.sideInset * 2, grown);
}

// The trailing glyph and the check grow with the text, as SF Symbols do.
function useGlyphScale(): number {
  return Math.min(Math.max(useTextScale().fontScale, 1), textScaleCap.menu);
}

// iOS fills the row under the finger; ours fades the same fill tier in for the press.
function usePressTint(): {
  tintStyle: ReturnType<typeof useAnimatedStyle<ViewStyle>>;
  onPressIn: () => void;
  onPressOut: () => void;
} {
  const pressed = useSharedValue(0);
  const tintStyle = useAnimatedStyle<ViewStyle>(() => ({ opacity: pressed.value }));
  return {
    tintStyle,
    onPressIn: (): void => {
      pressed.value = withTiming(1, { duration: timingsNamed.press, easing: springEasing });
    },
    onPressOut: (): void => {
      pressed.value = withTiming(0, { duration: baseAnimationDurationMs, easing: springEasing });
    },
  };
}

interface HairlineProps {
  isVertical?: boolean;
}

function Hairline({ isVertical = false }: HairlineProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      pointerEvents="none"
      style={
        isVertical
          ? { width: StyleSheet.hairlineWidth, alignSelf: "stretch", marginVertical: BAR.dividerInsetY, backgroundColor: colors.separator }
          : // Laid over the row's top edge, as the frames draw it: rows keep their 44pt pitch.
            { position: "absolute", top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.separator }
      }
    />
  );
}

interface MenuRowProps {
  action: MenuAction;
  hasCheckColumn: boolean;
  hasHairline: boolean;
}

function MenuRow({ action, hasCheckColumn, hasHairline }: MenuRowProps): React.ReactElement {
  const colors = useThemeColors();
  const { tintStyle, onPressIn, onPressOut } = usePressTint();
  const { label, icon, tone = "default", isChecked = false, isDisabled = false } = action;
  const ink = tone === "destructive" ? colors.destructive : colors.foreground;
  const glyph = useGlyphScale();
  return (
    // scale locked to 1: a press tint under a scaling child diverges at the edges on Fabric (AGENTS.md §Platform notes).
    <Pressable
      scale={1}
      onPress={action.onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      isDisabled={isDisabled}
      accessibilityRole="menuitem"
      accessibilityLabel={action.accessibilityLabel ?? label}
      accessibilityState={hasCheckColumn ? { selected: isChecked, disabled: isDisabled } : { disabled: isDisabled }}
    >
      <HStack style={{ minHeight: M.itemHeight, paddingHorizontal: M.itemPadX, paddingVertical: M.itemPadY, gap: M.checkGap }}>
        <Animated.View pointerEvents="none" className="bg-fill-tertiary" style={[StyleSheet.absoluteFill, tintStyle]} />
        {hasHairline ? <Hairline /> : null}
        {hasCheckColumn ? (
          <View style={{ width: M.checkWidth * glyph }}>
            {isChecked ? <Icon icon={Check} size={M.checkWidth * glyph} color={ink} stroke="max" /> : null}
          </View>
        ) : null}
        <Text tone={tone} cap="menu" className="flex-1">
          {label}
        </Text>
        {icon ? <Icon icon={icon} size={M.iconSize * glyph} color={ink} stroke="row" /> : null}
      </HStack>
    </Pressable>
  );
}

function MenuImpl({ sections, title, width = M.width, style, testID }: MenuProps): React.ReactElement {
  const colors = useThemeColors();
  const menuWidth = useMenuWidth(width);
  const hasCheckColumn = sections.some((section) => section.some((action) => action.isChecked !== undefined));
  const shown = sections.filter((section) => section.length > 0);
  return (
    <GlassOrb
      variant="regular"
      borderRadius={M.radius}
      accessibilityRole="menu"
      testID={testID}
      style={{ width: menuWidth, ...style }}
    >
      {title !== undefined ? (
        <View
          className="items-center justify-center"
          style={{
            minHeight: M.titleMinHeight,
            paddingVertical: M.titlePadY,
            paddingHorizontal: M.itemPadX,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.separator,
          }}
        >
          <Text variant="footnote" tone="muted" cap="menu" className="text-center" numberOfLines={2}>
            {title}
          </Text>
        </View>
      ) : null}
      {shown.map((section, sectionIndex) => (
        <React.Fragment key={section.map((action) => action.label).join("|")}>
          {sectionIndex > 0 ? <View className="bg-fill-tertiary" style={{ height: M.groupGap }} /> : null}
          {section.map((action, index) => (
            <MenuRow key={action.label} action={action} hasCheckColumn={hasCheckColumn} hasHairline={index > 0} />
          ))}
        </React.Fragment>
      ))}
    </GlassOrb>
  );
}

export const Menu = React.memo(MenuImpl);

// The height a menu will take before it lays out, so it can be placed on its first frame.
export function estimateMenuHeight(sections: readonly MenuSection[], hasTitle: boolean): number {
  const shown = sections.filter((section) => section.length > 0);
  const rows = shown.reduce((sum, section) => sum + section.length, 0);
  return (hasTitle ? M.titleMinHeight : 0) + rows * M.itemHeight + Math.max(0, shown.length - 1) * M.groupGap;
}

export interface MenuBarAction {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
}

export interface MenuBarProps {
  actions: readonly MenuBarAction[];
  // The ‹ and › boxes of a menu with more than one page.
  onPreviousPage?: () => void;
  onNextPage?: () => void;
}

interface MenuBarButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
  children: React.ReactNode;
  isPage?: boolean;
}

function MenuBarButton({ onPress, accessibilityLabel, children, isPage = false }: MenuBarButtonProps): React.ReactElement {
  const { tintStyle, onPressIn, onPressOut } = usePressTint();
  return (
    // haptic off: the long-press that opened the bar already answered the touch.
    <Pressable
      scale={1}
      hasHaptic={false}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="menuitem"
      accessibilityLabel={accessibilityLabel}
    >
      <HStack
        justify="center"
        style={isPage ? { width: BAR.pageWidth, height: BAR_ACTION_HEIGHT } : { height: BAR_ACTION_HEIGHT, paddingHorizontal: BAR.actionPadX }}
      >
        <Animated.View
          pointerEvents="none"
          className="bg-fill-tertiary"
          style={[StyleSheet.absoluteFill, { borderRadius: BAR.actionRadius }, tintStyle]}
        />
        {children}
      </HStack>
    </Pressable>
  );
}

// One glass capsule in the same regular glass as the menu, the actions inline with a hairline between them.
function MenuBarImpl({ actions, onPreviousPage, onNextPage }: MenuBarProps): React.ReactElement {
  return (
    <GlassOrb variant="regular" borderRadius={BAR.radius} accessibilityRole="menubar">
      <HStack style={{ height: BAR.height, paddingHorizontal: BAR.padX, paddingVertical: BAR.padY }}>
        {onPreviousPage ? (
          <>
            <MenuBarButton isPage onPress={onPreviousPage} accessibilityLabel="Previous actions">
              <Icon icon={ChevronLeft} size={BAR.pageIcon} stroke="heavy" />
            </MenuBarButton>
            <Hairline isVertical />
          </>
        ) : null}
        {actions.map((action, index) => (
          <React.Fragment key={action.label}>
            {index > 0 ? <Hairline isVertical /> : null}
            <MenuBarButton onPress={action.onPress} accessibilityLabel={action.accessibilityLabel ?? action.label}>
              <Text variant="subhead" weight="medium" cap="menu" numberOfLines={1}>
                {action.label}
              </Text>
            </MenuBarButton>
          </React.Fragment>
        ))}
        {onNextPage ? (
          <>
            <Hairline isVertical />
            <MenuBarButton isPage onPress={onNextPage} accessibilityLabel="More actions">
              <Icon icon={ChevronRight} size={BAR.pageIcon} stroke="heavy" />
            </MenuBarButton>
          </>
        ) : null}
      </HStack>
    </GlassOrb>
  );
}

export const MenuBar = React.memo(MenuBarImpl);
