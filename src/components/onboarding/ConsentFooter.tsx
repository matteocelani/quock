// The pinned foot of Consent: an optional one-line error, the one prominent button, Use On-Device Only and the legal
// links. At AX sizes the foot keeps only the two buttons; the links scroll with the page instead.

import React from "react";
import { Text, View } from "react-native";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import { Pressable } from "@/components/ui/Pressable";
import { Spinner } from "@/components/ui/Spinner";
import {
  CONSENT_AGREE,
  CONSENT_AGREE_SIGNED_IN,
  CONSENT_ON_DEVICE,
  CONSENT_OPENING,
} from "@/components/onboarding/consentCopy";
import type { ConsentScale } from "@/components/onboarding/useConsentScale";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const L = componentLayout.consent;
const AX = L.ax;
const ERROR_MAX_LINES = 3;

export interface LegalLinksProps {
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  scale: ConsentScale;
}

export function LegalLinks({ onOpenPrivacy, onOpenTerms, scale }: LegalLinksProps): React.ReactElement {
  const textClass = "font-sans text-footnote";
  const isFixed = scale.isStacked;
  return (
    <View className="flex-row flex-wrap items-center justify-center" style={{ columnGap: 10, rowGap: 2, paddingTop: 4 }}>
      <Pressable onPress={onOpenPrivacy} accessibilityRole="link" haptic={false}>
        <Text allowFontScaling={!isFixed} className={`${textClass} text-label-secondary`} style={scale.fit(AX.details)}>
          Privacy Policy
        </Text>
      </Pressable>
      <Text allowFontScaling={!isFixed} className={`${textClass} text-label-tertiary`} style={scale.fit(AX.details)}>
        ·
      </Text>
      <Pressable onPress={onOpenTerms} accessibilityRole="link" haptic={false}>
        <Text allowFontScaling={!isFixed} className={`${textClass} text-label-secondary`} style={scale.fit(AX.details)}>
          Terms of Service
        </Text>
      </Pressable>
    </View>
  );
}

export interface ConsentFooterProps {
  isOpening: boolean;
  errorMessage: string | null;
  // A signed-in account re-consenting to new wording: nothing to sign in to, and no on-device exit.
  isSignedIn: boolean;
  canUseOnDevice: boolean;
  scale: ConsentScale;
  bottomInset: number;
  onAgree: () => void;
  onUseOnDevice: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onLayoutHeight?: (height: number) => void;
}

export function ConsentFooter({
  isOpening,
  errorMessage,
  isSignedIn,
  canUseOnDevice,
  scale,
  bottomInset,
  onAgree,
  onUseOnDevice,
  onOpenPrivacy,
  onOpenTerms,
  onLayoutHeight,
}: ConsentFooterProps): React.ReactElement {
  const colors = useThemeColors();
  const isStacked = scale.isStacked;
  const buttonText = isStacked ? scale.fit(AX.button) : undefined;
  return (
    <View
      className="bg-background"
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        paddingHorizontal: L.sidePad,
        paddingTop: L.footerTopPad,
        paddingBottom: bottomInset,
        gap: isStacked ? AX.footerGap : L.footerGap,
      }}
      onLayout={(e): void => onLayoutHeight?.(e.nativeEvent.layout.height)}
    >
      {errorMessage !== null ? (
        <View className="flex-row items-start" style={{ gap: 8, paddingHorizontal: 6, paddingBottom: 6 }} accessibilityRole="alert" testID="consent-error">
          <View style={{ paddingTop: 1 }}>
            <CircleAlert size={iconSize.lg} color={colors.destructive} strokeWidth={strokeWidth.heavy} />
          </View>
          <Text
            className="flex-1 font-sans text-subhead text-foreground"
            numberOfLines={ERROR_MAX_LINES}
            allowFontScaling={!isStacked}
            style={scale.fit(AX.summary)}
          >
            {errorMessage}
          </Text>
        </View>
      ) : null}
      <Pressable
        onPress={onAgree}
        accessibilityLabel={isOpening ? CONSENT_OPENING : isSignedIn ? CONSENT_AGREE_SIGNED_IN : CONSENT_AGREE}
        accessibilityState={{ busy: isOpening }}
        className="bg-primary rounded-full w-full"
        testID="consent-agree"
      >
        <View
          className="flex-row items-center justify-center"
          style={{
            gap: 6,
            height: isStacked ? scale.px(AX.button.height) : componentLayout.button.heightLarge,
            paddingHorizontal: componentLayout.button.largePaddingX,
          }}
        >
          {isOpening ? <Spinner size={iconSize.xl} color={colors.primaryForeground} /> : null}
          <Text
            allowFontScaling={!isStacked}
            className="font-sans font-semibold text-body text-primary-foreground"
            style={buttonText}
          >
            {isOpening ? CONSENT_OPENING : isSignedIn ? CONSENT_AGREE_SIGNED_IN : CONSENT_AGREE}
          </Text>
        </View>
      </Pressable>
      {isSignedIn || !canUseOnDevice ? null : (
        <Pressable
          onPress={onUseOnDevice}
          disabled={isOpening}
          accessibilityState={{ disabled: isOpening }}
          className="w-full"
          testID="consent-on-device"
        >
          <View
            className="items-center justify-center"
            style={{ height: isStacked ? scale.px(AX.button.height) : L.ghostHeight }}
          >
            <Text
              allowFontScaling={!isStacked}
              className="font-sans font-semibold text-body text-primary"
              style={buttonText}
            >
              {CONSENT_ON_DEVICE}
            </Text>
          </View>
        </Pressable>
      )}
      {isStacked ? null : <LegalLinks onOpenPrivacy={onOpenPrivacy} onOpenTerms={onOpenTerms} scale={scale} />}
    </View>
  );
}
