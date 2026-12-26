// Consent's behaviour. Agree & Sign In records consent and opens ollama.com in the system sheet; Use On-Device Only
// records no cloud consent and goes to Home with a model on this phone (the picker opens when there is none yet).

import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React from "react";
import { ConsentScreen } from "@/components/onboarding/ConsentScreen";
import { LEGAL_URLS, OLLAMA_LINKS } from "@/lib/api/config";
import { linkFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useAuthContext } from "@/modules/auth/context/AuthContext";
import { useConsentSignIn } from "@/modules/auth/hooks/useConsentSignIn";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";
import { useOnDeviceSupport } from "@/modules/models/hooks/useOnDeviceSupport";

export function ConsentFlow(): React.ReactElement {
  const router = useRouter();
  const toast = useToast();
  const openExternal = React.useCallback(
    (url: string): void => {
      WebBrowser.openBrowserAsync(url).catch((err: unknown) => {
        console.warn("ConsentFlow: openBrowserAsync failed", err);
        toast(linkFailedToast(url));
      });
    },
    [toast],
  );
  const { status } = useAuthContext();
  const isSignedIn = status === "authenticated";
  const { phase, errorMessage, start } = useConsentSignIn();
  const hasEverConsented = useSettingsStore((s) => s.aiConsentAcceptedAt !== null);
  const isStoredMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const acceptAiConsent = useSettingsStore((s) => s.acceptAiConsent);
  const setMemoryEnabled = useSettingsStore((s) => s.setMemoryEnabled);
  const setOnDeviceOnly = useSettingsStore((s) => s.setOnDeviceOnly);
  const { data: installedModels } = useListInstalledOnDeviceModels();
  const { canDownload, hasLocalModels, canUseLocalModel } = useOnDeviceSupport();
  // Usable with nothing to download means Apple Intelligence is the one local model, and it is ready.
  const hasReadyModel = (installedModels ?? []).length > 0 || (!canDownload && canUseLocalModel);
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
    // With no model ready yet, the chat it lands on opens the picker on Local, to download one or turn one on.
    router.replace(hasReadyModel ? "/c" : { pathname: "/c", params: { picker: "local" } });
  }, [hasReadyModel, isMemoryOn, isOpening, router, setMemoryEnabled, setOnDeviceOnly]);
  return (
    <ConsentScreen
      isOpening={isOpening}
      errorMessage={errorMessage}
      isSignedIn={isSignedIn}
      canUseOnDevice={hasLocalModels || __DEV__}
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
