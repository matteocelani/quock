// Where Ollama answers, and the field that changes it in place. Return takes the new address and Escape leaves the old.

import React, { useState } from "react";
import { MacButton } from "@/components/mac/MacButton";
import { MacField } from "@/components/mac/MacField";
import { addressProblemText, formatAddress } from "@/components/mac/settings/ollamaRows";
import { SettingsRow } from "@/components/mac/settings/SettingsForm";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { MacKeys, type MacKey } from "@/lib/mac/MacKeys";
import { parseOllamaAddress } from "@/lib/ollama/address";
import { changeOllamaAddress } from "@/lib/ollama/connection";
import { OLLAMA_DEFAULT_ADDRESS } from "@/lib/ollama/constants";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";

const KEYS: readonly MacKey[] = ["escape"];

export interface AddressRowProps {
  // The sentence for the group's footer, or null once the field is fine.
  onProblem: (text: string | null) => void;
}

export function AddressRow({ onProblem }: AddressRowProps): React.ReactElement {
  const address = useOllamaPrefsStore((s) => s.address);
  const [draft, setDraft] = useState<string | null>(null);
  const close = (): void => {
    setDraft(null);
    onProblem(null);
  };
  const take = (next: string): void => {
    close();
    void changeOllamaAddress(next);
  };
  const submit = (text: string): void => {
    const result = parseOllamaAddress(text);
    if (result.isValid) take(result.address);
    else onProblem(addressProblemText(result.problem));
  };
  const edit = (text: string): void => {
    setDraft(text);
    onProblem(null);
  };
  if (draft === null) {
    return (
      <SettingsRow label="Address" value={formatAddress(address)}>
        <MacButton label="Change…" onPress={(): void => setDraft(formatAddress(address))} testID="settings-address" />
      </SettingsRow>
    );
  }
  return (
    <SettingsRow label="Address">
      <MacKeys keys={KEYS} onKey={close}>
        <MacField
          value={draft}
          onChangeText={edit}
          onSubmit={submit}
          autoFocus
          accessibilityLabel="Address"
          style={{ width: macSettings.addressWidth }}
          testID="settings-address-field"
        />
      </MacKeys>
      <MacButton
        label="Use Default"
        onPress={(): void => take(OLLAMA_DEFAULT_ADDRESS)}
        testID="settings-address-default"
      />
    </SettingsRow>
  );
}
