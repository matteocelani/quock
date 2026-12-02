// The picker's quiet states: a centred message with its actions, loading skeleton rows, an inline notice and the
// link card that leads into the Ollama library.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Info from "lucide-react-native/icons/info";
import ArrowDownToLine from "lucide-react-native/icons/arrow-down-to-line";
import { type LucideIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/Pressable";
import { Spinner } from "@/components/ui/Spinner";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface PickerStateAction {
  label: string;
  onPress: () => void;
  isPrimary?: boolean;
  testID?: string;
}
interface PickerStateProps {
  icon: LucideIcon;
  title: string;
  message: string;
  actions: readonly PickerStateAction[];
  testID?: string;
}

// Offline, could not load and no cloud models share one shape: what happened, what still works, what to do next.
export function PickerState({ icon: Icon, title, message, actions, testID }: PickerStateProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="items-center px-6" style={{ paddingVertical: 48, gap: 6 }} testID={testID}>
      <Icon size={iconSize.xl} color={colors.labelSecondary} strokeWidth={strokeWidth.regular} />
      <Text className="font-sans font-semibold text-title-3 text-foreground text-center" style={{ marginTop: 8 }}>
        {title}
      </Text>
      <Text className="font-sans text-callout text-label-secondary text-center">{message}</Text>
      <View className="items-center" style={{ gap: 10, marginTop: 16 }}>
        {actions.map((a) => (
          <Button
            key={a.label}
            variant={a.isPrimary === true ? "primary" : "secondary"}
            size="md"
            onPress={a.onPress}
            testID={a.testID}
          >
            {a.label}
          </Button>
        ))}
      </View>
    </View>
  );
}

const SKELETON_ROWS = 8;
// Grey bars where the rows will be: the list's shape arrives before its content does.
export function ModelSkeleton(): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View style={{ gap: 12 }} testID="model-loading">
      <View className="flex-row items-center justify-center" style={{ gap: 8 }}>
        <Spinner size={16} color={colors.labelSecondary} />
        <Text className="font-sans text-footnote text-label-secondary">Loading models…</Text>
      </View>
      <View
        className="bg-surface-raised-card overflow-hidden"
        style={{ borderRadius: componentLayout.modelPicker.cardRadius, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }}
      >
        {Array.from({ length: SKELETON_ROWS }, (_, i) => (
          <View
            key={i}
            className="flex-row items-center"
            style={{
              minHeight: componentLayout.modelPicker.rowMinHeight,
              paddingHorizontal: componentLayout.modelPicker.rowPadX,
              gap: 12,
              borderBottomWidth: i === SKELETON_ROWS - 1 ? 0 : StyleSheet.hairlineWidth,
              borderBottomColor: colors.separator,
            }}
          >
            <View className="flex-1" style={{ gap: 8 }}>
              <View className="rounded-full bg-fill-tertiary" style={{ height: 12, width: "46%" }} />
              <View className="rounded-full bg-fill-tertiary" style={{ height: 10, width: "72%" }} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

interface PickerNoticeProps {
  text: string;
}
export function PickerNotice({ text }: PickerNoticeProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="flex-row items-center bg-surface-raised-card"
      style={{ gap: 10, padding: 12, paddingLeft: 14, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }}
    >
      <Info size={iconSize.lg} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
      <Text className="flex-1 font-sans text-subhead text-label-secondary">{text}</Text>
    </View>
  );
}

interface LibraryLinkCardProps {
  title: string;
  subtitle: string;
  onPress: () => void;
  testID?: string;
}
// "Get more models" and "Search the Ollama library": a tinted row that opens the download list.
export function LibraryLinkCard({ title, subtitle, onPress, testID }: LibraryLinkCardProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="bg-surface-raised-card overflow-hidden"
      style={{ borderRadius: componentLayout.modelPicker.cardRadius, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }}
    >
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} testID={testID}>
        <View className="flex-row items-center" style={{ minHeight: 60, paddingHorizontal: 14, paddingVertical: 12, gap: 12 }}>
          <ArrowDownToLine size={iconSize.xl} color={colors.primary} strokeWidth={strokeWidth.bold} />
          <View className="flex-1" style={{ gap: 1 }}>
            <Text className="font-sans font-semibold text-headline text-primary">{title}</Text>
            <Text className="font-sans text-footnote text-label-secondary">{subtitle}</Text>
          </View>
          <ChevronRight size={iconSize.lg} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
        </View>
      </Pressable>
    </View>
  );
}
