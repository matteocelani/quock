// Ollama: the non-affiliation note first, then Ollama, Inc.'s own channels. No Ollama logo.

import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import { Linking } from "react-native";
import Info from "lucide-react-native/icons/info";
import Mail from "lucide-react-native/icons/mail";
import DiscordSvg from "@/assets/icons/Discord.svg";
import GithubSvg from "@/assets/icons/Github.svg";
import XSvg from "@/assets/icons/X.svg";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { ListRow } from "@/components/patterns/ListRow";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { componentLayout } from "@/lib/design/tokens";
import { linkFailedToast, noMailAccountToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";

const DISCLAIMER =
  "Quock is a third-party app: your messages go to Ollama’s servers and the replies come back to this iPhone. It isn’t affiliated with or endorsed by Ollama, Inc.";

// design: 50-settings.html#Settings · Ollama
export function OllamaView(): React.ReactElement {
  const toast = useToast();
  const openUrl = useCallback(
    (url: string): void => {
      WebBrowser.openBrowserAsync(url).catch((err: unknown) => {
        console.warn("OllamaView: failed to open Ollama link", err);
        toast(linkFailedToast(url));
      });
    },
    [toast],
  );
  // No mail client registered → Linking rejects; the toast carries the address and copies it.
  const openEmail = useCallback((): void => {
    Linking.openURL(`mailto:${OLLAMA_LINKS.contactEmail}`).catch((err: unknown) => {
      console.warn("OllamaView: failed to open mail composer", err);
      toast(noMailAccountToast(OLLAMA_LINKS.contactEmail));
    });
  }, [toast]);
  return (
    <SettingsPage title="Ollama" testID="settings-ollama">
      <Row preset="notice" icon={Info} label={DISCLAIMER} testID="ollama-disclaimer" />
      <Section label="Official channels">
        <ListRow
          renderGlyph={(color, scale): React.ReactNode => (
            <GithubSvg width={componentLayout.listSection.brandGlyph * scale} height={componentLayout.listSection.brandGlyph * scale} color={color} />
          )}
          label="GitHub"
          accessory="external"
          onPress={(): void => openUrl(OLLAMA_LINKS.github)}
        />
        <ListRow
          renderGlyph={(color, scale): React.ReactNode => (
            <DiscordSvg width={componentLayout.listSection.brandGlyph * scale} height={componentLayout.listSection.brandGlyph * scale} color={color} />
          )}
          label="Discord"
          accessory="external"
          onPress={(): void => openUrl(OLLAMA_LINKS.discord)}
        />
        <ListRow
          renderGlyph={(color, scale): React.ReactNode => (
            <XSvg width={componentLayout.listSection.brandGlyphX * scale} height={componentLayout.listSection.brandGlyphX * scale} color={color} />
          )}
          label="X"
          accessory="external"
          onPress={(): void => openUrl(OLLAMA_LINKS.twitter)}
        />
        <ListRow
          icon={Mail}
          label="Contact"
          subtitle={OLLAMA_LINKS.contactEmail}
          accessory="external"
          onPress={openEmail}
        />
      </Section>
    </SettingsPage>
  );
}
