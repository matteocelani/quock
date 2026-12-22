// AI data sharing: its status, what is sent to Ollama Cloud for each reply, what is stored and where, the retention
// link, then two separate actions: Stop Sharing (or, once off, Review and Turn Sharing On) and the red Delete All Data reset.

import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import { View } from "react-native";
import BookUser from "lucide-react-native/icons/book-user";
import EyeOff from "lucide-react-native/icons/eye-off";
import Globe from "lucide-react-native/icons/globe";
import MessageSquareText from "lucide-react-native/icons/message-square-text";
import Paperclip from "lucide-react-native/icons/paperclip";
import ServerOff from "lucide-react-native/icons/server-off";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import ShieldOff from "lucide-react-native/icons/shield-off";
import Smartphone from "lucide-react-native/icons/smartphone";
import { type LucideIcon } from "lucide-react-native";
import type { SettingsSample } from "@/components/settings/settingsSample";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { Button } from "@/components/ui/Button";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, opacity } from "@/lib/design/tokens";
import { linkFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useStartSignIn } from "@/modules/auth/hooks/useStartSignIn";
import { useStopSharing } from "@/modules/settings/hooks/useStopSharing";
import { useRevokeAiConsent } from "@/modules/settings/hooks/useRevokeAiConsent";
import { formatAgreedOn } from "@/modules/settings/lib/aiData";
import { deviceNoun } from "@/lib/device/idiom";

const STATUS = componentLayout.aiDataStatus;

interface WashedIconProps {
  icon: LucideIcon;
  color: string;
  box: number;
  radius: number;
  glyph: number;
}
// The status tile: the row tile's hue wash (Row iconTint) at the 44pt header size.
function WashedIcon({ icon, color, box, radius, glyph }: WashedIconProps): React.ReactElement {
  return (
    <View
      className="items-center justify-center"
      style={{ width: box, height: box, borderRadius: radius, backgroundColor: withAlpha(color, opacity.hueWash) }}
    >
      <Icon icon={icon} size={glyph} color={color} />
    </View>
  );
}

export interface AiDataViewProps {
  sample?: SettingsSample;
}

// design: 50-settings.html#Settings · AI data
export function AiDataView({ sample }: AiDataViewProps): React.ReactElement {
  const colors = useThemeColors();
  const toast = useToast();
  const storedAcceptedAt = useSettingsStore((s) => s.aiConsentAcceptedAt);
  const acceptedAt = sample?.agreedAt ?? storedAcceptedAt;
  const isOnDeviceOnly = useSettingsStore((s) => s.isOnDeviceOnly);
  const stopSharing = useStopSharing();
  const startSignIn = useStartSignIn();
  const { isConfirmOpen, openConfirm, closeConfirm, confirmRevoke } = useRevokeAiConsent();
  const isSharing = !isOnDeviceOnly;
  const agreedOn = formatAgreedOn(acceptedAt);
  const openPrivacy = useCallback((): void => {
    WebBrowser.openBrowserAsync(OLLAMA_LINKS.privacy).catch((err: unknown) => {
      console.warn("AiDataView: failed to open Ollama's privacy policy", err);
      toast(linkFailedToast(OLLAMA_LINKS.privacy));
    });
  }, [toast]);
  return (
    <SettingsPage
      title="AI Data Sharing"
      testID="settings-ai-data-page"
      isAtEnd={sample?.isAtEnd}
      // design: 50-settings.html#Settings · delete all data
      overlays={
        <ConfirmDialog
          isOpen={isConfirmOpen || sample?.overlay === "delete-all"}
          title="Delete all data?"
          message={`This erases every chat and remembered fact on this ${deviceNoun()} and signs you out. It can’t be undone.`}
          tone="destructive"
          actionLayout="stacked"
          confirmLabel="Delete All Data"
          onConfirm={confirmRevoke}
          onCancel={closeConfirm}
          testID="ai-data-revoke-confirm"
        />
      }
    >
      <Section>
        <HStack gap={14} style={{ paddingVertical: STATUS.padY, paddingHorizontal: componentLayout.listSection.insetX }}>
          <WashedIcon
            icon={isSharing ? ShieldCheck : ShieldOff}
            color={isSharing ? colors.green : colors.labelSecondary}
            box={STATUS.tile}
            radius={STATUS.tileRadius}
            glyph={STATUS.glyph}
          />
          <View className="flex-1" style={{ gap: STATUS.lineGap }}>
            <Text variant="headline">{isSharing ? "Sharing is on" : "Sharing is off"}</Text>
            <Text variant="subhead" tone="muted">
              {isSharing
                ? agreedOn !== null
                  ? `You agreed on ${agreedOn}.`
                  : "Cloud models are available."
                : "Cloud models are off. On-device models still work."}
            </Text>
          </View>
        </HStack>
      </Section>
      <Section label="Sent to Ollama Cloud for each reply">
        <Row icon={MessageSquareText} iconTint={colors.blue} label="Your messages" />
        <Row icon={Paperclip} iconTint={colors.blue} label="Attachments" />
        <Row icon={BookUser} iconTint={colors.blue} label="Remembered facts" subtitle="When Memory is on" />
        <Row icon={Globe} iconTint={colors.blue} label="Web searches" subtitle="When Search is on" />
      </Section>
      <Section label="Stored" footer="Chat history is also in your iCloud Backup, if it’s on.">
        <Row icon={Smartphone} iconTint={colors.green} label="Chat history" value={`This ${deviceNoun()}`} />
        <Row icon={ServerOff} iconTint={colors.green} label="Quock servers" value="None" />
        <Row icon={EyeOff} iconTint={colors.green} label="Analytics" value="None" />
      </Section>
      <Section
        label="Retention and training"
        footer="How long Ollama Cloud keeps what you send, and whether it’s used for training, is up to Ollama."
      >
        <Row label="Ollama’s privacy policy" tone="accent" accessory="external" onPress={openPrivacy} />
      </Section>
      {/* design: 50-settings.html#Settings · AI data bottom */}
      {isSharing ? (
        <Section hasCard={false} footer="Cloud models stop; your chats stay. On-device models keep working.">
          <Button variant="card" size="lg" isFullWidth onPress={stopSharing} testID="ai-data-stop">
            Stop Sharing (Use On-Device Only)
          </Button>
        </Section>
      ) : (
        <Section hasCard={false} footer="Opens the consent again. Cloud models work once you agree and sign in.">
          <Button variant="card" size="lg" isFullWidth onPress={startSignIn} testID="ai-data-resume">
            Review and Turn Sharing On
          </Button>
        </Section>
      )}
      <Section hasCard={false} footer={`Erases every chat and remembered fact on this ${deviceNoun()} and signs you out.`}>
        <Button variant="card" tone="destructive" size="lg" isFullWidth onPress={openConfirm} testID="ai-data-revoke">
          Delete All Data
        </Button>
      </Section>
    </SettingsPage>
  );
}
