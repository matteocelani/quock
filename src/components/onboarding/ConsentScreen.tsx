// Consent: three honest promises, the Memory switch (off until chosen) and one prominent button. The page scrolls under a
// pinned foot; at AX sizes everything stacks and only the two buttons stay pinned. Behaviour lives in ConsentFlow.

import React from "react";
import { View } from "react-native";
import BookUser from "lucide-react-native/icons/book-user";
import Cloud from "lucide-react-native/icons/cloud";
import Smartphone from "lucide-react-native/icons/smartphone";
import { type LucideIcon } from "lucide-react-native";
import { useDevice } from "@/lib/device/DeviceProvider";
import { OnboardingPage } from "@/components/layout/OnboardingPage";
import type { ScrollPageHandle } from "@/components/layout/ScrollPage";
import { ConsentFooter, LegalLinks, SignInError } from "@/components/onboarding/ConsentFooter";
import { PromiseCard } from "@/components/onboarding/PromiseCard";
import {
  CONSENT_PROMISES,
  CONSENT_SUBTITLE_FULL,
  CONSENT_SUBTITLE_LEAD,
  CONSENT_SUBTITLE_LINK,
  CONSENT_SUBTITLE_TAIL,
  CONSENT_TITLE_EMPHASIS,
  CONSENT_TITLE_LEAD,
  type PromiseKey,
} from "@/components/onboarding/consentCopy";
import { useConsentScale } from "@/components/onboarding/useConsentScale";
import { Heading } from "@/components/ui/Heading";
import { Link } from "@/components/ui/Link";
import { Stack } from "@/components/ui/Stack";
import { Switch } from "@/components/ui/Switch";
import { Text } from "@/components/ui/Text";
import { BearTile } from "@/components/ui/Tile";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { SERIF_ITALIC } from "@/components/onboarding/serif";

const L = componentLayout.consent;
const AX = L.ax;
const ICONS: Record<PromiseKey, LucideIcon> = {
  device: Smartphone,
  cloud: Cloud,
  memory: BookUser,
};

export interface ConsentScreenProps {
  isOpening: boolean;
  errorMessage: string | null;
  isSignedIn: boolean;
  // False where the phone cannot run a model: Use On-Device Only would lead nowhere.
  canUseOnDevice?: boolean;
  isMemoryOn: boolean;
  onMemoryChange: (isOn: boolean) => void;
  onAgree: () => void;
  onUseOnDevice: () => void;
  onOpenCloudDocs: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  // Previews only: a promise that starts open, and a page that starts scrolled.
  initialOpenKey?: PromiseKey;
  initialScrollY?: number;
}

// design: 05-onboarding.html#Onboarding · AI consent
// design: 05-onboarding.html#Onboarding · AI consent (AX3)
export function ConsentScreen({
  isOpening,
  errorMessage,
  isSignedIn,
  canUseOnDevice = true,
  isMemoryOn,
  onMemoryChange,
  onAgree,
  onUseOnDevice,
  onOpenCloudDocs,
  onOpenPrivacy,
  onOpenTerms,
  initialOpenKey,
  initialScrollY,
}: ConsentScreenProps): React.ReactElement {
  const colors = useThemeColors();
  const { insets } = useDevice();
  const scale = useConsentScale();
  const isStacked = scale.isStacked;
  const [openKey, setOpenKey] = React.useState<PromiseKey | null>(initialOpenKey ?? null);
  const scrollRef = React.useRef<ScrollPageHandle | null>(null);
  // A stacked page carries the error at its end, just above the pinned button, so it scrolls there once laid out.
  const shownErrorRef = React.useRef<string | null>(null);
  const handleContentSize = React.useCallback((): void => {
    if (!isStacked || errorMessage === null || shownErrorRef.current === errorMessage) return;
    shownErrorRef.current = errorMessage;
    scrollRef.current?.scrollToEnd(true);
  }, [isStacked, errorMessage]);
  const tones: Record<PromiseKey, string> = { device: colors.green, cloud: colors.indigo, memory: colors.orange };
  const toggle = (key: PromiseKey): void => setOpenKey((current) => (current === key ? null : key));
  return (
    <View className="flex-1 bg-background">
      {/* Fade-only edges, as the frames draw them: a blur would smear the headline as it leaves. */}
      <OnboardingPage
        inset={L.sidePad}
        scrollRef={scrollRef}
        onContentSizeChange={handleContentSize}
        hasScrollIndicator={isStacked}
        topGap={isStacked ? AX.topGap : L.heroTopGap}
        bottomGap={L.edgeHeight}
        contentStyle={{ paddingHorizontal: L.sidePad }}
        topEdge="fade"
        topFadeExtra={L.topEdgeExtra}
        bottomFade={L.edgeHeight}
        initialScrollY={initialScrollY}
        footer={
          <ConsentFooter
            isOpening={isOpening}
            errorMessage={errorMessage}
            isSignedIn={isSignedIn}
            canUseOnDevice={canUseOnDevice}
            scale={scale}
            bottomInset={insets.bottom}
            onAgree={onAgree}
            onUseOnDevice={onUseOnDevice}
            onOpenPrivacy={onOpenPrivacy}
            onOpenTerms={onOpenTerms}
          />
        }
      >
        <View style={{ gap: isStacked ? scale.px(AX.contentGap) : 0 }}>
          <View className={isStacked ? "items-stretch" : "items-center"} style={{ gap: isStacked ? scale.px(AX.contentGap) : L.heroGap }}>
            <View className={isStacked ? "self-center" : undefined}>
              <BearTile size="sm" accessibilityLabel="Quock" />
            </View>
            {/* The greeting's size sits off the ramp (30/36, the AX3 frame's 40/48 scaled): the style sets it over title1. */}
            {isStacked ? (
              <Stack gap={10}>
                <Heading
                  variant="title1"
                  weight="bold"
                  cap="fixed"
                  style={{ ...scale.fit(AX.headline), letterSpacing: AX.headlineTracking }}
                >
                  {CONSENT_TITLE_LEAD}
                  <Text weight="regular" style={SERIF_ITALIC}>
                    {CONSENT_TITLE_EMPHASIS}
                  </Text>
                </Heading>
                <Text tone="muted" cap="fixed" style={scale.fit(AX.subtitle)}>
                  {CONSENT_SUBTITLE_FULL}
                </Text>
              </Stack>
            ) : (
              <Stack align="center" gap={6}>
                <Heading variant="title1" weight="bold" className="text-center" style={componentLayout.emptyState.greetingStyle}>
                  {CONSENT_TITLE_LEAD}
                  <Text weight="regular" style={SERIF_ITALIC}>
                    {CONSENT_TITLE_EMPHASIS}
                  </Text>
                </Heading>
                <Text tone="muted" className="text-center">
                  {CONSENT_SUBTITLE_LEAD}
                  {"\n"}
                  <Link isInline accessibilityRole="link" onPress={onOpenCloudDocs}>
                    {CONSENT_SUBTITLE_LINK}
                  </Link>
                  {CONSENT_SUBTITLE_TAIL}
                </Text>
              </Stack>
            )}
          </View>
          <Stack gap={10} style={{ marginTop: isStacked ? 0 : L.heroToCards }}>
            {CONSENT_PROMISES.map((promise) => (
              <PromiseCard
                key={promise.key}
                icon={ICONS[promise.key]}
                tone={tones[promise.key]}
                title={promise.title}
                summary={promise.summary}
                scale={scale}
                {...(promise.details !== undefined ? { details: promise.details } : {})}
                isOpen={openKey === promise.key}
                onToggle={(): void => toggle(promise.key)}
                onOpenLink={onOpenCloudDocs}
                testID={`consent-${promise.key}`}
                trailing={
                  promise.key === "memory" ? (
                    <Switch isOn={isMemoryOn} onValueChange={onMemoryChange} accessibilityLabel="Memory" testID="consent-memory" />
                  ) : undefined
                }
              />
            ))}
          </Stack>
          {isStacked ? <LegalLinks onOpenPrivacy={onOpenPrivacy} onOpenTerms={onOpenTerms} scale={scale} /> : null}
          {isStacked && errorMessage !== null ? <SignInError message={errorMessage} scale={scale} /> : null}
        </View>
      </OnboardingPage>
    </View>
  );
}
