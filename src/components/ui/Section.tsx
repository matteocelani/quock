// Grouped list block of a pushed page: an uppercase label, the rounded card of rows with hairlines between them, and a footnote.

import React, { Children, createContext, isValidElement, type ReactNode } from "react";
import { Text, View } from "react-native";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";

// True for a row under a separator: the frames count that stroke into a row taller than the 52pt minimum.
export const RowSeparatorContext = createContext(false);

export interface SectionProps {
  label?: string;
  /** Plain secondary text on the label's right edge ("5 of 50"). */
  labelAside?: string;
  /** Draw the aside in the label's own uppercase style ("41.2 GB FREE"), as the model sheet does. */
  isAsideLabel?: boolean;
  children: ReactNode;
  /** Explanatory footnote under the card, on the same inset as the label: a string, or a node that holds a link. */
  footer?: ReactNode;
  /** Wrap children in the card. Defaults to true. */
  card?: boolean;
  /** On a sheet or the drawer: the card steps up to the raised card, as .q-sheet redefines --q-surface. */
  isRaised?: boolean;
  /** False for rows that draw their own (inset) separators. */
  hasSeparators?: boolean;
  /** Label to card, where a surface spaces it apart from a pushed page's 7 (the model sheet's groups take 8). */
  labelGap?: number;
  testID?: string;
}

function SectionImpl({
  label,
  labelAside,
  isAsideLabel = false,
  children,
  footer,
  card = true,
  isRaised = false,
  hasSeparators = true,
  labelGap,
  testID,
}: SectionProps): React.ReactElement {
  const colors = useThemeColors();
  const isLargeText = useIsLargeText();
  const layout = componentLayout.listSection;
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View
      style={{ gap: labelGap ?? (isLargeText ? layout.labelGapLarge : layout.labelGap) }}
      testID={testID}
    >
      {label ? (
        <View
          // Wraps only when the two no longer fit side by side (accessibility text sizes).
          className="flex-row flex-wrap items-center justify-between"
          style={{ paddingHorizontal: layout.insetX }}
        >
          <Text
            className="font-sans font-semibold text-footnote uppercase text-label-secondary"
            style={{ letterSpacing: layout.labelTracking }}
          >
            {label}
          </Text>
          {labelAside ? (
            <Text
              className={isAsideLabel ? "font-sans font-semibold text-footnote uppercase text-label-secondary" : "font-sans text-footnote text-label-secondary"}
              style={isAsideLabel ? { letterSpacing: layout.labelTracking } : undefined}
            >
              {labelAside}
            </Text>
          ) : null}
        </View>
      ) : null}
      {card ? (
        <View
          className={isRaised ? "bg-surface-raised-card overflow-hidden" : "bg-card overflow-hidden"}
          style={{
            borderRadius: layout.cardRadius,
            borderWidth: layout.stroke,
            borderColor: colors.separator,
          }}
        >
          {/* Rows start under the outline, not inside it, so each sits on the 52pt pitch the frames draw. */}
          <View style={{ marginTop: -layout.stroke, paddingBottom: layout.stroke }}>
            {rows.map((row, index) => (
              <View key={row.key ?? index}>
                <RowSeparatorContext.Provider value={hasSeparators && index > 0}>{row}</RowSeparatorContext.Provider>
                {hasSeparators && index > 0 ? (
                  <View
                    pointerEvents="none"
                    className="absolute left-0 right-0 top-0"
                    style={{ height: layout.stroke, backgroundColor: colors.separator }}
                  />
                ) : null}
              </View>
            ))}
          </View>
        </View>
      ) : (
        <View>{children}</View>
      )}
      {typeof footer === "string" ? (
        <Text
          className="font-sans text-footnote text-label-secondary"
          style={{ paddingHorizontal: layout.insetX }}
        >
          {footer}
        </Text>
      ) : footer !== undefined && footer !== null ? (
        <View style={{ paddingHorizontal: layout.insetX }}>{footer}</View>
      ) : null}
    </View>
  );
}

export const Section = React.memo(SectionImpl);
