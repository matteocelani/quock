// Where the words go: the consent and its date, what leaves the Mac and when, what stays, and what erases it.

import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import React, { useCallback } from "react";
import { Linking, View } from "react-native";
import { MacButton } from "@/components/mac/MacButton";
import { MacPressable } from "@/components/mac/MacPressable";
import { SettingsGroup, SettingsRow } from "@/components/mac/settings/SettingsForm";
import { Icon } from "@/components/ui/Icon";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { linkFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { macAlert } from "@/lib/mac/macAlert";
import { macShell } from "@/lib/mac/macShell";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { askMacConsent } from "@/modules/auth/stores/macConsent.store";
import { useClearMacChats } from "@/modules/settings/hooks/useClearMacChats";
import { useRevokeAiConsent } from "@/modules/settings/hooks/useRevokeAiConsent";
import { useStopSharing } from "@/modules/settings/hooks/useStopSharing";
import { formatAgreedOn } from "@/modules/settings/lib/aiData";
import { formatChatSize } from "@/modules/settings/lib/settingsSummary";

const { arrow } = macSettings;

// The consent is a sheet of the main window.
function reviewConsent(): void {
  macShell.openMain();
  void askMacConsent();
}

// design: 50-settings.mac.html#Mac · Settings window · Privacy
export function PrivacyPane(): React.ReactElement {
  const toast = useToast();
  const isSharing = useSettingsStore(hasCurrentAiConsent);
  const agreedOn = formatAgreedOn(useSettingsStore((s) => s.aiConsentAcceptedAt));
  const stopSharing = useStopSharing();
  const { confirmRevoke } = useRevokeAiConsent();
  const { bytes, hasOthers, clearMine, clearEveryone } = useClearMacChats();
  const openPolicy = useCallback((): void => {
    Linking.openURL(OLLAMA_LINKS.privacy).catch((err: unknown) => {
      console.warn("[settings] could not open Ollama's privacy policy", err);
      toast(linkFailedToast(OLLAMA_LINKS.privacy));
    });
  }, [toast]);
  const askToClear = (): void => {
    macAlert("Delete all chats on this Mac?", `They use ${formatChatSize(bytes)}. This can't be undone.`, [
      { text: "Delete All Chats", style: "destructive", onPress: clearEveryone },
      ...(hasOthers ? [{ text: "Delete My Chats", style: "destructive" as const, onPress: clearMine }] : []),
      { text: "Cancel", style: "cancel" },
    ]);
  };
  const askToDeleteEverything = (): void => {
    macAlert(
      "Delete all data?",
      "This erases every chat, remembered fact and custom instruction on this Mac and removes your consent. Ollama, its models and its account are not touched. It can't be undone.",
      [
        { text: "Delete All Data", style: "destructive", onPress: confirmRevoke },
        { text: "Cancel", style: "cancel" },
      ],
    );
  };
  return (
    <>
      <SettingsGroup
        footer={
          isSharing
            ? "Cloud models stop; your chats stay. Models on this Mac keep working."
            : "Cloud models and web search are off. Models on this Mac keep working."
        }
      >
        <SettingsRow label="AI data sharing" value={!isSharing ? "Off" : agreedOn === null ? "On" : `On since ${agreedOn}`}>
          {isSharing ? (
            <MacButton label="Stop Sharing" onPress={stopSharing} testID="settings-stop-sharing" />
          ) : (
            <MacButton label="Review and Turn On…" onPress={reviewConsent} testID="settings-review-consent" />
          )}
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup label="Sent to Ollama Cloud, only with a cloud model or web search">
        <SettingsRow label="Your messages" />
        <SettingsRow label="Attachments" />
        <SettingsRow label="Remembered facts" value="When Memory is on" />
        <SettingsRow label="Web searches" value="When Search is on" />
      </SettingsGroup>
      <SettingsGroup label="Stored" footer="Chat history is also in your Time Machine backup, if you use one.">
        <SettingsRow label="Chat history" value="On this Mac" />
        <SettingsRow label="Quock servers" value="None" />
        <SettingsRow label="Analytics" value="None" />
      </SettingsGroup>
      <SettingsGroup footer="How long Ollama Cloud keeps what you send, and whether it's used for training, is up to Ollama.">
        <MacPressable
          onPress={openPolicy}
          accessibilityRole="link"
          accessibilityLabel="Ollama's privacy policy"
          testID="settings-ollama-policy"
        >
          <SettingsRow label="Ollama's privacy policy">
            <View style={{ marginRight: arrow.offset }}>
              <Icon icon={ArrowUpRight} size={arrow.glyph} tone="muted" />
            </View>
          </SettingsRow>
        </MacPressable>
      </SettingsGroup>
      <SettingsGroup>
        <SettingsRow label="Clear chats" value={formatChatSize(bytes)}>
          <MacButton label="Clear…" isDisabled={bytes === 0} onPress={askToClear} testID="settings-clear-chats" />
        </SettingsRow>
        <SettingsRow>
          <MacButton
            label="Delete All Data…"
            isDestructive
            onPress={askToDeleteEverything}
            testID="settings-delete-all"
          />
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
