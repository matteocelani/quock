// The Mac's first run: what can answer here, then the consent. `/login` shows it; its steps are the route's.

import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import { View } from "react-native";
import QuockSvg from "@/assets/icons/Quock.svg";
import { MacButton } from "@/components/mac/MacButton";
import { modelToKeep, opensWithDownload } from "@/components/mac/onboarding/arrival";
import { MAC_ONLY } from "@/components/mac/onboarding/consentWords";
import { canAnswerHere, canContinue, describeFindings, type FoundFacts } from "@/components/mac/onboarding/findings";
import { useOtherAccountQuestion } from "@/components/mac/onboarding/MacAccountQuestions";
import { MacConsentPanel } from "@/components/mac/onboarding/MacConsentPanel";
import { MacFindings } from "@/components/mac/onboarding/MacFindings";
import { MacFirstRunPage } from "@/components/mac/onboarding/MacFirstRunPage";
import { MacSignInSheet, useIsSignInWaiting } from "@/components/mac/onboarding/MacSignInSheet";
import { useFoundFacts } from "@/components/mac/onboarding/useFoundFacts";
import { useMacFirstRunMenuBar } from "@/components/mac/useMacAppCommands";
import { Heading } from "@/components/ui/Heading";
import { SignatureAura } from "@/components/ui/SignatureAura";
import { Text } from "@/components/ui/Text";
import { macWindow } from "@/lib/design/tokens/components/mac";
import { macFirstRun } from "@/lib/design/tokens/components/macOnboarding";
import { macShell } from "@/lib/mac/macShell";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useMacConsent } from "@/modules/auth/hooks/useMacConsent";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { CONSENT_STEP } from "@/modules/auth/lib/authRoute";
import { answerMacConsent } from "@/modules/auth/stores/macConsent.store";
import { useArrivalModel } from "@/modules/models/hooks/useArrivalModel";
import { useRefreshModelsOnReturn } from "@/modules/models/hooks/useOllamaModels";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

export function MacFirstRun(): React.ReactElement {
  const router = useRouter();
  const { step } = useLocalSearchParams<{ step?: string }>();
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const facts = useFoundFacts();
  const arrival = useArrivalModel();
  const { model: selected } = useSelectedModel();
  const signIn = useSignInFromMac();
  useMacFirstRunMenuBar();
  useRefreshModelsOnReturn();
  // A consent asked over the chats is asked by this page now.
  React.useEffect(() => answerMacConsent(false), []);
  React.useEffect(() => {
    macShell.closeModels();
    macShell.setToolbar({ title: "", buttons: [], isBare: true });
  }, []);
  const keepModel = (isCloudComing: boolean): void => {
    const { selectedModelName, setSelectedModelName } = useSettingsStore.getState();
    // Opened again later, a choice that still works is the person's.
    if (selectedModelName !== null && selected !== null) return;
    const name = modelToKeep({
      modelName: arrival?.name ?? null,
      isCloudComing,
      isOllamaHere: facts.ollama !== "notInstalled",
    });
    if (name !== null) setSelectedModelName(name);
  };
  // design: 10-window.mac.html#Mac · Home · first download
  const offerModel = (): void => {
    if (opensWithDownload(facts)) useMacModelsStore.getState().openDownload("main");
  };
  const leave = (): void => {
    offerModel();
    // Opened by a link, this page lies over the chats: a replace would leave a second section of them alive.
    router.dismissTo("/c");
  };
  if (step === CONSENT_STEP) {
    return <ConsentPage facts={facts} onKeepModel={keepModel} onAgreed={offerModel} onLeave={leave} />;
  }
  const handleContinue = (): void => {
    if (!hasConsent) {
      router.setParams({ step: CONSENT_STEP });
      return;
    }
    const arrive = (isCloudComing: boolean): void => {
      keepModel(isCloudComing);
      leave();
    };
    if (canContinue(facts)) arrive(false);
    // With nothing to answer yet, leaving signed out would only lead back here.
    else void signIn().then((isSignedIn) => (isSignedIn ? arrive(true) : undefined));
  };
  return <WelcomePage facts={facts} onContinue={handleContinue} />;
}

interface WelcomePageProps {
  facts: FoundFacts;
  onContinue: () => void;
}

// design: 05-onboarding.mac.html#Mac · Onboarding · welcome
// design: 05-onboarding.mac.html#Mac · Onboarding · not running
// design: 05-onboarding.mac.html#Mac · Onboarding · not installed
// design: 05-onboarding.mac.html#Mac · Onboarding · nothing available
function WelcomePage({ facts, onContinue }: WelcomePageProps): React.ReactElement {
  const colors = useThemeColors();
  const { bear } = macFirstRun;
  const isWaiting = useIsSignInWaiting();
  return (
    <>
      <MacFirstRunPage onReturn={onContinue} hasKeys={!isWaiting} testID="mac-first-run">
        <View className="items-center justify-center" style={{ marginBottom: bear.bottom }}>
          <SignatureAura size={bear.aura} />
          <View
            className="items-center justify-center border-separator bg-mac-composer"
            style={{
              width: bear.size,
              height: bear.size,
              borderRadius: bear.radius,
              borderWidth: macWindow.hairline,
              boxShadow: bear.shadow,
            }}
          >
            <QuockSvg width={bear.glyph} height={bear.glyph} color={colors.foreground} />
          </View>
        </View>
        <Heading variant="title1" weight="semibold">
          Welcome to Quock
        </Heading>
        <Text tone="muted" style={{ marginTop: macFirstRun.titleGap }}>
          Chat with the models on this Mac and in Ollama Cloud.
        </Text>
        <View className="self-stretch" style={{ marginVertical: macFirstRun.bodyGap }}>
          <MacFindings findings={describeFindings(facts)} />
        </View>
        <View style={{ width: macFirstRun.buttons.width }}>
          <MacButton
            label={canContinue(facts) ? "Continue" : "Sign In to Ollama Cloud…"}
            variant="primary"
            size="lg"
            onPress={onContinue}
            testID="mac-first-run-continue"
          />
        </View>
        <Text variant="subhead" tone="muted" style={{ marginTop: macFirstRun.foot.top }}>
          Not affiliated with Ollama, Inc.
        </Text>
      </MacFirstRunPage>
      <MacSignInSheet />
    </>
  );
}

interface ConsentPageProps {
  facts: FoundFacts;
  onKeepModel: (isCloudComing: boolean) => void;
  onAgreed: () => void;
  onLeave: () => void;
}

// design: 05-onboarding.mac.html#Mac · Onboarding · AI consent
function ConsentPage({ facts, onKeepModel, onAgreed, onLeave }: ConsentPageProps): React.ReactElement {
  const consent = useMacConsent();
  const isWaiting = useIsSignInWaiting();
  useOtherAccountQuestion();
  // The route guard goes on to the first chat as soon as the consent is recorded.
  const handleAgree = async (): Promise<void> => {
    if (!(await consent.agree())) return;
    onKeepModel(true);
    onAgreed();
  };
  const handleMacOnly = (): void => {
    consent.declineCloud();
    onKeepModel(false);
    onLeave();
  };
  const agree = (): void => void handleAgree();
  return (
    <>
      <MacFirstRunPage onReturn={agree} hasKeys={!isWaiting} testID="mac-consent">
        <MacConsentPanel
          consent={consent}
          onAgree={agree}
          refusal={canAnswerHere(facts) ? { label: MAC_ONLY, onPress: handleMacOnly } : null}
        />
      </MacFirstRunPage>
      <MacSignInSheet />
    </>
  );
}
