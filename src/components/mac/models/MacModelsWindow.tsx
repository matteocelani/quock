// The Models window: the lists, and what they ask. Its toolbar is the system's; the menu bar stays with the main page,
// which is there even with its window closed.

// design: 30-model.mac.html#Mac · Models · on this Mac

import React, { useCallback, useEffect, useMemo } from "react";
import { View } from "react-native";
import { MacSideWindow } from "@/components/mac/MacSideWindow";
import { MacDownloadSheet } from "@/components/mac/models/MacDownloadSheet";
import { MacModelsView } from "@/components/mac/models/MacModelsView";
import { askAboutOtherAccount } from "@/components/mac/onboarding/MacAccountQuestions";
import { MacConsentSheet } from "@/components/mac/onboarding/MacConsentSheet";
import { MacSignInSheet } from "@/components/mac/onboarding/MacSignInSheet";
import { macShell, onMacShell } from "@/lib/mac/macShell";
import { openOllamaApp } from "@/lib/ollama/ollamaApp";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useMacTextScale } from "@/lib/stores/macPrefs.store";
import { isModelsHeld, useMacWindowStore } from "@/lib/stores/macWindow.store";
import {
  hasCurrentAiConsent,
  useSettingsStore,
} from "@/lib/stores/settings.store";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { cancelOllamaSignIn } from "@/modules/auth/lib/ollamaAccount";
import {
  answerMacConsent,
  askMacConsent,
  useMacConsentStore,
} from "@/modules/auth/stores/macConsent.store";
import { useStartChatWith } from "@/modules/chat/hooks/useStartChatWith";
import type { CloudModel } from "@/modules/models/api/models";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

const SEGMENTS = ["On This Mac", "Ollama Cloud"] as const;
const reviewConsent = (): void => void askMacConsent("models");

// A sheet goes with its window and must not come back with the next one. A sign-in already in the browser goes on, and
// the main window waits for it.
function leaveSheets(): void {
  useMacModelsStore.getState().closeDownload("models");
  const { askedIn, setAskedIn } = useMacWindowStore.getState();
  if (askedIn !== "models") return;
  setAskedIn("main");
  if (!useMacConsentStore.getState().isAsking) return;
  cancelOllamaSignIn();
  answerMacConsent(false);
}

function ModelsPage(): React.ReactElement {
  const startChatWith = useStartChatWith();
  const segment = useMacModelsStore((s) => s.segment);
  const hasSheet = useMacWindowStore(isModelsHeld);
  // Only an Ollama that answers can download, as in the File menu.
  const canAdd = useOllamaConnection().status === "running" && !hasSheet;
  const toolbar = useMemo(
    () => ({
      title: "Models",
      isBare: false,
      buttons: [
        {
          id: "downloadModel",
          title: "Add Model",
          subtitle: "Add a model (⇧⌘D)",
          symbol: "plus",
          ...(canAdd ? {} : { isDisabled: true }),
        },
      ],
      // Like everything else in a window with a sheet open.
      segments: { items: SEGMENTS, selected: segment === "local" ? 0 : 1, isDisabled: hasSheet },
    }),
    [canAdd, hasSheet, segment],
  );
  useEffect(() => macShell.setModelsToolbar(toolbar), [toolbar]);
  useEffect(
    () =>
      onMacShell("onSegment", ({ index }) =>
        useMacModelsStore
          .getState()
          .setSegment(index === 0 ? "local" : "cloud"),
      ),
    [],
  );
  useEffect(() => leaveSheets, []);
  const chatWith = useCallback(
    (model: CloudModel): void => {
      macShell.openMain();
      startChatWith(model);
    },
    [startChatWith],
  );
  return (
    <View className="flex-1 bg-mac-content">
      <MacModelsView
        onUseInNewChat={chatWith}
        onOpenOllama={openOllamaApp}
        onSignIn={useSignInFromMac()}
        onReviewConsent={reviewConsent}
        onSwitchAccount={askAboutOtherAccount}
      />
      <MacDownloadSheet />
      <MacConsentSheet />
      <MacSignInSheet />
    </View>
  );
}

export function MacModelsWindow(): React.ReactElement {
  const textScale = useMacTextScale();
  // The first run has one window; Delete All Data leads back to it.
  const isFirstRun = useSettingsStore(
    (s) => !hasCurrentAiConsent(s) && !s.isOnDeviceOnly,
  );
  useEffect(() => {
    if (isFirstRun) macShell.closeModels();
  }, [isFirstRun]);
  return (
    <MacSideWindow name="models" textScale={textScale}>
      {isFirstRun ? null : <ModelsPage />}
    </MacSideWindow>
  );
}
