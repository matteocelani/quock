// Row presets over ListRow, so a screen names the kind of row instead of its geometry. list = a grouped list's row
// (inside a Section) · card = one row on its own raised card · fact = a row stating one fact over its line (How it
// works) · notice = .q-notice · sheet = a two-line row on a sheet's or panel's card · drawer = a drawer list's row ·
// profile = the account row under a list. Every preset hands its ref to the row's outer view, for a menu's anchor.

import { type LucideIcon } from "lucide-react-native";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import React from "react";
import { View, type AccessibilityState } from "react-native";
import { ListRow, type ListRowProps } from "@/components/patterns/ListRow";
import { RowFrame } from "@/components/patterns/RowFrame";
import { Section } from "@/components/patterns/Section";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export type RowPreset = "list" | "card" | "fact" | "notice" | "sheet" | "drawer" | "profile";

type RowContent = Omit<ListRowProps, "preset" | "size">;

export interface ContentRowProps extends RowContent {
  preset?: Exclude<RowPreset, "drawer">;
  // A list row's tier: sm a one-line fact row (Memory), md the 52pt settings row, lg a row whose subtitle runs several
  // lines (Text Actions). A card row takes sm or md: md leads a list (Get more models), sm follows results.
  size?: "sm" | "md" | "lg";
}

// A drawer row holds its own content (a title and its marks, a search hit, a placeholder bar) in the drawer's frame.
export interface DrawerRowProps {
  preset: "drawer";
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  // Two lines (a message hit) keep the list's 44pt rhythm around them.
  lines?: 1 | 2;
  // False where a swipeable card around the row holds the drawer inset itself.
  isInset?: boolean;
  testID?: string;
}

export type RowProps = ContentRowProps | DrawerRowProps;

export const Row = React.forwardRef<View, RowProps>(function Row(props, ref) {
  if (props.preset === "drawer") return <DrawerRow {...props} ref={ref} />;
  const { preset = "list", size = "md", ...content } = props;
  if (preset === "notice")
    return <NoticeBody ref={ref} icon={content.icon} label={content.label} testID={content.testID} accessibilityLabel={content.accessibilityLabel} />;
  if (preset === "profile") return <ProfileBody ref={ref} {...content} />;
  if (preset === "card") {
    return (
      <Section isRaised hasSeparators={false}>
        <ListRow ref={ref} subtitleLines={1} {...content} preset="card" size={size} />
      </Section>
    );
  }
  return <ListRow ref={ref} {...content} preset={preset} size={size} />;
});

const DrawerRow = React.forwardRef<View, DrawerRowProps>(function DrawerRow(
  { children, onPress, onLongPress, accessibilityLabel, accessibilityState, lines = 1, isInset = true, testID },
  ref,
) {
  return (
    <RowFrame
      ref={ref}
      preset="drawer"
      body={children}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      lines={lines}
      isInset={isInset}
      testID={testID}
    />
  );
});

// The account row at the foot of the drawer: a leading avatar, the name over one quiet line, and a chevron, since the
// whole row opens the account's page.
const ProfileBody = React.forwardRef<View, RowContent>(function ProfileBody(
  { leading, label, subtitle, onPress, accessibilityLabel, testID },
  ref,
) {
  const colors = useThemeColors();
  return (
    <RowFrame
      ref={ref}
      preset="profile"
      leading={leading}
      body={
        <>
          <Text weight="semibold" numberOfLines={1}>
            {label}
          </Text>
          {subtitle ? (
            <Text variant="footnote" tone="muted" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </>
      }
      trailing={<Icon icon={ChevronRight} size="lg" stroke="heavy" color={colors.labelTertiary} />}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${label}, ${subtitle}` : label)}
      testID={testID}
    />
  );
});

interface NoticeBodyProps {
  icon?: LucideIcon;
  label: string;
  testID?: string;
  accessibilityLabel?: string;
}

// Its own rounded surface, the glyph bare in secondary label and the text as a wrapping subhead; not pressable and not
// inside a Section.
const NoticeBody = React.forwardRef<View, NoticeBodyProps>(function NoticeBody({ icon, label, testID, accessibilityLabel }, ref) {
  const layout = componentLayout.listSection;
  return (
    <RowFrame
      ref={ref}
      preset="notice"
      leading={
        icon ? (
          <View style={{ paddingTop: layout.noticeGlyphTop }}>
            <Icon icon={icon} size={layout.noticeGlyph} stroke="row" tone="muted" />
          </View>
        ) : null
      }
      body={
        <Text variant="subhead" tone="muted" className="flex-1">
          {label}
        </Text>
      }
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
    />
  );
});
