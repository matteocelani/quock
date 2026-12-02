import React from "react";
import { Text, View } from "react-native";

export const previews: Record<string, () => React.ReactElement> = {
  "Example frame": () => (
    <View className="flex-1 items-center justify-center bg-background">
      <Text className="text-foreground">Example</Text>
    </View>
  ),
};
