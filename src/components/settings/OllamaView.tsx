// Ollama: the non-affiliation note first, then Ollama, Inc.'s own channels. No Ollama logo.

import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import { Linking, Text, View } from "react-native";
import Info from "lucide-react-native/icons/info";
import Mail from "lucide-react-native/icons/mail";
import DiscordSvg from "@/assets/icons/Discord.svg";
import GithubSvg from "@/assets/icons/Github.svg";
import XSvg from "@/assets/icons/X.svg";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { componentLayout, size } from "@/lib/design/tokens";
import { useToast } from "@/lib/hooks/useToast";
import { linkFailedToast, mailUnavailableToast } from "@/lib/hooks/toastCatalog";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const NOTICE_RADIUS = 18;
const X_GLYPH = 15;

export function OllamaView(): React.ReactElement {
  const colors = useThemeColors();
  const toast = useToast();
  const tile = componentLayout.listSection;
  const openUrl = useCallback(
    (url: string): void => {
      WebBrowser.openBrowserAsync(url).catch((err: unknown) => {
        console.warn("OllamaView: failed to open Ollama link", err);
        toast(linkFailedToast(url));
      });
    },
    [toast],
  );
  // No mail client registered → Linking rejects; a toast carries the address so the user can copy it.
  const openEmail = useCallback((): void => {
    Linking.openURL(`mailto:${OLLAMA_LINKS.contactEmail}`).catch((err: unknown) => {
      console.warn("OllamaView: failed to open mail composer", err);
      toast(mailUnavailableToast(OLLAMA_LINKS.contactEmail));
    });
  }, [toast]);
  const tileOf = (glyph: React.ReactNode): React.ReactElement => (
    <View
      className="items-center justify-center bg-fill-tertiary"
      style={{ width: tile.iconTile, height: tile.iconTile, borderRadius: tile.iconTileRadius }}
    >
      {glyph}
    </View>
  );
  return (
    <SettingsPage title="Ollama" testID="settings-ollama">
      <View
        className="flex-row items-start bg-card"
        style={{
          gap: 10,
          paddingVertical: 12,
          paddingRight: 12,
          paddingLeft: 14,
          borderRadius: NOTICE_RADIUS,
          borderWidth: tile.stroke,
          borderColor: colors.separator,
        }}
        testID="ollama-disclaimer"
      >
        <View style={{ paddingTop: 1 }}>
          <Info size={19} color={colors.labelSecondary} strokeWidth={1.9} />
        </View>
        <Text className="flex-1 font-sans text-subhead text-label-secondary">
          Quock is a third-party app: your messages go to Ollama’s servers and the replies come back to this iPhone. It
          isn’t affiliated with or endorsed by Ollama, Inc.
        </Text>
      </View>
      <Section label="Official channels">
        <ListRow
          leading={tileOf(<GithubSvg width={size.iconRowBrand} height={size.iconRowBrand} color={colors.foreground} />)}
          label="GitHub"
          accessory="external"
          onPress={(): void => openUrl(OLLAMA_LINKS.github)}
        />
        <ListRow
          leading={tileOf(<DiscordSvg width={size.iconRowBrand} height={size.iconRowBrand} color={colors.foreground} />)}
          label="Discord"
          accessory="external"
          onPress={(): void => openUrl(OLLAMA_LINKS.discord)}
        />
        <ListRow
          leading={tileOf(<XSvg width={X_GLYPH} height={X_GLYPH} color={colors.foreground} />)}
          label="X"
          accessory="external"
          onPress={(): void => openUrl(OLLAMA_LINKS.twitter)}
        />
        <ListRow
          leading={tileOf(<Mail size={17} color={colors.foreground} strokeWidth={1.9} />)}
          label="Contact"
          subtitle={OLLAMA_LINKS.contactEmail}
          accessory="external"
          onPress={openEmail}
        />
      </Section>
    </SettingsPage>
  );
}
