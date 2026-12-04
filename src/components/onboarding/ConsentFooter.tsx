// The pinned foot of Consent: an optional error line, the one prominent button, Use On-Device Only and the legal
// links. At AX sizes the foot keeps only the two buttons; the links scroll with the page instead.

import React from "react";
import { Text, View } from "react-native";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/Pressable";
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

export interface LegalLinksProps {
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  scale: ConsentScale;
}

export function LegalLinks({ onOpenPrivacy, onOpenTerms, scale }: LegalLinksProps): React.ReactElement {
  const textClass = "font-sans text-footnote";
  const isFixed = scale.isStacked;
  return (
    <View
      className="flex-row flex-wrap items-center justify-center"
      style={{ columnGap: L.linksGap, rowGap: L.linksRowGap, paddingTop: L.linksPadTop }}
    >
      <Pressable onPress={onOpenPrivacy} accessibilityRole="link" hasHaptic={false} hitSlop={L.linkHitSlop}>
        <Text allowFontScaling={!isFixed} className={`${textClass} text-label-secondary`} style={scale.fit(AX.details)}>
          Privacy Policy
        </Text>
      </Pressable>
      <Text allowFontScaling={!isFixed} className={`${textClass} text-label-tertiary`} style={scale.fit(AX.details)}>
        ·
      </Text>
      <Pressable onPress={onOpenTerms} accessibilityRole="link" hasHaptic={false} hitSlop={L.linkHitSlop}>
        <Text allowFontScaling={!isFixed} className={`${textClass} text-label-secondary`} style={scale.fit(AX.details)}>
          Terms of Service
        </Text>
      </Pressable>
    </View>
  );
}

export interface SignInErrorProps {
  message: string;
  scale: ConsentScale;
}

// One line above the button: label text with a red icon. At AX sizes it scrolls with the page, at the end of it.
export function SignInError({ message, scale }: SignInErrorProps): React.ReactElement {
  const colors = useThemeColors();
  const isStacked = scale.isStacked;
  return (
    <View
      className="flex-row items-start"
      style={{ gap: L.errorGap, paddingHorizontal: L.errorPadX, paddingBottom: L.errorPadBottom }}
      accessibilityRole="alert"
      testID="consent-error"
    >
      <View style={{ paddingTop: L.errorIconTop }}>
        <CircleAlert
          size={isStacked ? scale.px(AX.errorIcon) : iconSize.lg}
          color={colors.destructive}
          strokeWidth={strokeWidth.heavy}
        />
      </View>
      {/* Never cut: a sentence from ollama.com can run past the glossary's one line, and AX sizes wrap it further. */}
      <Text className="flex-1 font-sans text-subhead text-foreground" allowFontScaling={!isStacked} style={scale.fit(AX.summary)}>
        {message}
      </Text>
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

// design: 05-onboarding.html#Onboarding · signing in
// design: 05-onboarding.html#Onboarding · sign-in error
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
  const isStacked = scale.isStacked;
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
      {errorMessage !== null && !isStacked ? <SignInError message={errorMessage} scale={scale} /> : null}
      <Button
        variant="primary"
        size="lg"
        isFullWidth
        isLoading={isOpening}
        loadingLabel={CONSENT_OPENING}
        onPress={onAgree}
        testID="consent-agree"
      >
        {isSignedIn ? CONSENT_AGREE_SIGNED_IN : CONSENT_AGREE}
      </Button>
      {isSignedIn || !canUseOnDevice ? null : (
        <Button variant="plain" size="md" isFullWidth isDisabled={isOpening} onPress={onUseOnDevice} testID="consent-on-device">
          {CONSENT_ON_DEVICE}
        </Button>
      )}
      {isStacked ? null : <LegalLinks onOpenPrivacy={onOpenPrivacy} onOpenTerms={onOpenTerms} scale={scale} />}
    </View>
  );
}
