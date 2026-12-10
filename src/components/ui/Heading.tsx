// A Text that VoiceOver reads as a heading, so a swipe by headings walks the page.

import React from "react";
import { Text, type TextProps } from "@/components/ui/Text";

export function Heading({ variant = "headline", ...rest }: TextProps): React.ReactElement {
  return <Text {...rest} variant={variant} accessibilityRole="header" />;
}
