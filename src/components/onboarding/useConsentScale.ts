// Consent at accessibility sizes: past AX1 the page stacks and its type is set from the AX3 frame, scaled with the user's size.

import React from "react";
import { useWindowDimensions, type TextStyle } from "react-native";
import { componentLayout } from "@/lib/design/tokens";
import { isLargeTextScale } from "@/lib/hooks/useIsLargeText";

export interface ConsentScale {
  isStacked: boolean;
  // The frame's AX3 size and line height at the current text size; undefined below AX1, where the tier classes apply.
  fit: (spec: { fontSize: number; lineHeight: number }) => TextStyle | undefined;
  // A point value from the AX3 frame at the current text size (1:1 below AX1).
  px: (value: number) => number;
}

export function consentScaleFor(fontScale: number): ConsentScale {
  const isStacked = isLargeTextScale(fontScale);
  const k = isStacked ? fontScale / componentLayout.consent.ax.referenceScale : 1;
  return {
    isStacked,
    fit: (spec) =>
      isStacked
        ? {
            fontSize: Math.round(spec.fontSize * k),
            lineHeight: Math.round(spec.lineHeight * k),
          }
        : undefined,
    px: (value) => Math.round(value * k),
  };
}

export function useConsentScale(): ConsentScale {
  const { fontScale } = useWindowDimensions();
  return React.useMemo(() => consentScaleFor(fontScale), [fontScale]);
}
