import React from "react";
import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import { macTag, macWindow } from "@/lib/design/tokens/components/mac";

export interface MacTagProps {
  label: string;
  // On a row filled with the accent: outlined in this ink instead of washed.
  ink?: string;
}

// A quiet word beside a name: "Default", "In use".
export function MacTag({ label, ink }: MacTagProps): React.ReactElement {
  return (
    <View
      className={ink === undefined ? "justify-center bg-fill-tertiary" : "justify-center"}
      style={{
        height: macTag.height,
        paddingHorizontal: macTag.padX,
        borderRadius: macTag.radius,
        ...(ink === undefined ? {} : { borderWidth: macWindow.hairline, borderColor: ink }),
      }}
    >
      <Text variant="subhead" tone="muted" numberOfLines={1} {...(ink === undefined ? {} : { style: { color: ink } })}>
        {label}
      </Text>
    </View>
  );
}
