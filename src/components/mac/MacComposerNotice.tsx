import CircleAlert from "lucide-react-native/icons/circle-alert";
import React from "react";
import { MacButton } from "@/components/mac/MacButton";
import { MacNotice } from "@/components/mac/MacNotice";
import { askAboutOtherAccount } from "@/components/mac/onboarding/MacAccountQuestions";
import { COMPOSER_NOTICE_ACTIONS, composerNotice, type ComposerNoticeAction } from "@/components/mac/composerNotice";
import { useAnnounced } from "@/components/mac/useAnnounced";
import { explainOldOllama, explainRefusedOllama } from "@/lib/ollama/ollamaAlerts";
import { openOllamaApp, recheckOllama } from "@/lib/ollama/ollamaApp";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { useStartSetup } from "@/modules/auth/hooks/useStartSetup";
import { turnCloudOn } from "@/modules/auth/lib/cloudSwitch";
import { askMacConsent } from "@/modules/auth/stores/macConsent.store";
import type { SendBlock } from "@/modules/chat/hooks/useSendBlock";
import type { CloudModel } from "@/modules/models/api/models";
import { useAppleIntelligence } from "@/modules/models/hooks/useAppleIntelligence";
import { useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { APPLE_INTELLIGENCE_CLOUD_MODEL } from "@/modules/models/lib/appleIntelligenceModel";
import { formatModelName } from "@/modules/models/lib/formatModelName";

export interface MacComposerNoticeProps {
  block: SendBlock | null;
  onUseModel: (model: CloudModel) => void;
  onOpenModelMenu: () => void;
}

export function MacComposerNotice({ block, onUseModel, onOpenModelMenu }: MacComposerNoticeProps): React.ReactElement | null {
  const { status, canOpen } = useOllamaConnection();
  const apple = useAppleIntelligence();
  const { data: models } = useAvailableModels();
  const signIn = useSignInFromMac();
  const startSetup = useStartSetup();
  const notice =
    block === null
      ? null
      : composerNotice({
          reason: block.reason,
          modelLabel: block.modelName === null ? "This chat" : formatModelName(block.modelName),
          canOpenOllama: canOpen,
          isAppleReady: apple === "available",
          hasOtherModels: models !== undefined && models.length > 0,
        });
  useAnnounced("composer", notice?.text ?? null, block?.reason ?? null);
  if (block === null || notice === null) return null;
  const run: Record<ComposerNoticeAction, () => void> = {
    openOllama: openOllamaApp,
    checkOllama: recheckOllama,
    useApple: () => onUseModel(APPLE_INTELLIGENCE_CLOUD_MODEL),
    setUp: startSetup,
    signIn: () => (block.reason === "noConsent" ? void askMacConsent() : signIn()),
    details: () => (status === "tooOld" ? explainOldOllama() : explainRefusedOllama()),
    chooseModel: onOpenModelMenu,
    turnCloudOn: () => void turnCloudOn(),
    switchAccount: askAboutOtherAccount,
    checkAccount: () => useOllamaStore.getState().requestAccountCheck(),
  };
  return (
    <MacNotice icon={CircleAlert} detail={notice.text} testID="composer-notice">
      {notice.actions.map((action) => (
        <MacButton
          key={action}
          label={action === "signIn" && block.reason === "noConsent" ? "Review…" : COMPOSER_NOTICE_ACTIONS[action]}
          onPress={run[action]}
          testID={`composer-notice-${action}`}
        />
      ))}
    </MacNotice>
  );
}
