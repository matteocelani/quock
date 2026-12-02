// Drill panel from Settings — non-affiliation disclaimer + official Ollama community links.

import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import ExternalLink from "lucide-react-native/icons/external-link";
import Info from "lucide-react-native/icons/info";
import Mail from "lucide-react-native/icons/mail";
import {
  SETTINGS_DRILL_SCROLL_PAD_TOP,
  SETTINGS_SCROLL_PAD_BOTTOM,
} from "@/modules/settings/constants";
import DiscordSvg from "@/assets/icons/Discord.svg";
import GithubSvg from "@/assets/icons/Github.svg";
import XSvg from "@/assets/icons/X.svg";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { iconSize, size } from "@/lib/design/tokens";
import { useToast } from "@/lib/hooks/useToast";
import { copyAction, linkFailedToast } from "@/lib/hooks/toastCatalog";


export function OllamaView(): React.ReactElement {
  const colors = useThemeColors();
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
  // No mail client registered → Linking rejects; surface a toast with the address so the user can copy it.
  const openEmail = useCallback((): void => {
    const url = `mailto:${OLLAMA_LINKS.contactEmail}`;
    Linking.openURL(url).catch((err: unknown) => {
      console.warn("OllamaView: failed to open mail composer", err);
      toast({
        title: "No Mail account on this iPhone",
        description: `Write to ${OLLAMA_LINKS.contactEmail}.`,
        tone: "info",
        action: copyAction("Copy Address", OLLAMA_LINKS.contactEmail),
      });
    });
  }, [toast]);
  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ paddingTop: SETTINGS_DRILL_SCROLL_PAD_TOP, paddingBottom: SETTINGS_SCROLL_PAD_BOTTOM }}
      showsVerticalScrollIndicator={false}
      bounces
      decelerationRate="normal"
    >
      <Section>
        <View
          className="flex-row items-start gap-3 px-4 py-3.5"
          testID="ollama-disclaimer"
        >
          <Info size={iconSize.md} color={colors.mutedForeground} />
          <Text className="flex-1 font-sans text-subhead text-muted-foreground">
            Quock is a third-party app: your messages go to Ollama&apos;s
            servers and the replies come back to this device. It isn&apos;t
            affiliated with or endorsed by Ollama, Inc.
          </Text>
        </View>
      </Section>
      <Section label="Official channels">
        <ListRow
          leading={
            <GithubSvg
              width={size.iconRowBrand}
              height={size.iconRowBrand}
              color={colors.foreground}
            />
          }
          label="GitHub"
          onPress={(): void => openUrl(OLLAMA_LINKS.github)}
          trailing={
            <ExternalLink size={iconSize.md} color={colors.mutedForeground} />
          }
        />
        <ListRow
          leading={
            <DiscordSvg
              width={size.iconRowBrand}
              height={size.iconRowBrand}
              color={colors.foreground}
            />
          }
          label="Discord"
          onPress={(): void => openUrl(OLLAMA_LINKS.discord)}
          trailing={
            <ExternalLink size={iconSize.md} color={colors.mutedForeground} />
          }
        />
        <ListRow
          leading={
            <XSvg
              width={size.iconRowBrand}
              height={size.iconRowBrand}
              color={colors.foreground}
            />
          }
          label="X"
          onPress={(): void => openUrl(OLLAMA_LINKS.twitter)}
          trailing={
            <ExternalLink size={iconSize.md} color={colors.mutedForeground} />
          }
        />
        <ListRow
          leading={<Mail size={size.iconRowBrand} color={colors.foreground} />}
          label="Contact"
          subtitle={OLLAMA_LINKS.contactEmail}
          onPress={openEmail}
          trailing={
            <ExternalLink size={iconSize.md} color={colors.mutedForeground} />
          }
          showDivider={false}
        />
      </Section>
    </ScrollView>
  );
}
