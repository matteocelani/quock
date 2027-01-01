import React from "react";
import { View } from "react-native";
import { macField } from "@/lib/design/tokens/components/mac";

export interface FocusRingProps {
  radius: number;
}

// The accent ring around a field that has the keyboard, for the fields of this window that are not a MacField.
export function FocusRing({ radius }: FocusRingProps): React.ReactElement {
  return (
    <View
      pointerEvents="none"
      className="absolute border-primary"
      style={{ inset: -macField.ring, borderWidth: macField.ring, borderRadius: radius, opacity: macField.ringOpacity }}
    />
  );
}
