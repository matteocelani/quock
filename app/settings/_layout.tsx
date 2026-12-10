// Settings is a stack of pushed pages with no native header: each page draws its own back orb and title. The model
// picker that Default model and On-device models open is the window's, drawn by ChatOverlays.

import { Stack } from "expo-router";
import React from "react";
import { View } from "react-native";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export default function SettingsLayout(): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="flex-1 bg-background">
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
    </View>
  );
}
