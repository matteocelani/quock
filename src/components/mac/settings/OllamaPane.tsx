// The Ollama on this Mac and the account it uses; or, on a Mac without one, Quock's own connection to Ollama Cloud.

import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
import { MacButton } from "@/components/mac/MacButton";
import { AccountGroup } from "@/components/mac/settings/AccountGroup";
import { AddressRow } from "@/components/mac/settings/AddressRow";
import {
  OLLAMA_STATUS_ACTIONS,
  UNKNOWN_VALUE,
  accountView,
  formatInstalled,
  ollamaStatusRow,
  type OllamaStatusAction,
} from "@/components/mac/settings/ollamaRows";
import { SettingsGroup, SettingsRow } from "@/components/mac/settings/SettingsForm";
import { Text } from "@/components/ui/Text";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { signOutFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { macShell } from "@/lib/mac/macShell";
import { checkOllama } from "@/lib/ollama/connection";
import { getOllama, openOllamaApp, recheckOllama } from "@/lib/ollama/ollamaApp";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useAuth, useSignOut } from "@/modules/auth/hooks/useAuth";
import { useOllamaAccount } from "@/modules/auth/hooks/useOllamaAccount";
import { useSignInDirectly } from "@/modules/auth/hooks/useSignInDirectly";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { chooseOllama, refreshOllamaAccount } from "@/modules/auth/lib/ollamaAccount";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";
import { useListOllamaModels } from "@/modules/models/hooks/useOllamaModels";

const MODELS_VIEW = "/c/models";
const STATUS_ACTIONS: Record<OllamaStatusAction, () => void> = {
  open: openOllamaApp,
  get: getOllama,
  check: recheckOllama,
};

function askToUseOllama(): void {
  Alert.alert("Use the Ollama on this Mac?", "You'll get its models, and cloud models will use its account.", [
    { text: "Not Now", style: "cancel" },
    { text: "Use Ollama", isPreferred: true, onPress: chooseOllama },
  ]);
}

// design: 50-settings.mac.html#Mac · Settings window · Ollama
// design: 50-settings.mac.html#Mac · Settings window · Ollama, not running
// design: 50-settings.mac.html#Mac · Settings window · Ollama Cloud only
export function OllamaPane(): React.ReactElement {
  const router = useRouter();
  const toast = useToast();
  const { status, canOpen, version, isCloudOff } = useOllamaConnection();
  const { data: installed } = useListOllamaModels();
  const cloudBackend = useOllamaPrefsStore((s) => s.cloudBackend);
  const account = useOllamaAccount();
  const { user: directUser } = useAuth();
  const { signOut } = useSignOut();
  const signIn = useSignInFromMac();
  const signInDirectly = useSignInDirectly();
  const isSigningIn = useOllamaSignInStore((s) => s.phase === "opening" || s.phase === "waiting");
  const [problem, setProblem] = useState<string | null>(null);
  // Another app may have started, updated or signed in Ollama since the last look.
  useEffect(() => {
    void checkOllama();
  }, []);
  const isDirect = cloudBackend === "direct";
  const isOllamaAccount = !isDirect && status !== "notInstalled";
  const row = ollamaStatusRow(status, canOpen);
  const { action } = row;
  const endSession = useCallback((): void => {
    const run = (): void => {
      signOut().catch((err: unknown) => {
        console.warn("[settings] sign-out failed", err);
        toast(signOutFailedToast(run));
      });
    };
    run();
  }, [signOut, toast]);
  const askToSignOut = useCallback((): void => {
    Alert.alert(
      isDirect ? "Sign out of Ollama Cloud?" : "Sign out of Ollama on this Mac?",
      isDirect ? "Your chats stay on this Mac." : "The Ollama app and the ollama command are signed out too. Your chats stay here.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Sign Out", style: "destructive", onPress: endSession },
      ],
    );
  }, [endSession, isDirect]);
  // The consent and the wait for the browser are sheets of the main window.
  const startSignIn = useCallback((): void => {
    macShell.openMain();
    void signIn();
  }, [signIn]);
  const startDirectly = useCallback((): void => {
    macShell.openMain();
    signInDirectly();
  }, [signInDirectly]);
  const showModels = useCallback((): void => {
    macShell.openMain();
    router.replace(MODELS_VIEW);
  }, [router]);
  const footer = problem ?? (status === "notRunning" && !canOpen ? "Start it the way you usually do. Quock connects by itself." : null);
  return (
    <>
      {isDirect ? null : (
        <SettingsGroup label="On this Mac" {...(footer !== null ? { footer } : {})}>
          <SettingsRow label="Status" value={row.value} dot={row.dot}>
            {action !== null ? (
              <MacButton
                label={OLLAMA_STATUS_ACTIONS[action]}
                onPress={STATUS_ACTIONS[action]}
                testID="settings-ollama-action"
              />
            ) : undefined}
          </SettingsRow>
          <SettingsRow label="Version" value={version ?? UNKNOWN_VALUE} />
          <AddressRow onProblem={setProblem} />
          <SettingsRow label="Models" value={formatInstalled(status, installed?.map((model) => model.bytes))}>
            <MacButton label="Manage…" onPress={showModels} testID="settings-manage-models" />
          </SettingsRow>
        </SettingsGroup>
      )}
      <AccountGroup
        view={accountView({
          cloudBackend,
          status,
          accountStatus: account.status,
          user: account.user,
          otherUser: account.otherUser,
          directUser,
        })}
        isDirect={isDirect}
        isCloudOff={isOllamaAccount ? isCloudOff : null}
        onUseOllama={isDirect && status === "running" ? askToUseOllama : null}
        isSigningIn={isSigningIn}
        onSignIn={startSignIn}
        onSignOut={askToSignOut}
        onConnectDirectly={status === "notRunning" && !canOpen ? startDirectly : null}
        onRetry={(): void => void refreshOllamaAccount()}
      />
      <Text variant="subhead" tone="muted" style={{ paddingHorizontal: macSettings.group.inset }}>
        {"Quock isn't affiliated with or endorsed by Ollama, Inc."}
      </Text>
    </>
  );
}
