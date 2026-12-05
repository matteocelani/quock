// Consent: three honest promises, the Memory switch (off until chosen) and one prominent button. The page scrolls under a
// pinned foot; at AX sizes everything stacks and only the two buttons stay pinned. Behaviour lives in ConsentFlow.

import React from "react";
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import BookUser from "lucide-react-native/icons/book-user";
import Cloud from "lucide-react-native/icons/cloud";
import Smartphone from "lucide-react-native/icons/smartphone";
import { type LucideIcon } from "lucide-react-native";
import { useDevice } from "@/lib/device/DeviceProvider";
import { ReadingColumn } from "@/components/layout/ReadingColumn";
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
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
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
// How far the page must travel before the top edge starts to dissolve the content under the status bar.
const TOP_EDGE_SCROLL_THRESHOLD = 4;
// Fade-only: the frames fade the page into its own colour, and a blur would smear the headline as it leaves.
const EDGE_INTENSITY = 0;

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
  const [isScrolled, setScrolled] = React.useState<boolean>((initialScrollY ?? 0) > TOP_EDGE_SCROLL_THRESHOLD);
  const [footerHeight, setFooterHeight] = React.useState<number>(0);
  const scrollRef = React.useRef<ScrollView>(null);
  // The page only grows tall enough to hold the starting offset once the pinned foot has measured.
  React.useEffect(() => {
    if (initialScrollY === undefined || footerHeight === 0) return;
    scrollRef.current?.scrollTo({ y: initialScrollY, animated: false });
  }, [initialScrollY, footerHeight]);
  // At AX sizes the page runs well past the screen: show the indicator once, as iOS does for a page that scrolls.
  React.useEffect(() => {
    if (!isStacked || footerHeight === 0) return;
    scrollRef.current?.flashScrollIndicators();
  }, [isStacked, footerHeight]);
  // A stacked page carries the error at its end, just above the pinned button, so it scrolls there once laid out.
  const shownErrorRef = React.useRef<string | null>(null);
  const handleContentSize = React.useCallback((): void => {
    if (!isStacked || errorMessage === null || footerHeight === 0 || shownErrorRef.current === errorMessage) return;
    shownErrorRef.current = errorMessage;
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [isStacked, errorMessage, footerHeight]);
  const tones: Record<PromiseKey, string> = { device: colors.green, cloud: colors.indigo, memory: colors.orange };
  const handleScroll = React.useCallback((e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    setScrolled(e.nativeEvent.contentOffset.y > TOP_EDGE_SCROLL_THRESHOLD);
  }, []);
  const toggle = (key: PromiseKey): void => setOpenKey((current) => (current === key ? null : key));
  return (
    <View className="flex-1 bg-background">
      {/* On regular width the page reads on the column the thread uses; on iPhone the box is the full width. */}
      <ReadingColumn inset={L.sidePad} isFullHeight>
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        onScroll={handleScroll}
        onContentSizeChange={handleContentSize}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={isStacked}
        contentContainerStyle={{
          paddingTop: insets.top + (isStacked ? AX.topGap : L.heroTopGap),
          paddingHorizontal: L.sidePad,
          paddingBottom: footerHeight + L.edgeHeight,
        }}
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
      </ScrollView>
      {isScrolled ? (
        <ScrollEdgeBlur
          edge="top"
          height={insets.top + L.topEdgeExtra}
          intensity={EDGE_INTENSITY}
          variant="fade"
          fade={{ color: colors.background, height: insets.top + L.topEdgeExtra }}
        />
      ) : null}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: footerHeight, height: L.edgeHeight }}>
        <ScrollEdgeBlur
          edge="bottom"
          height={L.edgeHeight}
          intensity={EDGE_INTENSITY}
          variant="fade"
          fade={{ color: colors.background, height: L.edgeHeight }}
        />
      </View>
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
        onLayoutHeight={setFooterHeight}
      />
      </ReadingColumn>
    </View>
  );
}
