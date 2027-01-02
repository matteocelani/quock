// React Native's text, drawn anew when the system text size changes: it keeps a drawn one's old height, so larger text
// was cut in half and smaller text left a gap. Every atom that draws text draws this one.

import React from "react";
import { Text as RNText, type TextProps } from "react-native";
import { useTextScale } from "@/lib/device/textScale";

export function ScaledText(props: TextProps): React.ReactElement {
  return <RNText key={useTextScale().fontScale} {...props} />;
}
