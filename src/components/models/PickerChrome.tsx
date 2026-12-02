// What sits above the list in the model sheet: the head (× or back, title), the Local | Cloud control and the search.

import React from "react";
import { Text, TextInput, View } from "react-native";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import CircleX from "lucide-react-native/icons/circle-x";
import SearchIcon from "lucide-react-native/icons/search";
import X from "lucide-react-native/icons/x";
import { Pressable } from "@/components/ui/Pressable";
import { useSheetMetrics } from "@/components/models/ModelRows";
import { boxShadow } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

interface PickerHeadProps {
  title: string;
  // "back" on Get More Models, which is a page inside the sheet; "close" everywhere else.
  leading: "close" | "back";
  onLeading: () => void;
}
export function PickerHead({ title, leading, onLeading }: PickerHeadProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const Icon = leading === "back" ? ChevronLeft : X;
  return (
    <View className="flex-row items-center justify-between" style={{ minHeight: m.closeSize + 4, gap: 8 }}>
      <Pressable
        onPress={onLeading}
        accessibilityLabel={leading === "back" ? "Back" : "Close"}
        testID={leading === "back" ? "model-library-back" : "model-close"}
      >
        <View
          className="items-center justify-center rounded-full bg-fill-tertiary"
          style={{ width: m.closeSize, height: m.closeSize }}
        >
          <Icon size={leading === "back" ? 20 : 18} color={colors.labelSecondary} strokeWidth={2.2} />
        </View>
      </Pressable>
      <Text className="font-sans font-semibold text-headline text-foreground" numberOfLines={1}>
        {title}
      </Text>
      <View style={{ width: m.closeSize, height: m.closeSize }} />
    </View>
  );
}

export type PickerTab = "local" | "cloud";
interface PickerSegmentProps {
  tab: PickerTab;
  // A count is left out while it is not known (the cloud list is loading).
  localCount: number | null;
  cloudCount: number | null;
  onChange: (tab: PickerTab) => void;
}
export function PickerSegment({ tab, localCount, cloudCount, onChange }: PickerSegmentProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const items: { value: PickerTab; label: string; count: number | null }[] = [
    { value: "local", label: "Local", count: localCount },
    { value: "cloud", label: "Cloud", count: cloudCount },
  ];
  return (
    <View
      className="flex-row rounded-full bg-fill-tertiary"
      style={{ height: m.segmentHeight, padding: m.segmentInset }}
      testID="model-tabs"
    >
      {items.map((item) => {
        const isOn = item.value === tab;
        return (
          <View key={item.value} className="flex-1">
            <Pressable
              onPress={(): void => onChange(item.value)}
              scale={1}
              accessibilityRole="tab"
              accessibilityState={{ selected: isOn }}
              accessibilityLabel={item.count === null ? item.label : `${item.label}, ${item.count}`}
              testID={`model-tab-${item.value}`}
            >
              <View
                className={isOn ? "flex-row items-center justify-center rounded-full bg-segmented-selected" : "flex-row items-center justify-center rounded-full"}
                style={{
                  height: m.segmentHeight - m.segmentInset * 2,
                  gap: 6,
                  ...(isOn ? { boxShadow: boxShadow.control } : {}),
                }}
              >
                <Text
                  className="font-sans font-medium text-subhead"
                  style={{ color: isOn ? colors.foreground : colors.labelSecondary }}
                >
                  {item.label}
                </Text>
                {item.count !== null ? (
                  <Text className="font-sans font-medium text-subhead text-label-secondary">{item.count}</Text>
                ) : null}
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

interface PickerSearchProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  // Dimmed and inert while there is nothing to search (offline, loading).
  isDisabled?: boolean;
  autoFocus?: boolean;
  testID?: string;
}
export function PickerSearch({
  value,
  onChangeText,
  placeholder,
  isDisabled = false,
  autoFocus = false,
  testID,
}: PickerSearchProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  return (
    <View
      className="flex-row items-center rounded-full bg-fill-tertiary"
      style={{
        height: m.searchHeight,
        paddingLeft: m.searchPadX,
        paddingRight: 10,
        gap: 8,
        opacity: isDisabled ? 0.55 : 1,
      }}
    >
      <SearchIcon size={m.searchIcon} color={colors.labelTertiary} strokeWidth={2} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.labelTertiary}
        editable={!isDisabled}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        className="flex-1 font-sans text-body text-foreground"
        style={{ paddingVertical: 0 }}
        testID={testID}
      />
      {value.length > 0 ? (
        <Pressable onPress={(): void => onChangeText("")} accessibilityLabel="Clear search" testID={`${testID ?? "model-search"}-clear`}>
          <CircleX size={m.searchIcon} color={colors.labelTertiary} strokeWidth={2} />
        </Pressable>
      ) : null}
    </View>
  );
}
