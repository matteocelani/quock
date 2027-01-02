export interface NativeTextStyle {
  fontSize: number;
  lineHeight: number;
  weight: "regular" | "medium" | "semibold" | "bold";
  // On top of the system font's own tracking, which the React tree has alone.
  kern: number;
  spacingAfter: number;
  spacingBefore?: number;
  color: "label" | "secondary";
  markerWidth?: number;
  markerInset?: number;
  markerWeight?: "regular" | "heavy";
}

// Numeric mirrors of Tailwind's iOS ramp for native text and input styles.
export const typeRamp = {
  title2: { fontSize: 22, lineHeight: 28 },
  title3: { fontSize: 20, lineHeight: 25 },
  headline: { fontSize: 17, lineHeight: 22 },
  body: { fontSize: 17, lineHeight: 22 },
  callout: { fontSize: 16, lineHeight: 21 },
  subhead: { fontSize: 15, lineHeight: 20 },
} as const;

const NATIVE_BLOCK_GAP = 12;
const NATIVE_HEADING_TOP = 4;
// The ordered column holds "9."; a list that reaches "10." takes the wide one on every item, so its text stays aligned.
const NATIVE_ORDERED = {
  fontSize: typeRamp.body.fontSize,
  lineHeight: 24,
  weight: "regular",
  kern: 0,
  spacingAfter: NATIVE_BLOCK_GAP,
  color: "label",
  markerWidth: 25,
} as const;

// Mirrors the Markdown tiers so UITextView sets the same sizes, leading and gaps as the React tree.
export const nativeText = {
  codeFontSize: 15,
  // The first face of `font-mono`, which the React tree draws code in.
  codeFontFamily: "Menlo",
  blockGap: NATIVE_BLOCK_GAP,
  headingTop: NATIVE_HEADING_TOP,
  listGap: 4,
  styles: {
    body: {
      fontSize: typeRamp.body.fontSize,
      lineHeight: 24,
      weight: "regular",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      color: "label",
    },
    // Display math gets a taller line so superscripts clear the line above.
    math: {
      fontSize: typeRamp.body.fontSize,
      lineHeight: 26,
      weight: "regular",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      color: "label",
    },
    quote: {
      fontSize: typeRamp.body.fontSize,
      lineHeight: 24,
      weight: "regular",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      color: "secondary",
    },
    bullet: {
      fontSize: typeRamp.body.fontSize,
      lineHeight: 24,
      weight: "regular",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      color: "label",
      markerWidth: 22,
      // Puts the bullet on the dot that the React tree draws while the reply is written.
      markerInset: 5.25,
      markerWeight: "heavy",
    },
    ordered: NATIVE_ORDERED,
    orderedWide: { ...NATIVE_ORDERED, markerWidth: 36 },
    heading1: {
      fontSize: typeRamp.title2.fontSize,
      lineHeight: typeRamp.title2.lineHeight,
      weight: "bold",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      spacingBefore: NATIVE_HEADING_TOP,
      color: "label",
    },
    heading2: {
      fontSize: typeRamp.title3.fontSize,
      lineHeight: typeRamp.title3.lineHeight,
      weight: "semibold",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      spacingBefore: NATIVE_HEADING_TOP,
      color: "label",
    },
    heading3: {
      fontSize: typeRamp.headline.fontSize,
      lineHeight: typeRamp.headline.lineHeight,
      weight: "semibold",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      spacingBefore: NATIVE_HEADING_TOP,
      color: "label",
    },
    heading4: {
      fontSize: typeRamp.callout.fontSize,
      lineHeight: typeRamp.callout.lineHeight,
      weight: "semibold",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      spacingBefore: NATIVE_HEADING_TOP,
      color: "label",
    },
    heading5: {
      fontSize: typeRamp.subhead.fontSize,
      lineHeight: typeRamp.subhead.lineHeight,
      weight: "semibold",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      spacingBefore: NATIVE_HEADING_TOP,
      color: "label",
    },
    heading6: {
      fontSize: typeRamp.subhead.fontSize,
      lineHeight: typeRamp.subhead.lineHeight,
      weight: "semibold",
      kern: 0,
      spacingAfter: NATIVE_BLOCK_GAP,
      spacingBefore: NATIVE_HEADING_TOP,
      color: "secondary",
    },
  },
} as const satisfies {
  codeFontSize: number;
  codeFontFamily: string;
  blockGap: number;
  headingTop: number;
  listGap: number;
  styles: Record<string, NativeTextStyle>;
};
export type NativeTextStyleKey = keyof typeof nativeText.styles;

// The italic serif accent word in the onboarding headlines.
export const typeAccent = {
  iosFamily: "Georgia",
  fallbackFamily: "serif",
  letterSpacing: -0.4,
} as const;
