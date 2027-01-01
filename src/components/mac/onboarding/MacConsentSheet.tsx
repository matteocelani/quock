// The consent over the window, when a cloud model or a web search is wanted for the first time. `askMacConsent` opens it.

import React from "react";
import { MacSheet } from "@/components/mac/MacSheet";
import { MAC_ONLY } from "@/components/mac/onboarding/consentWords";
import { canAnswerHere } from "@/components/mac/onboarding/findings";
import { MacConsentPanel } from "@/components/mac/onboarding/MacConsentPanel";
import { MacSignInWait, useIsAskedHere, useIsSignInWaiting } from "@/components/mac/onboarding/MacSignInSheet";
import { useFoundFacts } from "@/components/mac/onboarding/useFoundFacts";
import { macSignIn } from "@/lib/design/tokens/components/macOnboarding";
import { useMacConsent } from "@/modules/auth/hooks/useMacConsent";
import { cancelOllamaSignIn } from "@/modules/auth/lib/ollamaAccount";
import { answerMacConsent, useMacConsentStore } from "@/modules/auth/stores/macConsent.store";

export function MacConsentSheet(): React.ReactElement {
  const isHere = useIsAskedHere();
  const isAsking = useMacConsentStore((s) => s.isAsking) && isHere;
  const isWaiting = useIsSignInWaiting();
  const facts = useFoundFacts();
  const consent = useMacConsent();
  const { agree, reset } = consent;
  React.useEffect(() => {
    if (isAsking) reset();
  }, [isAsking, reset]);
  const handleAgree = React.useCallback(async (): Promise<void> => {
    if (await agree()) answerMacConsent(true);
  }, [agree]);
  const refuse = React.useCallback((): void => {
    reset();
    answerMacConsent(false);
  }, [reset]);
  const confirm = (): void => void handleAgree();
  return (
    <MacSheet
      isOpen={isAsking}
      onClose={isWaiting ? cancelOllamaSignIn : refuse}
      {...(isWaiting ? {} : { onConfirm: confirm })}
      width={isWaiting ? macSignIn.width : macSignIn.consentWidth}
      testID="mac-consent-sheet"
    >
      {isWaiting ? (
        <MacSignInWait />
      ) : (
        <MacConsentPanel
          consent={consent}
          onAgree={confirm}
          refusal={{ label: canAnswerHere(facts) ? MAC_ONLY : "Cancel", onPress: refuse }}
        />
      )}
    </MacSheet>
  );
}
