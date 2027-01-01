import React from "react";
import { View } from "react-native";
import { HStack } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import { macModelsFoot } from "@/lib/design/tokens/components/macModels";
import { macWindow } from "@/lib/design/tokens/components/mac";

export interface MacModelsFootProps {
  leading: string;
  trailing?: string;
}

// The bar under a table: what is listed, and what of it is in memory.
export function MacModelsFoot({ leading, trailing = "" }: MacModelsFootProps): React.ReactElement {
  return (
    <View>
      <View className="bg-border" style={{ height: macWindow.hairline }} />
      <HStack justify="between" style={{ height: macModelsFoot.height, paddingHorizontal: macModelsFoot.padX }}>
        <Text variant="subhead" tone="muted">
          {leading}
        </Text>
        <Text variant="subhead" tone="muted">
          {trailing}
        </Text>
      </HStack>
    </View>
  );
}
