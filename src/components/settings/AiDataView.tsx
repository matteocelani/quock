// Drill panel from Settings — re-read the AI data-sharing disclosure or revoke consent (a full device reset).

import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useEffect, useMemo } from "react";
import { ScrollView, Text } from "react-native";
import BookUser from "lucide-react-native/icons/book-user";
import EyeOff from "lucide-react-native/icons/eye-off";
import ExternalLink from "lucide-react-native/icons/external-link";
import Globe from "lucide-react-native/icons/globe";
import MessageSquareText from "lucide-react-native/icons/message-square-text";
import Paperclip from "lucide-react-native/icons/paperclip";
import ServerOff from "lucide-react-native/icons/server-off";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Smartphone from "lucide-react-native/icons/smartphone";
import {
  SETTINGS_DRILL_SCROLL_PAD_TOP,
  SETTINGS_SCROLL_PAD_BOTTOM,
} from "@/modules/settings/constants";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { linkFailedToast } from "@/lib/hooks/toastCatalog";
import { CardButton } from "@/components/ui/CardButton";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/lib/hooks/useToast";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { iconSize } from "@/lib/design/tokens";
import { useRevokeAiConsent } from "@/modules/settings/hooks/useRevokeAiConsent";


function ValueText({ value }: { value: string }): React.ReactElement {
  return <Text className="font-sans text-body text-label-secondary">{value}</Text>;
}

export interface AiDataViewProps {
  // Publishes the revoke confirmation up to AccountSheet so it renders in the Sheet's `overlays` slot — centered
  // against the full display, not inside the pane card. Null clears it.
  onRenderOverlays?: (overlays: React.ReactNode) => void;
}

export function AiDataView({
  onRenderOverlays,
}: AiDataViewProps): React.ReactElement {
  const colors = useThemeColors();
  const acceptedAt = useSettingsStore((s) => s.aiConsentAcceptedAt);
  const toast = useToast();
  const { isConfirmOpen, openConfirm, closeConfirm, confirmRevoke } =
    useRevokeAiConsent();
  const openCloudDocs = useCallback((): void => {
    WebBrowser.openBrowserAsync(OLLAMA_LINKS.cloudDocs).catch((err: unknown) => {
      console.warn("AiDataView: failed to open Ollama Cloud docs", err);
      toast(linkFailedToast(OLLAMA_LINKS.cloudDocs));
    });
  }, [toast]);
  const revokeOverlay = useMemo(
    () => (
      <ConfirmDialog
        visible={isConfirmOpen}
        title="Delete all data?"
        message="This erases every chat and remembered fact on this device and signs you out. It can't be undone."
        destructive
        confirmLabel="Delete All Data"
        onConfirm={confirmRevoke}
        onCancel={closeConfirm}
        testID="ai-data-revoke-confirm"
      />
    ),
    [isConfirmOpen, confirmRevoke, closeConfirm],
  );
  useEffect(() => {
    onRenderOverlays?.(revokeOverlay);
  }, [onRenderOverlays, revokeOverlay]);
  useEffect(
    () => (): void => {
      onRenderOverlays?.(null);
    },
    [onRenderOverlays],
  );
  const agreedOn =
    acceptedAt !== null
      ? new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(
          new Date(acceptedAt),
        )
      : null;
  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{
        paddingTop: SETTINGS_DRILL_SCROLL_PAD_TOP,
        paddingBottom: SETTINGS_SCROLL_PAD_BOTTOM,
      }}
      showsVerticalScrollIndicator={false}
      bounces
      decelerationRate="normal"
    >
      <Section>
        <ListRow
          icon={ShieldCheck}
          label="Sharing is on"
          subtitle={agreedOn !== null ? `You agreed on ${agreedOn}.` : undefined}
          showDivider={false}
        />
      </Section>
      <Section label="Sent to Ollama Cloud for each reply">
        <ListRow icon={MessageSquareText} label="Your messages" />
        <ListRow icon={Paperclip} label="Attachments" />
        <ListRow icon={BookUser} label="Remembered facts" subtitle="When Memory is on" />
        <ListRow icon={Globe} label="Web searches" subtitle="When Search is on" showDivider={false} />
      </Section>
      <Section label="Stored" footer="Chat history is also in your device backup, if it's on.">
        <ListRow icon={Smartphone} label="Chat history" trailing={<ValueText value="This device" />} />
        <ListRow icon={ServerOff} label="Quock servers" trailing={<ValueText value="None" />} />
        <ListRow icon={EyeOff} label="Analytics" trailing={<ValueText value="None" />} showDivider={false} />
      </Section>
      <Section
        label="Retention and training"
        footer="How long Ollama Cloud keeps what you send, and whether it's used for training, is up to Ollama."
      >
        <ListRow
          label="Ollama Cloud docs"
          onPress={openCloudDocs}
          trailing={<ExternalLink size={iconSize.md} color={colors.mutedForeground} />}
          showDivider={false}
        />
      </Section>
      <CardButton
        label="Delete All Data"
        isDestructive
        caption="Erases every chat and remembered fact on this device and signs you out."
        onPress={openConfirm}
        testID="ai-data-revoke"
      />
    </ScrollView>
  );
}
