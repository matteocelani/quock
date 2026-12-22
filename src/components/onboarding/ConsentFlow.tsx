// Consent's behaviour. Agree & Sign In records consent and opens ollama.com in the system sheet; Use On-Device Only
// records no cloud consent and goes to Home with a model on this phone (the picker opens when there is none yet).

import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React from "react";
import { ConsentScreen } from "@/components/onboarding/ConsentScreen";
import { LEGAL_URLS, OLLAMA_LINKS } from "@/lib/api/config";
import { timingsNamed } from "@/lib/design/tokens";
import { isOnDeviceSupported } from "@/lib/onDevice/onDeviceLLM";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useAuthContext } from "@/modules/auth/context/AuthContext";
import { useConsentSignIn } from "@/modules/auth/hooks/useConsentSignIn";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";

// Home is up behind the route change before the picker slides over it.
const PICKER_AFTER_NAVIGATION_MS = timingsNamed.sheetCloseTail + timingsNamed.sheetSlide;

function openExternal(url: string): void {
  WebBrowser.openBrowserAsync(url).catch((err: unknown) => {
    console.warn("ConsentFlow: openBrowserAsync failed", err);
  });
}

export function ConsentFlow(): React.ReactElement {
  const router = useRouter();
  const { status } = useAuthContext();
  const isSignedIn = status === "authenticated";
  const { phase, errorMessage, start } = useConsentSignIn();
  const hasEverConsented = useSettingsStore((s) => s.aiConsentAcceptedAt !== null);
  const isStoredMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const acceptAiConsent = useSettingsStore((s) => s.acceptAiConsent);
  const setMemoryEnabled = useSettingsStore((s) => s.setMemoryEnabled);
  const setOnDeviceOnly = useSettingsStore((s) => s.setOnDeviceOnly);
  const openPicker = useOverlayStore((s) => s.openModelPicker);
  const { data: installedModels } = useListInstalledOnDeviceModels();
  const hasInstalledModel = (installedModels ?? []).length > 0;
  // Memory is a choice made here, so it starts off for someone who has not chosen yet.
  const [isMemoryOn, setMemoryOn] = React.useState<boolean>(hasEverConsented ? isStoredMemoryEnabled : false);
  const isOpening = phase === "opening";
  const handleAgree = React.useCallback((): void => {
    if (isOpening) return;
    acceptAiConsent();
    setMemoryEnabled(isMemoryOn);
    // The on-device choice stays until sign-in lands (the route guard clears it then), so a cancelled sheet keeps it.
    // Signed in already (new wording): nothing to open, the route guard carries on to Home.
    if (!isSignedIn) void start();
  }, [acceptAiConsent, isMemoryOn, isOpening, isSignedIn, setMemoryEnabled, start]);
  const handleUseOnDevice = React.useCallback((): void => {
    if (isOpening) return;
    setMemoryEnabled(isMemoryOn);
    setOnDeviceOnly(true);
    router.replace("/c");
    // A first run has no model on this phone yet: the picker opens on Local so one can be downloaded.
    if (!hasInstalledModel) {
      setTimeout((): void => openPicker("default", "local"), PICKER_AFTER_NAVIGATION_MS);
    }
  }, [hasInstalledModel, isMemoryOn, isOpening, openPicker, router, setMemoryEnabled, setOnDeviceOnly]);
  return (
    <ConsentScreen
      isOpening={isOpening}
      errorMessage={errorMessage}
      isSignedIn={isSignedIn}
      canUseOnDevice={isOnDeviceSupported() || __DEV__}
      isMemoryOn={isMemoryOn}
      onMemoryChange={setMemoryOn}
      onAgree={handleAgree}
      onUseOnDevice={handleUseOnDevice}
      onOpenCloudDocs={(): void => openExternal(OLLAMA_LINKS.cloudDocs)}
      onOpenPrivacy={(): void => openExternal(LEGAL_URLS.privacy)}
      onOpenTerms={(): void => openExternal(LEGAL_URLS.terms)}
    />
  );
}
