// Text on the iOS type ramp: a variant, a tone and a weight instead of hand-written classes. A Text inside a Text
// inherits whatever it does not state, as a span does.

import clsx from "clsx";
import React, { createContext, useContext } from "react";
import type { TextProps as RNTextProps } from "react-native";
import { ScaledText } from "@/components/ui/ScaledText";
import { scaledTextStyle } from "@/components/ui/readingType";
import { textScaleCap, type TextScaleCap } from "@/lib/design/tokens/foundation";
import { useReadingScale } from "@/lib/device/readingScale";
import type { Tone } from "@/components/ui/vocabulary";

export type TextVariant =
  | "largeTitle"
  | "title1"
  | "title2"
  | "title3"
  | "headline"
  | "body"
  | "reply"
  | "callout"
  | "subhead"
  | "footnote"
  | "caption1"
  | "caption2"
  // Monospaced, at footnote size: a code block's body.
  | "code";
export type TextTone = Tone | "tertiary";
export type TextWeight = "regular" | "medium" | "semibold" | "bold" | "heavy";
// `fixed` turns Dynamic Type off, for text whose caller sets the size from the text scale itself.
export type TextCap = TextScaleCap | "fixed";

export interface TextProps extends Omit<RNTextProps, "allowFontScaling" | "maxFontSizeMultiplier"> {
  variant?: TextVariant;
  tone?: TextTone;
  // Defaults to the variant's own weight: semibold for headline, regular for the rest.
  weight?: TextWeight;
  cap?: TextCap;
  // Monospaced at the variant's own size (inline code); `variant="code"` is always monospaced.
  isMonospaced?: boolean;
  // Layout only (flex, self, margin, padding, text-align, italic): ink, family, weight and size are the props above,
  // since the atom's own classes outrank a caller's in NativeWind's order (check-ledger: text-type-class).
  className?: string;
  children?: React.ReactNode;
}

const VARIANT_CLASSES: Record<TextVariant, string> = {
  largeTitle: "text-large-title",
  title1: "text-title-1",
  title2: "text-title-2",
  title3: "text-title-3",
  headline: "text-headline",
  body: "text-body",
  reply: "text-reply",
  callout: "text-callout",
  subhead: "text-subhead",
  footnote: "text-footnote",
  caption1: "text-caption-1",
  caption2: "text-caption-2",
  code: "text-footnote",
};

// One primary ink: `foreground` is what the design's --q-label resolves to; `label` (#000) is not the design's.
const TONE_CLASSES: Record<TextTone, string> = {
  default: "text-foreground",
  muted: "text-label-secondary",
  tertiary: "text-label-tertiary",
  accent: "text-primary",
  destructive: "text-destructive",
};

const WEIGHT_CLASSES: Record<TextWeight, string> = {
  regular: "font-normal",
  medium: "font-medium",
  semibold: "font-semibold",
  bold: "font-bold",
  heavy: "font-extrabold",
};

const VARIANT_WEIGHTS: Partial<Record<TextVariant, TextWeight>> = { headline: "semibold" };

const NestedTextContext = createContext<boolean>(false);

function capProps(cap: TextCap | undefined): Pick<RNTextProps, "allowFontScaling" | "maxFontSizeMultiplier"> {
  if (cap === undefined) return {};
  if (cap === "fixed") return { allowFontScaling: false };
  return { maxFontSizeMultiplier: textScaleCap[cap] };
}

export function Text({
  variant,
  tone,
  weight,
  cap,
  isMonospaced = false,
  className,
  children,
  ...rest
}: TextProps): React.ReactElement {
  const isNested = useContext(NestedTextContext);
  const readingScale = useReadingScale();
  const resolvedVariant = variant ?? (isNested ? undefined : "body");
  const resolvedTone = tone ?? (isNested ? undefined : "default");
  const resolvedWeight = weight ?? (resolvedVariant !== undefined ? VARIANT_WEIGHTS[resolvedVariant] : undefined);
  const hasElements = typeof children === "object" && children !== null;
  return (
    <ScaledText
      {...rest}
      {...(readingScale === 1 ? {} : { style: scaledTextStyle(resolvedVariant, rest.style, readingScale) })}
      {...capProps(cap)}
      className={clsx(
        // Not both: font-sans outranks font-mono in NativeWind's class order. A nested span inherits the family unless mono.
        isMonospaced || resolvedVariant === "code"
          ? "font-mono"
          : !isNested && "font-sans",
        resolvedVariant !== undefined && VARIANT_CLASSES[resolvedVariant],
        resolvedWeight !== undefined && WEIGHT_CLASSES[resolvedWeight],
        resolvedTone !== undefined && TONE_CLASSES[resolvedTone],
        className,
      )}
    >
      {hasElements && !isNested ? <NestedTextContext.Provider value>{children}</NestedTextContext.Provider> : children}
    </ScaledText>
  );
}
