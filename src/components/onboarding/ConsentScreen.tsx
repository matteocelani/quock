// Consent: three honest promises, the Memory switch (off until chosen) and one prominent button. The page scrolls under a
// pinned foot; at AX sizes everything stacks and only the two buttons stay pinned. Behaviour lives in ConsentFlow.

import React from "react";
import { ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BookUser from "lucide-react-native/icons/book-user";
import Cloud from "lucide-react-native/icons/cloud";
import Smartphone from "lucide-react-native/icons/smartphone";
import { type LucideIcon } from "lucide-react-native";
import QuockSvg from "@/assets/icons/Quock.svg";
import { ConsentFooter, LegalLinks } from "@/components/onboarding/ConsentFooter";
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
import { consentScaleFor, useConsentScale } from "@/components/onboarding/useConsentScale";
import { Switch } from "@/components/ui/Switch";
import { withAlpha } from "@/lib/design/color";
import { boxShadow, componentLayout } from "@/lib/design/tokens";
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
const TOP_EDGE_EXTRA = 56;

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
  fontScale?: number;
}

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
  fontScale,
}: ConsentScreenProps): React.ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const systemScale = useConsentScale();
  const scale = fontScale === undefined ? systemScale : consentScaleFor(fontScale);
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
  const tones: Record<PromiseKey, string> = { device: colors.green, cloud: colors.indigo, memory: colors.orange };
  const handleScroll = React.useCallback((e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    setScrolled(e.nativeEvent.contentOffset.y > TOP_EDGE_SCROLL_THRESHOLD);
  }, []);
  const toggle = (key: PromiseKey): void => setOpenKey((current) => (current === key ? null : key));
  return (
    <View className="flex-1 bg-background">
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={isStacked}
        contentContainerStyle={{
          paddingTop: insets.top + (isStacked ? AX.contentGap - 12 : L.heroTopGap),
          paddingHorizontal: L.sidePad,
          paddingBottom: footerHeight + L.edgeHeight,
        }}
      >
        <View style={{ gap: isStacked ? scale.px(AX.contentGap) : 0 }}>
          <View className={isStacked ? "items-stretch" : "items-center"} style={{ gap: isStacked ? scale.px(AX.contentGap) : 12 }}>
            <View
              className={`items-center justify-center bg-surface-raised-card ${isStacked ? "self-center" : ""}`}
              style={{
                width: L.tile,
                height: L.tile,
                borderRadius: L.tileRadius,
                borderWidth: 0.5,
                borderColor: colors.separator,
                boxShadow: boxShadow.stateTile,
              }}
            >
              <QuockSvg width={L.bear} height={L.bear} color={colors.foreground} accessibilityLabel="Quock" />
            </View>
            {isStacked ? (
              <View style={{ gap: 10 }}>
                <Text
                  allowFontScaling={false}
                  className="font-sans font-bold text-foreground"
                  style={{ ...scale.fit(AX.headline), letterSpacing: 0.2 }}
                  accessibilityRole="header"
                >
                  {CONSENT_TITLE_LEAD}
                  <Text className="font-normal" style={SERIF_ITALIC}>
                    {CONSENT_TITLE_EMPHASIS}
                  </Text>
                </Text>
                <Text allowFontScaling={false} className="font-sans text-label-secondary" style={scale.fit(AX.subtitle)}>
                  {CONSENT_SUBTITLE_FULL}
                </Text>
              </View>
            ) : (
              <View className="items-center" style={{ gap: 6 }}>
                <Text
                  className="font-sans font-bold text-foreground text-center"
                  style={componentLayout.emptyState.greetingStyle}
                  accessibilityRole="header"
                >
                  {CONSENT_TITLE_LEAD}
                  <Text className="font-normal" style={SERIF_ITALIC}>
                    {CONSENT_TITLE_EMPHASIS}
                  </Text>
                </Text>
                <Text className="font-sans text-body text-label-secondary text-center">
                  {CONSENT_SUBTITLE_LEAD}
                  {"\n"}
                  <Text accessibilityRole="link" className="text-primary" onPress={onOpenCloudDocs}>
                    {CONSENT_SUBTITLE_LINK}
                  </Text>
                  {CONSENT_SUBTITLE_TAIL}
                </Text>
              </View>
            )}
          </View>
          <View style={{ gap: L.promiseGap, marginTop: isStacked ? 0 : L.heroToCards }}>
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
                    <Switch value={isMemoryOn} onValueChange={onMemoryChange} accessibilityLabel="Memory" testID="consent-memory" />
                  ) : undefined
                }
              />
            ))}
          </View>
          {isStacked ? <LegalLinks onOpenPrivacy={onOpenPrivacy} onOpenTerms={onOpenTerms} scale={scale} /> : null}
        </View>
      </ScrollView>
      {/* The page fades into its own colour at both edges: a blur would wash the black page grey in Dark. */}
      {isScrolled ? (
        <LinearGradient
          pointerEvents="none"
          colors={[colors.background, withAlpha(colors.background, 0)]}
          style={{ position: "absolute", left: 0, right: 0, top: 0, height: insets.top + TOP_EDGE_EXTRA }}
        />
      ) : null}
      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(colors.background, 0), colors.background]}
        style={{ position: "absolute", left: 0, right: 0, bottom: footerHeight, height: L.edgeHeight }}
      />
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
    </View>
  );
}
