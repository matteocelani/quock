// Grouped list block with an optional sentence-case header label.

import React, { type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import clsx from "clsx";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";

export interface SectionProps {
  label?: string;
  children: ReactNode;
  /** Explanatory footnote under the card, on the same inset as the label. */
  footer?: string;
  /** Wrap children in the `bg-surface-raised-card` card. Defaults to true: sections live on the raised sheet page. */
  card?: boolean;
  /** True when the parent already insets its content by the list margin, so the section adds none. */
  isInset?: boolean;
  className?: string;
  testID?: string;
}
function SectionImpl({
  label,
  children,
  footer,
  card = true,
  isInset = false,
  className,
  testID,
}: SectionProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className={clsx("mb-6", className)}
      style={isInset ? undefined : { marginHorizontal: componentLayout.listSection.insetX }}
      testID={testID}
    >
      {label ? (
        // Grouped-list header from the design: footnote semibold uppercase in the secondary tint, on the 16pt inset.
        <Text
          className="font-sans font-semibold text-footnote uppercase text-label-secondary mb-2"
          style={{ marginLeft: componentLayout.listSection.insetX }}
        >
          {label}
        </Text>
      ) : null}
      {card ? (
        // 26pt iOS 27 inset-grouped rounding — exact pt lives in tokens (rounded-* tiers are rem-derived).
        <View
          className="bg-surface-raised-card overflow-hidden"
          style={{
            borderRadius: componentLayout.listSection.cardRadius,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          {children}
        </View>
      ) : (
        <View>{children}</View>
      )}
      {footer ? (
        <Text
          className="font-sans text-footnote text-label-secondary mt-2"
          style={{ marginHorizontal: componentLayout.listSection.insetX }}
        >
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export const Section = React.memo(SectionImpl);
