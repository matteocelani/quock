// The Models window: the lists, and what they ask. Its toolbar is the system's; the menu bar stays with the main page,
// which is there even with its window closed.

// design: 30-model.mac.html#Mac · Models · on this Mac

import React, { useCallback, useEffect, useMemo } from "react";
import { View } from "react-native";
import { MacSideWindow } from "@/components/mac/MacSideWindow";
import { MacDownloadSheet } from "@/components/mac/models/MacDownloadSheet";
import { MacModelsView } from "@/components/mac/models/MacModelsView";
import { askAboutOtherAccount } from "@/components/mac/onboarding/MacAccountQuestions";
import { macShell, onMacShell } from "@/lib/mac/macShell";
import { openOllamaApp } from "@/lib/ollama/ollamaApp";
import { useMacTextScale } from "@/lib/stores/macPrefs.store";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { askMacConsent } from "@/modules/auth/stores/macConsent.store";
import { useStartChatWith } from "@/modules/chat/hooks/useStartChatWith";
import type { CloudModel } from "@/modules/models/api/models";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

const SEGMENTS = ["On This Mac", "Ollama Cloud"] as const;
const reviewConsent = (): void => void askMacConsent();

function ModelsPage(): React.ReactElement {
  const startChatWith = useStartChatWith();
  const segment = useMacModelsStore((s) => s.segment);
  const hasSheet = useMacWindowStore((s) => s.openSheets > 0);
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
          ...(hasSheet ? { isDisabled: true } : {}),
        },
      ],
      segments: { items: SEGMENTS, selected: segment === "local" ? 0 : 1 },
    }),
    [hasSheet, segment],
  );
  useEffect(() => macShell.setModelsToolbar(toolbar), [toolbar]);
  useEffect(
    () => onMacShell("onSegment", ({ index }) => useMacModelsStore.getState().setSegment(index === 0 ? "local" : "cloud")),
    [],
  );
  // A sheet goes with its window, and must not come back with the next one.
  useEffect(() => (): void => useMacModelsStore.getState().closeDownload("models"), []);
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
    </View>
  );
}

export function MacModelsWindow(): React.ReactElement {
  const textScale = useMacTextScale();
  return (
    <MacSideWindow name="models" textScale={textScale}>
      <ModelsPage />
    </MacSideWindow>
  );
}
