// The pieces every pane is made of: groups of rows on a wash, with the group's name over it and its footer under it.

import React from "react";
import { View } from "react-native";
import { HStack } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { macWindow } from "@/lib/design/tokens/components/mac";

const { group, row } = macSettings;

export interface SettingsGroupProps {
  label?: string;
  footer?: string;
  // A way out at the end of the footer, as accent text.
  footerAction?: { label: string; onPress: () => void };
  // Rows, each a direct child: a hairline goes between them.
  children: React.ReactNode;
}

export function SettingsGroup({ label, footer, footerAction, children }: SettingsGroupProps): React.ReactElement {
  const rows = React.Children.toArray(children);
  return (
    <View>
      {label !== undefined ? <SettingsGroupLabel>{label}</SettingsGroupLabel> : null}
      <View className="bg-mac-group" style={{ borderRadius: group.radius }}>
        {rows.map((child, index) => (
          <View key={index} style={{ marginHorizontal: group.inset }}>
            {index > 0 ? (
              <View className="absolute inset-x-0 top-0 bg-separator" style={{ height: macWindow.hairline }} />
            ) : null}
            {child}
          </View>
        ))}
      </View>
      {footer !== undefined ? (
        <HStack
          gap={4}
          align="end"
          style={{ paddingTop: group.footerTop, paddingHorizontal: group.inset }}
        >
          <Text variant="subhead" tone="muted" className="shrink">
            {footer}
          </Text>
          {footerAction !== undefined ? (
            <Text
              variant="subhead"
              tone="accent"
              accessibilityRole="button"
              onPress={footerAction.onPress}
            >
              {footerAction.label}
            </Text>
          ) : null}
        </HStack>
      ) : null}
    </View>
  );
}

export interface SettingsGroupLabelProps {
  children: string;
}

export function SettingsGroupLabel({ children }: SettingsGroupLabelProps): React.ReactElement {
  return (
    <Text
      variant="headline"
      accessibilityRole="header"
      style={{ paddingHorizontal: group.inset, paddingBottom: group.labelBottom }}
    >
      {children}
    </Text>
  );
}

export interface SettingsRowProps {
  // Left out on a row that only holds buttons.
  label?: string;
  value?: string;
  dot?: "on" | "off" | null;
  // The control at the end: a pop-up, a switch, buttons.
  children?: React.ReactNode;
  testID?: string;
}

export function SettingsRow({ label, value, dot = null, children, testID }: SettingsRowProps): React.ReactElement {
  const colors = useThemeColors();
  // A row that only reports is read as one: "Version, 0.40.25".
  const isReport = children === undefined && label !== undefined;
  return (
    <HStack
      style={{ height: row.height, gap: row.gap }}
      {...(isReport
        ? { accessible: true, accessibilityLabel: value === undefined ? label : `${label}, ${value}` }
        : {})}
      {...(testID !== undefined ? { testID } : {})}
    >
      {label !== undefined ? <Text numberOfLines={1}>{label}</Text> : null}
      <View className="flex-1" />
      {dot !== null ? (
        <View
          className="rounded-full"
          style={{
            width: macSettings.dot,
            height: macSettings.dot,
            backgroundColor: dot === "on" ? colors.green : colors.labelTertiary,
          }}
        />
      ) : null}
      {value !== undefined ? (
        <Text tone="muted" numberOfLines={1} className="shrink">
          {value}
        </Text>
      ) : null}
      {children}
    </HStack>
  );
}
