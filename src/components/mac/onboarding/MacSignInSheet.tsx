// The wait for a sign-in that goes on in the browser. It closes by itself once Ollama holds an account.

import React from "react";
import { MacButton } from "@/components/mac/MacButton";
import { MacSheet } from "@/components/mac/MacSheet";
import { useOpenLink } from "@/components/mac/useOpenLink";
import { Heading } from "@/components/ui/Heading";
import { HStack } from "@/components/ui/HStack";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";
import { macSignIn } from "@/lib/design/tokens/components/macOnboarding";
import { useMacWindowName } from "@/lib/mac/MacWindowName";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { cancelOllamaSignIn } from "@/modules/auth/lib/ollamaAccount";
import { useMacConsentStore } from "@/modules/auth/stores/macConsent.store";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

export function useIsSignInWaiting(): boolean {
  return useOllamaSignInStore((s) => s.phase === "waiting");
}

// Both windows have the sheets; only the one the question came from shows them.
export function useIsAskedHere(): boolean {
  const window = useMacWindowName();
  return useMacWindowStore((s) => s.askedIn === window);
}

export function MacSignInWait(): React.ReactElement {
  const colors = useThemeColors();
  const openLink = useOpenLink();
  const signinUrl = useOllamaSignInStore((s) => s.signinUrl);
  return (
    <>
      <Heading variant="headline">Finish signing in</Heading>
      <Text variant="callout" tone="muted" style={{ marginTop: macSignIn.textTop }}>
        {"Ollama opened in your browser. Quock continues by itself when you're done."}
      </Text>
      <HStack justify="between" style={{ marginTop: macSignIn.footTop }}>
        <Spinner size={macSignIn.spinner} color={colors.labelSecondary} />
        <HStack style={{ gap: macSignIn.gap }}>
          <MacButton label="Cancel" onPress={cancelOllamaSignIn} testID="mac-sign-in-cancel" />
          <MacButton
            label="Open Again"
            onPress={(): void => {
              if (signinUrl !== null) openLink(signinUrl);
            }}
            testID="mac-sign-in-again"
          />
        </HStack>
      </HStack>
    </>
  );
}

// design: 05-onboarding.mac.html#Mac · Onboarding · signing in
export function MacSignInSheet(): React.ReactElement {
  const isWaiting = useIsSignInWaiting();
  const isHere = useIsAskedHere();
  // The consent sheet shows the wait itself: a window presents one sheet at a time.
  const isAskingConsent = useMacConsentStore((s) => s.isAsking);
  return (
    <MacSheet
      isOpen={isWaiting && isHere && !isAskingConsent}
      onClose={cancelOllamaSignIn}
      width={macSignIn.width}
      testID="mac-sign-in"
    >
      <MacSignInWait />
    </MacSheet>
  );
}
