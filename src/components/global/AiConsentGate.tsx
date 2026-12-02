// First-launch AI data-sharing consent (Apple 5.1.2(i)): blocks the app until the user explicitly agrees their
// messages leave for Ollama Cloud. Persisted in settings.store, so it appears once per consent wording (AI_CONSENT_VERSION); re-readable in Settings.

import * as WebBrowser from "expo-web-browser";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BookUser from "lucide-react-native/icons/book-user";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Cloud from "lucide-react-native/icons/cloud";
import Smartphone from "lucide-react-native/icons/smartphone";
import { type LucideIcon } from "lucide-react-native";
import { LEGAL_URLS, OLLAMA_LINKS } from "@/lib/api/config";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/Pressable";
import { Switch } from "@/components/ui/Switch";
import QuockSvg from "@/assets/icons/Quock.svg";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, iconSize, strokeWidth, zLayer } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useAuthContext } from "@/modules/auth/context/AuthContext";
import { useUIStore } from "@/lib/stores/ui.store";
import {
  hasCurrentAiConsent,
  useSettingsStore,
} from "@/lib/stores/settings.store";

const PROMISE_ICON_WASH = 0.14;

interface PromiseCardProps {
  icon: LucideIcon;
  tone: string;
  title: string;
  summary: string;
  details?: React.ReactNode;
  trailing?: React.ReactNode;
}
function PromiseCard({ icon: Icon, tone, title, summary, details, trailing }: PromiseCardProps): React.ReactElement {
  const colors = useThemeColors();
  const [isOpen, setIsOpen] = React.useState<boolean>(false);
  const layout = componentLayout.consent;
  return (
    <View
      className="bg-card"
      style={{
        borderRadius: layout.cardRadius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        paddingVertical: layout.cardPadY,
        paddingLeft: layout.cardPadLeft,
        paddingRight: layout.cardPadRight,
        flexDirection: "row",
        alignItems: "flex-start",
        gap: layout.cardGap,
      }}
    >
      <View
        className="items-center justify-center"
        style={{ width: layout.iconBox, height: layout.iconBox, borderRadius: layout.iconRadius, backgroundColor: withAlpha(tone, PROMISE_ICON_WASH) }}
      >
        <Icon size={iconSize["2xl"]} color={tone} strokeWidth={strokeWidth.bold} />
      </View>
      <View className="flex-1" style={{ gap: 2 }}>
        <View className="flex-row items-start" style={{ gap: 10 }}>
          <Text className="flex-1 font-sans font-semibold text-headline text-foreground">{title}</Text>
          {trailing}
        </View>
        <Text className="font-sans text-subhead text-label-secondary">{summary}</Text>
        {details !== undefined ? (
          <>
            {isOpen ? <View style={{ marginTop: 4 }}>{details}</View> : null}
            <Pressable
              onPress={(): void => setIsOpen(!isOpen)}
              accessibilityLabel={isOpen ? "Hide details" : "Show details"}
              haptic={false}
              className="self-start"
            >
              <View className="flex-row items-center" style={{ gap: 1, marginTop: 6 }}>
                <Text className="font-sans font-semibold text-footnote text-foreground">Details</Text>
                <View style={{ transform: [{ rotate: isOpen ? "90deg" : "0deg" }] }}>
                  <ChevronRight size={iconSize.sm} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
                </View>
              </View>
            </Pressable>
          </>
        ) : null}
      </View>
    </View>
  );
}

export function AiConsentGate(): React.ReactElement | null {
  const colors = useThemeColors();
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const acceptAiConsent = useSettingsStore((s) => s.acceptAiConsent);
  const isOnDeviceOnly = useSettingsStore((s) => s.isOnDeviceOnly);
  const isMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const setMemoryEnabled = useSettingsStore((s) => s.setMemoryEnabled);
  const { status } = useAuthContext();
  const isOnboardingStarted = useUIStore((s) => s.isOnboardingStarted);
  const openExternal = React.useCallback((url: string): void => {
    WebBrowser.openBrowserAsync(url).catch((err: unknown) => {
      console.warn("AiConsentGate: openBrowserAsync failed", err);
    });
  }, []);
  // A signed-out first run meets Welcome first; a signed-in user re-consenting to new wording sees this at once.
  const isReady = status === "authenticated" || isOnboardingStarted;
  if (hasConsent || isOnDeviceOnly || !isReady) return null;
  const layout = componentLayout.consent;
  return (
    <View
      className="absolute inset-0 bg-background"
      style={{ zIndex: zLayer.dialog }}
    >
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: layout.sidePad, paddingTop: layout.topPad, paddingBottom: layout.scrollBottomPad, gap: layout.promiseGap }}
        >
          <View className="items-center" style={{ gap: 12, marginBottom: 10 }}>
            <View
              className="items-center justify-center bg-surface-raised-card"
              style={{ width: layout.tile, height: layout.tile, borderRadius: layout.tileRadius, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }}
            >
              <QuockSvg width={layout.bear} height={layout.bear} color={colors.foreground} accessibilityLabel="Quock" />
            </View>
            <Text className="font-sans font-bold text-foreground text-center" style={componentLayout.emptyState.greetingStyle}>
              Your chats stay <Text className="font-normal italic">yours</Text>
            </Text>
            <Text className="font-sans text-body text-label-secondary text-center">
              Quock is an open-source app for{" "}
              <Text
                accessibilityRole="link"
                className="text-primary"
                onPress={(): void => openExternal(OLLAMA_LINKS.cloudDocs)}
              >
                Ollama Cloud
              </Text>
              . Here&apos;s the short version.
            </Text>
          </View>
          <PromiseCard
            icon={Smartphone}
            tone={colors.green}
            title="Your chat history stays on this device"
            summary="Quock has no servers and no tracking."
            details={
              <Text className="font-sans text-subhead text-label-secondary">
                Your chats are stored only on this device. Quock runs no servers of its own and collects no analytics or tracking.
              </Text>
            }
          />
          <PromiseCard
            icon={Cloud}
            tone={colors.indigo}
            title="Cloud replies come from Ollama Cloud"
            summary="Your text and attachments are sent there to generate each reply."
            details={
              <Text className="font-sans text-subhead text-label-secondary">
                When you send a message, your text and any attachments are sent to Ollama Cloud, a third-party service, to generate the AI reply. A model that runs on this device sends nothing.
              </Text>
            }
          />
          <PromiseCard
            icon={BookUser}
            tone={colors.orange}
            title="Memory, on your terms"
            summary="When it's on, Quock remembers a few facts, like your name, and sends them with your messages."
            trailing={<Switch value={isMemoryEnabled} onValueChange={setMemoryEnabled} accessibilityLabel="Memory" testID="ai-consent-memory" />}
          />
        </ScrollView>
        <View style={{ paddingHorizontal: layout.sidePad, paddingBottom: layout.footerBottomPad, gap: 6 }}>
          <Text className="font-sans text-caption-1 text-label-secondary text-center" style={{ marginBottom: 6 }}>
            By continuing, you consent to your messages, attachments and remembered facts being sent to Ollama Cloud for AI processing.
          </Text>
          <Button variant="primary" size="lg" fullWidth onPress={acceptAiConsent} testID="ai-consent-accept">
            Agree &amp; Continue
          </Button>
          <View className="flex-row items-center justify-center" style={{ gap: 10, paddingTop: 8 }}>
            <Pressable onPress={(): void => openExternal(LEGAL_URLS.privacy)} haptic={false}>
              <Text className="font-sans text-footnote text-label-secondary">Privacy Policy</Text>
            </Pressable>
            <Text className="font-sans text-footnote text-label-tertiary">·</Text>
            <Pressable onPress={(): void => openExternal(LEGAL_URLS.terms)} haptic={false}>
              <Text className="font-sans text-footnote text-label-secondary">Terms of Service</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}
