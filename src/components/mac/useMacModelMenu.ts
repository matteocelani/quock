// The model menu with what it stands on: the models here and in the cloud now, and what each item does.

import { useCallback, useMemo } from "react";
import { macModelMenu, readMacModelItem, type MacModelAction } from "@/components/mac/modelMenu";
import { askAboutOtherAccount } from "@/components/mac/onboarding/MacAccountQuestions";
import { useOpenSystemSettings } from "@/components/mac/useOpenSystemSettings";
import { macShell } from "@/lib/mac/macShell";
import type { MacMenuItem } from "@/lib/mac/types";
import { explainOldOllama, explainRefusedOllama } from "@/lib/ollama/ollamaAlerts";
import { getOllama, openOllamaApp, recheckOllama } from "@/lib/ollama/ollamaApp";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { APPLE_INTELLIGENCE_MODEL } from "@/lib/onDevice/appleIntelligence";
import { useCloudHold } from "@/modules/auth/hooks/useCloudHold";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { turnCloudOn } from "@/modules/auth/lib/cloudSwitch";
import { askMacConsent } from "@/modules/auth/stores/macConsent.store";
import type { CloudModel } from "@/modules/models/api/models";
import { useAppleIntelligence } from "@/modules/models/hooks/useAppleIntelligence";
import { findAvailableModel, useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { useListLoadedModels, useListOllamaModels } from "@/modules/models/hooks/useOllamaModels";
import { modelPopularRank } from "@/modules/models/lib/catalog";
import { downloadsLabel } from "@/modules/models/lib/macModelWords";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";
import { useOllamaPullsStore } from "@/modules/models/stores/ollamaPulls.store";

const APPLE_SETTINGS = "x-apple.systempreferences:com.apple.Siri-Settings.extension";

export interface UseMacModelMenuArgs {
  selectedName: string | null;
  onSelect: (model: CloudModel) => void;
  // False in Settings, where the menu only picks.
  isManageShown: boolean;
}

export interface MacModelMenuResult {
  items: readonly MacMenuItem[];
  onItemPress: (id: string) => void;
}

function byPopularity(a: CloudModel, b: CloudModel): number {
  const last = Number.MAX_SAFE_INTEGER;
  return (modelPopularRank(a.name) ?? last) - (modelPopularRank(b.name) ?? last);
}

export function useMacModelMenu({ selectedName, onSelect, isManageShown }: UseMacModelMenuArgs): MacModelMenuResult {
  const { data: models, isError } = useAvailableModels();
  const { data: installed } = useListOllamaModels();
  const { data: loaded } = useListLoadedModels();
  const apple = useAppleIntelligence();
  const { status, canOpen } = useOllamaConnection();
  const cloudHold = useCloudHold();
  const signIn = useSignInFromMac();
  const downloadLine = useOllamaPullsStore((s) => (isManageShown ? downloadsLabel([...s.pulls.values()]) : null));
  const items = useMemo(() => {
    const listed = (models ?? []).filter((model) => model.isOnDevice !== true);
    const cloud = [...listed].sort(byPopularity);
    const inMemory = new Set((loaded ?? []).map((model) => model.model));
    return macModelMenu({
      selectedName,
      local: (installed ?? []).map(({ model, bytes }) => ({ name: model, bytes, isLoaded: inMemory.has(model) })),
      // In the order Ollama recommends them, as on the iPhone.
      recommended: listed.filter((model) => model.isRecommended === true).map((model) => model.name),
      cloud: cloud.map((model) => model.name),
      apple,
      ollama: status,
      canOpenOllama: canOpen,
      cloudHold,
      isOffline: isError,
      isManageShown,
      downloadLine,
    });
  }, [apple, canOpen, cloudHold, downloadLine, installed, isError, isManageShown, loaded, models, selectedName, status]);
  const openSystemSettings = useOpenSystemSettings();
  const runAction = useCallback(
    (action: MacModelAction): void => {
      const run: Record<MacModelAction, () => void> = {
        openOllama: () => {
          if (status === "tooOld") explainOldOllama();
          else if (status === "refused") explainRefusedOllama();
          else openOllamaApp();
        },
        checkOllama: recheckOllama,
        getOllama,
        downloadModel: () => {
          macShell.openMain();
          useMacModelsStore.getState().openDownload("main");
        },
        // Asked in the side window the person is in, and otherwise in the main one, which can be minimised.
        turnCloudOn: () => {
          const { frontWindow } = useMacWindowStore.getState();
          if (frontWindow === "models" || frontWindow === "settings") {
            void turnCloudOn();
            return;
          }
          macShell.openMain();
          void turnCloudOn("main");
        },
        switchAccount: askAboutOtherAccount,
        checkAccount: () => useOllamaStore.getState().requestAccountCheck(),
        // Both ask in a sheet of the main window, which can be closed or behind Settings.
        signIn: () => {
          macShell.openMain();
          signIn();
        },
        reviewConsent: () => {
          macShell.openMain();
          void askMacConsent();
        },
        manageModels: macShell.openModels,
        appleSettings: () => openSystemSettings(APPLE_SETTINGS),
      };
      run[action]();
    },
    [openSystemSettings, signIn, status],
  );
  const onItemPress = useCallback(
    (id: string): void => {
      const pick = readMacModelItem(id);
      if (pick === null) return;
      if (pick.kind === "action") {
        runAction(pick.action);
        return;
      }
      const model = findAvailableModel(pick.name, models ?? []);
      if (model !== null) onSelect(model);
      else if (pick.name !== APPLE_INTELLIGENCE_MODEL) console.warn("useMacModelMenu: model left the list", pick.name);
    },
    [models, onSelect, runAction],
  );
  return useMemo(() => ({ items, onItemPress }), [items, onItemPress]);
}
