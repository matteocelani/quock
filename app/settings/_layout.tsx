// Settings is a stack of pushed pages with no native header: each page draws its own back orb and title. The model
// picker is mounted here too, because Default model and On-device models open it over the page.

import { Stack } from "expo-router";
import React from "react";
import { View } from "react-native";
import { ModelPickerSheet } from "@/components/models/ModelPickerSheet";
import { useUIStore } from "@/lib/stores/ui.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export default function SettingsLayout(): React.ReactElement {
  const colors = useThemeColors();
  const isModelPickerOpen = useUIStore((s) => s.modelPickerOpen);
  const closeModelPicker = useUIStore((s) => s.closeModelPicker);
  return (
    <View className="flex-1 bg-background">
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
      <ModelPickerSheet visible={isModelPickerOpen} onClose={closeModelPicker} chatId={null} />
    </View>
  );
}
