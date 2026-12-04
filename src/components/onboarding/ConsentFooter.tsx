// The pinned foot of Consent: an optional error line, the one prominent button, Use On-Device Only and the legal
// links. At AX sizes the foot keeps only the two buttons; the links scroll with the page instead.

import React from "react";
import { View } from "react-native";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import { Button } from "@/components/ui/Button";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import {
  CONSENT_AGREE,
  CONSENT_AGREE_SIGNED_IN,
  CONSENT_ON_DEVICE,
  CONSENT_OPENING,
} from "@/components/onboarding/consentCopy";
import type { ConsentScale } from "@/components/onboarding/useConsentScale";
import { componentLayout } from "@/lib/design/tokens";

const L = componentLayout.consent;
const AX = L.ax;

export interface LegalLinksProps {
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  scale: ConsentScale;
}

export function LegalLinks({ onOpenPrivacy, onOpenTerms, scale }: LegalLinksProps): React.ReactElement {
  const cap = scale.isStacked ? "fixed" : undefined;
  return (
    <HStack isWrapping justify="center" gap={10} rowGap={2} style={{ paddingTop: L.linksPadTop }}>
      <Pressable onPress={onOpenPrivacy} accessibilityRole="link" hitSlop={L.linkHitSlop}>
        <Text variant="footnote" tone="muted" cap={cap} style={scale.fit(AX.details)}>
          Privacy Policy
        </Text>
      </Pressable>
      <Text variant="footnote" tone="tertiary" cap={cap} style={scale.fit(AX.details)}>
        ·
      </Text>
      <Pressable onPress={onOpenTerms} accessibilityRole="link" hitSlop={L.linkHitSlop}>
        <Text variant="footnote" tone="muted" cap={cap} style={scale.fit(AX.details)}>
          Terms of Service
        </Text>
      </Pressable>
    </HStack>
  );
}

export interface SignInErrorProps {
  message: string;
  scale: ConsentScale;
}

// One line above the button: label text with a red icon. At AX sizes it scrolls with the page, at the end of it.
export function SignInError({ message, scale }: SignInErrorProps): React.ReactElement {
  const isStacked = scale.isStacked;
  return (
    <HStack
      align="start"
      gap={8}
      style={{ paddingHorizontal: L.errorPadX, paddingBottom: L.errorPadBottom }}
      accessibilityRole="alert"
      testID="consent-error"
    >
      <View style={{ paddingTop: L.errorIconTop }}>
        <Icon icon={CircleAlert} size={isStacked ? scale.px(AX.errorIcon) : "lg"} stroke="heavy" tone="destructive" />
      </View>
      {/* Never cut: a sentence from ollama.com can run past the glossary's one line, and AX sizes wrap it further. */}
      <Text variant="subhead" cap={isStacked ? "fixed" : undefined} className="flex-1" style={scale.fit(AX.summary)}>
        {message}
      </Text>
    </HStack>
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
    <Stack
      gap={isStacked ? 4 : 6}
      className="bg-background"
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        paddingHorizontal: L.sidePad,
        paddingTop: L.footerTopPad,
        paddingBottom: bottomInset,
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
    </Stack>
  );
}
