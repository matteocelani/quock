// The Ollama on this Mac and the account it uses; or, on a Mac without one, Quock's own connection to Ollama Cloud.

import React, { useCallback, useEffect, useState } from "react";
import { MacButton } from "@/components/mac/MacButton";
import { askAboutOtherAccount } from "@/components/mac/onboarding/MacAccountQuestions";
import { AccountGroup } from "@/components/mac/settings/AccountGroup";
import { AddressRow } from "@/components/mac/settings/AddressRow";
import {
  OLLAMA_STATUS_ACTIONS,
  UNKNOWN_VALUE,
  cloudValue,
  formatInstalled,
  ollamaStatusRow,
  type OllamaStatusAction,
} from "@/components/mac/settings/ollamaRows";
import { SettingsGroup, SettingsRow } from "@/components/mac/settings/SettingsForm";
import { useMacAccount } from "@/components/mac/useMacAccount";
import { Text } from "@/components/ui/Text";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { macAlert } from "@/lib/mac/macAlert";
import { macShell } from "@/lib/mac/macShell";
import { useCloudBlock } from "@/lib/ollama/cloudAccess";
import { checkOllama } from "@/lib/ollama/connection";
import { getOllama, openOllamaApp, recheckOllama } from "@/lib/ollama/ollamaApp";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useOllamaAccount } from "@/modules/auth/hooks/useOllamaAccount";
import { useSignInDirectly } from "@/modules/auth/hooks/useSignInDirectly";
import { chooseOllama, refreshOllamaAccount } from "@/modules/auth/lib/ollamaAccount";
import { useListOllamaModels } from "@/modules/models/hooks/useOllamaModels";

const STATUS_ACTIONS: Record<OllamaStatusAction, () => void> = {
  open: openOllamaApp,
  get: getOllama,
  check: recheckOllama,
};

function askToUseOllama(): void {
  macAlert("Use the Ollama on this Mac?", "You'll get its models, and cloud models will use its account.", [
    { text: "Not Now", style: "cancel" },
    { text: "Use Ollama", isPreferred: true, onPress: chooseOllama },
  ]);
}

// design: 50-settings.mac.html#Mac · Settings window · Ollama
// design: 50-settings.mac.html#Mac · Settings window · Ollama, not running
// design: 50-settings.mac.html#Mac · Settings window · Ollama Cloud only
export function OllamaPane(): React.ReactElement {
  const { status, canOpen, version, isCloudOff } = useOllamaConnection();
  const { data: installed } = useListOllamaModels();
  const { view, isDirect, isSigningIn, signIn, askToSignOut } = useMacAccount();
  const block = useCloudBlock();
  const { status: accountStatus } = useOllamaAccount();
  const signInDirectly = useSignInDirectly();
  const [problem, setProblem] = useState<string | null>(null);
  // Another app may have started, updated or signed in Ollama since the last look.
  useEffect(() => {
    void checkOllama();
  }, []);
  const isOllamaAccount = !isDirect && status !== "notInstalled";
  const row = ollamaStatusRow(status, canOpen);
  const { action } = row;
  // Like every sign-in from here, it goes on in the main window.
  const startDirectly = useCallback((): void => {
    macShell.openMain();
    signInDirectly();
  }, [signInDirectly]);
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
            <MacButton label="Manage…" onPress={macShell.openModels} testID="settings-manage-models" />
          </SettingsRow>
        </SettingsGroup>
      )}
      <AccountGroup
        view={view}
        isDirect={isDirect}
        cloudValue={isOllamaAccount ? cloudValue(isCloudOff, block) : null}
        onUseOllama={isDirect && status === "running" ? askToUseOllama : null}
        onSwitchAccount={accountStatus === "differs" && view.kind === "signedIn" ? askAboutOtherAccount : null}
        isSigningIn={isSigningIn}
        onSignIn={signIn}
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
