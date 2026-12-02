// Grouped list block of a pushed page: an uppercase label, the rounded card of rows with hairlines between them, and a footnote.

import React, { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";

export interface SectionProps {
  label?: string;
  /** Plain secondary text on the label's right edge ("5 of 50"). */
  labelAside?: string;
  children: ReactNode;
  /** Explanatory footnote under the card, on the same inset as the label. */
  footer?: string;
  /** Wrap children in the card. Defaults to true. */
  card?: boolean;
  testID?: string;
}

function SectionImpl({
  label,
  labelAside,
  children,
  footer,
  card = true,
  testID,
}: SectionProps): React.ReactElement {
  const colors = useThemeColors();
  const isLargeText = useIsLargeText();
  const layout = componentLayout.listSection;
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View
      style={{ gap: isLargeText ? layout.labelGapLarge : layout.labelGap }}
      testID={testID}
    >
      {label ? (
        <View
          className="flex-row items-center justify-between"
          style={{ paddingHorizontal: layout.insetX }}
        >
          <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary">
            {label}
          </Text>
          {labelAside ? (
            <Text className="font-sans text-footnote text-label-secondary">{labelAside}</Text>
          ) : null}
        </View>
      ) : null}
      {card ? (
        <View
          className="bg-card overflow-hidden"
          style={{
            borderRadius: layout.cardRadius,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          {rows.map((row, index) => (
            <View
              key={row.key ?? index}
              style={
                index > 0
                  ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }
                  : undefined
              }
            >
              {row}
            </View>
          ))}
        </View>
      ) : (
        <View>{children}</View>
      )}
      {footer ? (
        <Text
          className="font-sans text-footnote text-label-secondary"
          style={{ paddingHorizontal: layout.insetX }}
        >
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export const Section = React.memo(SectionImpl);
