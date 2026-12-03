// AI data sharing: its status, what is sent to Ollama Cloud for each reply, what is stored and where, the retention
// link, then two separate actions: Stop Sharing (on-device only) and the red Delete All Data reset.

import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import { Text, View } from "react-native";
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
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { withAlpha } from "@/lib/design/color";
import { componentLayout } from "@/lib/design/tokens";
import { useToast } from "@/lib/hooks/useToast";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useStartSignIn } from "@/modules/auth/hooks/useStartSignIn";
import { useStopSharing } from "@/modules/settings/hooks/useStopSharing";
import { useRevokeAiConsent } from "@/modules/settings/hooks/useRevokeAiConsent";
import { formatAgreedOn } from "@/modules/settings/lib/aiData";

const WASH = 0.15;
const STATUS_BOX = 44;
const STATUS_BOX_RADIUS = 13;
const ROW_BOX_RADIUS = 9;

interface WashedIconProps {
  icon: LucideIcon;
  color: string;
  box: number;
  radius: number;
  glyph: number;
}
// The design's tinted tile: the hue at 15% behind a glyph of the same hue.
function WashedIcon({ icon: Icon, color, box, radius, glyph }: WashedIconProps): React.ReactElement {
  return (
    <View
      className="items-center justify-center"
      style={{ width: box, height: box, borderRadius: radius, backgroundColor: withAlpha(color, WASH) }}
    >
      <Icon size={glyph} color={color} strokeWidth={2} />
    </View>
  );
}

export function AiDataView({ sample }: { sample?: SettingsSample }): React.ReactElement {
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
      toast({ title: "Could not open link", tone: "error" });
    });
  }, [toast]);
  const sent = (icon: LucideIcon): React.ReactElement => (
    <WashedIcon icon={icon} color={colors.blue} box={componentLayout.listSection.iconTile} radius={ROW_BOX_RADIUS} glyph={17} />
  );
  const stored = (icon: LucideIcon): React.ReactElement => (
    <WashedIcon icon={icon} color={colors.green} box={componentLayout.listSection.iconTile} radius={ROW_BOX_RADIUS} glyph={17} />
  );
  return (
    <SettingsPage
      title="AI Data Sharing"
      testID="settings-ai-data-page"
      isAtEnd={sample?.isAtEnd}
      overlays={
        <ConfirmDialog
          visible={isConfirmOpen || sample?.overlay === "delete-all"}
          title="Delete all data?"
          message="This erases every chat and remembered fact on this iPhone and signs you out. It can’t be undone."
          destructive
          actionLayout="stacked"
          confirmLabel="Delete All Data"
          onConfirm={confirmRevoke}
          onCancel={closeConfirm}
          testID="ai-data-revoke-confirm"
        />
      }
    >
      <Section>
        <View
          className="flex-row items-center"
          style={{ paddingVertical: 14, paddingHorizontal: componentLayout.listSection.insetX, gap: 14 }}
        >
          <WashedIcon
            icon={isSharing ? ShieldCheck : ShieldOff}
            color={isSharing ? colors.green : colors.labelSecondary}
            box={STATUS_BOX}
            radius={STATUS_BOX_RADIUS}
            glyph={22}
          />
          <View className="flex-1" style={{ gap: 1 }}>
            <Text className="font-sans font-semibold text-headline text-foreground">
              {isSharing ? "Sharing is on" : "Sharing is off"}
            </Text>
            <Text className="font-sans text-subhead text-label-secondary">
              {isSharing
                ? agreedOn !== null
                  ? `You agreed on ${agreedOn}.`
                  : "Cloud models are available."
                : "Cloud models are off. On-device models still work."}
            </Text>
          </View>
        </View>
      </Section>
      <Section label="Sent to Ollama Cloud for each reply">
        <ListRow leading={sent(MessageSquareText)} label="Your messages" />
        <ListRow leading={sent(Paperclip)} label="Attachments" />
        <ListRow leading={sent(BookUser)} label="Remembered facts" subtitle="When Memory is on" />
        <ListRow leading={sent(Globe)} label="Web searches" subtitle="When Search is on" />
      </Section>
      <Section label="Stored" footer="Chat history is also in your iCloud Backup, if it’s on.">
        <ListRow leading={stored(Smartphone)} label="Chat history" value="This iPhone" />
        <ListRow leading={stored(ServerOff)} label="Quock servers" value="None" />
        <ListRow leading={stored(EyeOff)} label="Analytics" value="None" />
      </Section>
      <Section
        label="Retention and training"
        footer="How long Ollama Cloud keeps what you send, and whether it’s used for training, is up to Ollama."
      >
        <ListRow label="Ollama’s privacy policy" tone="accent" accessory="external" onPress={openPrivacy} />
      </Section>
      {isSharing ? (
        <Section card={false} footer="Cloud models stop; your chats stay. On-device models keep working.">
          <Button variant="card" size="lg" fullWidth onPress={stopSharing} testID="ai-data-stop">
            Stop Sharing (Use On-Device Only)
          </Button>
        </Section>
      ) : (
        <Section card={false} footer="Opens the consent again. Cloud models work once you agree and sign in.">
          <Button variant="card" size="lg" fullWidth onPress={startSignIn} testID="ai-data-resume">
            Review and Turn Sharing On
          </Button>
        </Section>
      )}
      <Section card={false} footer="Erases every chat and remembered fact on this iPhone and signs you out.">
        <Button variant="cardDestructive" size="lg" fullWidth onPress={openConfirm} testID="ai-data-revoke">
          Delete All Data
        </Button>
      </Section>
    </SettingsPage>
  );
}
