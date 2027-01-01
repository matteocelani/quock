// The Models view as the window mounts it: what its rows and states lead to outside of it.

import React from "react";
import { MacModelsView } from "@/components/mac/models/MacModelsView";
import { askAboutOtherAccount } from "@/components/mac/onboarding/MacAccountQuestions";
import { openOllamaApp } from "@/lib/ollama/ollamaApp";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { askMacConsent } from "@/modules/auth/stores/macConsent.store";
import { useStartChatWith } from "@/modules/chat/hooks/useStartChatWith";

const reviewConsent = (): void => void askMacConsent();

export function MacModelsRoute(): React.ReactElement {
  return (
    <MacModelsView
      onUseInNewChat={useStartChatWith()}
      onOpenOllama={openOllamaApp}
      onSignIn={useSignInFromMac()}
      onReviewConsent={reviewConsent}
      onSwitchAccount={askAboutOtherAccount}
    />
  );
}
