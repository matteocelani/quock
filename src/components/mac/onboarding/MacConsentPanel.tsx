// The consent itself, the same on the first run's page and in the sheet that asks again: what stays on this Mac, what
// goes to Ollama Cloud, Memory with its switch, and two answers of one size.

import React from "react";
import { View } from "react-native";
import Brain from "lucide-react-native/icons/brain";
import Cloud from "lucide-react-native/icons/cloud";
import Laptop from "lucide-react-native/icons/laptop";
import { MacButton } from "@/components/mac/MacButton";
import { MacSwitch } from "@/components/mac/MacSwitch";
import {
  MAC_AGREE,
  MAC_AGREE_SIGN_IN,
  MAC_PROMISES,
  type MacPromiseKey,
} from "@/components/mac/onboarding/consentWords";
import { useIsSignInWaiting } from "@/components/mac/onboarding/MacSignInSheet";
import { useOpenLink } from "@/components/mac/useOpenLink";
import { CONSENT_TITLE_EMPHASIS, CONSENT_TITLE_LEAD } from "@/components/onboarding/consentCopy";
import { SERIF_ITALIC } from "@/components/onboarding/serif";
import { Heading } from "@/components/ui/Heading";
import { HStack } from "@/components/ui/HStack";
import { Icon, type IconProps } from "@/components/ui/Icon";
import { Link } from "@/components/ui/Link";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { LEGAL_URLS, OLLAMA_LINKS } from "@/lib/api/config";
import { macFinding, macFirstRun, macPromise } from "@/lib/design/tokens/components/macOnboarding";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { MacConsent } from "@/modules/auth/hooks/useMacConsent";

const GLYPHS: Record<MacPromiseKey, IconProps["icon"]> = { mac: Laptop, cloud: Cloud, memory: Brain };

export interface MacConsentPanelProps {
  consent: MacConsent;
  onAgree: () => void;
  // The other answer, or null where nothing on this Mac could answer instead.
  refusal: { label: string; onPress: () => void } | null;
}

export function MacConsentPanel({ consent, onAgree, refusal }: MacConsentPanelProps): React.ReactElement {
  const colors = useThemeColors();
  const openLink = useOpenLink();
  const { isSignInNeeded, isSigningIn, errorMessage, isMemoryOn, setMemoryOn } = consent;
  // Under the waiting sheet nothing here can be pressed, so the buttons keep their look.
  const isInert = useIsSignInWaiting() ? false : isSigningIn;
  return (
    <Stack align="center">
      <Heading variant="title1" weight="semibold">
        {CONSENT_TITLE_LEAD}
        <Text weight="regular" style={SERIF_ITALIC}>
          {CONSENT_TITLE_EMPHASIS}
        </Text>
      </Heading>
      <Stack
        style={{ width: macFirstRun.column, gap: macPromise.spacing, marginVertical: macFirstRun.bodyGap }}
      >
        {MAC_PROMISES.map(({ key, title, text, link }) => (
          <HStack key={key} align="start" style={{ gap: macPromise.gap }}>
            <Icon icon={GLYPHS[key]} size={macFinding.glyph} stroke="medium" tone="muted" />
            <Stack align="start" className="flex-1" style={{ gap: macPromise.textGap }}>
              <Text variant="headline">{title}</Text>
              <Text variant="callout" tone="muted" style={{ maxWidth: macPromise.textMax }}>
                {text}
              </Text>
              {link !== undefined ? (
                <Link
                  variant="callout"
                  weight="regular"
                  accessibilityRole="link"
                  hitSlop={macFirstRun.linkSlop}
                  style={{ marginTop: macPromise.textGap }}
                  onPress={(): void => openLink(OLLAMA_LINKS.cloudDocs)}
                >
                  {link}
                </Link>
              ) : null}
            </Stack>
            {key === "memory" ? (
              <MacSwitch isOn={isMemoryOn} onValueChange={setMemoryOn} accessibilityLabel="Memory" testID="mac-consent-memory" />
            ) : null}
          </HStack>
        ))}
      </Stack>
      <HStack style={{ gap: macFirstRun.buttons.gap }}>
        {refusal !== null ? (
          <View style={{ width: macFirstRun.buttons.width }}>
            <MacButton
              label={refusal.label}
              size="lg"
              isDisabled={isInert}
              onPress={refusal.onPress}
              testID="mac-consent-refuse"
            />
          </View>
        ) : null}
        <View style={{ width: macFirstRun.buttons.width }}>
          <MacButton
            label={isSignInNeeded ? MAC_AGREE_SIGN_IN : MAC_AGREE}
            variant="primary"
            size="lg"
            isDisabled={isInert}
            onPress={onAgree}
            testID="mac-consent-agree"
          />
        </View>
      </HStack>
      {errorMessage !== null ? (
        <Text
          variant="callout"
          tone="destructive"
          className="text-center"
          accessibilityRole="alert"
          style={{ marginTop: macFirstRun.errorTop }}
          testID="mac-consent-error"
        >
          {errorMessage}
        </Text>
      ) : null}
      <HStack style={{ marginTop: macFirstRun.foot.top, gap: macFirstRun.foot.gap }}>
        <FootLink label="Privacy Policy" onPress={(): void => openLink(LEGAL_URLS.privacy)} />
        <View
          className="rounded-full"
          style={{ width: macFirstRun.foot.dot, height: macFirstRun.foot.dot, backgroundColor: colors.labelSecondary }}
        />
        <FootLink label="Terms of Service" onPress={(): void => openLink(LEGAL_URLS.terms)} />
      </HStack>
    </Stack>
  );
}

interface FootLinkProps {
  label: string;
  onPress: () => void;
}

function FootLink({ label, onPress }: FootLinkProps): React.ReactElement {
  return (
    <Link
      variant="subhead"
      weight="regular"
      tone="muted"
      accessibilityRole="link"
      hitSlop={macFirstRun.linkSlop}
      onPress={onPress}
    >
      {label}
    </Link>
  );
}
