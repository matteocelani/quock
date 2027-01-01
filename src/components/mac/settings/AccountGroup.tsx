// Whose account answers cloud models: the one the Mac's Ollama holds, or Quock's own where this Mac has no Ollama.

import React from "react";
import { MacButton } from "@/components/mac/MacButton";
import { UNKNOWN_VALUE, type AccountView } from "@/components/mac/settings/ollamaRows";
import { SettingsGroup, SettingsRow } from "@/components/mac/settings/SettingsForm";
import { formatPlanLabel } from "@/modules/settings/lib/accountFacts";

export interface AccountGroupProps {
  view: AccountView;
  isDirect: boolean;
  // Null where no Ollama holds the account, which then has nothing to say about the cloud.
  cloudValue: string | null;
  // Offered over the direct connection once Ollama is found.
  onUseOllama: (() => void) | null;
  // Offered while the account named here is not the one whose chats are on screen.
  onSwitchAccount: (() => void) | null;
  isSigningIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onRetry: () => void;
  // Where no Ollama answers and none can be opened: the way to the cloud without it.
  onConnectDirectly: (() => void) | null;
}

function orUnknown(value: string | null | undefined): string {
  return value === undefined || value === null || value === "" ? UNKNOWN_VALUE : value;
}

export function AccountGroup({
  view,
  isDirect,
  cloudValue,
  onUseOllama,
  onSwitchAccount,
  isSigningIn,
  onSignIn,
  onSignOut,
  onRetry,
  onConnectDirectly,
}: AccountGroupProps): React.ReactElement {
  const user = view.kind === "signedIn" ? view.user : null;
  const label = isDirect ? "Connected to Ollama Cloud directly" : "Account";
  const footer = cloudValue === null
    ? {}
    : { footer: "This is Ollama's account on this Mac. The Ollama app and the ollama command use it too." };
  if (view.kind === "unavailable") {
    if (onConnectDirectly !== null) {
      return (
        <SettingsGroup label={label} footer="Without Ollama on this Mac, Quock can sign in to Ollama Cloud itself.">
          <SettingsRow label="Ollama Cloud">
            <MacButton label="Connect Directly…" onPress={onConnectDirectly} isBusy={isSigningIn} testID="settings-connect-directly" />
          </SettingsRow>
        </SettingsGroup>
      );
    }
    return (
      <SettingsGroup label={label} {...footer}>
        {view.canRetry ? (
          <SettingsRow label="Couldn't check your account">
            <MacButton label="Try Again" onPress={onRetry} testID="settings-account-retry" />
          </SettingsRow>
        ) : (
          <SettingsRow label="Couldn't check your account" />
        )}
      </SettingsGroup>
    );
  }
  return (
    <SettingsGroup label={label} {...footer}>
      {view.kind === "signedOut" ? null : <SettingsRow label="Name" value={orUnknown(user?.name)} />}
      {view.kind === "signedOut" ? null : <SettingsRow label="Email" value={orUnknown(user?.email)} />}
      {view.kind === "signedOut" ? null : <SettingsRow label="Plan" value={orUnknown(formatPlanLabel(user?.plan))} />}
      {cloudValue === null ? null : <SettingsRow label="Cloud models and web search" value={cloudValue} />}
      {view.kind === "checking" ? null : (
        <SettingsRow>
          {onUseOllama !== null ? (
            <MacButton label="Use Ollama on This Mac…" onPress={onUseOllama} testID="settings-use-ollama" />
          ) : null}
          {onSwitchAccount !== null ? (
            <MacButton label="Switch Account…" onPress={onSwitchAccount} testID="settings-switch-account" />
          ) : null}
          {view.kind === "signedIn" ? (
            <MacButton label="Sign Out…" onPress={onSignOut} testID="settings-sign-out" />
          ) : (
            <MacButton label="Sign In…" onPress={onSignIn} isBusy={isSigningIn} testID="settings-sign-in" />
          )}
        </SettingsRow>
      )}
    </SettingsGroup>
  );
}
