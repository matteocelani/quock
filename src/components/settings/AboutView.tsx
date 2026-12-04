// About Quock: the app, Community, Help and legal (the only place for Support and the policies) and a way into Ollama's channels.

import { useRouter } from "expo-router";
import React from "react";
import { Text, View } from "react-native";
import FileText from "lucide-react-native/icons/file-text";
import Info from "lucide-react-native/icons/info";
import LifeBuoy from "lucide-react-native/icons/life-buoy";
import Lock from "lucide-react-native/icons/lock";
import MessagesSquare from "lucide-react-native/icons/messages-square";
import Share from "lucide-react-native/icons/share";
import Star from "lucide-react-native/icons/star";
import GithubSvg from "@/assets/icons/Github.svg";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { ListRow } from "@/components/patterns/ListRow";
import { Section } from "@/components/patterns/Section";
import { BearTile } from "@/components/ui/Tile";
import { componentLayout } from "@/lib/design/tokens";
import type { SettingsSample } from "@/components/settings/settingsSample";
import { useAbout } from "@/modules/settings/hooks/useAbout";


// design: 50-settings.html#Settings · about
export function AboutView({ sample }: { sample?: SettingsSample }): React.ReactElement {
  const router = useRouter();
  const { openPrivacy, openTerms, openSupport, openRepo, rate, share, versionLabel } = useAbout();
  return (
    <SettingsPage title="About" testID="settings-about-page">
      <View className="items-center" style={{ gap: 14, paddingTop: 6 }}>
        <BearTile />
        <View className="items-center" style={{ gap: 4 }}>
          <Text className="font-sans font-bold text-title-1 text-foreground">Quock</Text>
          <Text
            className="font-sans text-body text-label-secondary text-center"
            style={{ paddingHorizontal: componentLayout.listSection.insetX }}
          >
            Chat with Ollama Cloud and on-device models.
          </Text>
        </View>
      </View>
      <Section label="Community">
        <ListRow icon={Share} label="Share Quock" onPress={share} />
        <ListRow icon={Star} label="Rate Quock" accessory="external" onPress={rate} />
        <ListRow
          renderGlyph={(color, scale): React.ReactNode => (
            <GithubSvg width={componentLayout.listSection.brandGlyph * scale} height={componentLayout.listSection.brandGlyph * scale} color={color} />
          )}
          label="Quock on GitHub"
          accessory="external"
          onPress={openRepo}
        />
      </Section>
      <Section label="Help and legal">
        <ListRow icon={LifeBuoy} label="Support" accessory="external" onPress={openSupport} />
        <ListRow icon={Lock} label="Privacy Policy" accessory="external" onPress={openPrivacy} />
        <ListRow icon={FileText} label="Terms of Service" accessory="external" onPress={openTerms} />
        <ListRow icon={Info} label="Version" value={sample?.versionLabel ?? versionLabel} />
      </Section>
      <Section label="Ollama" footer="Quock isn’t affiliated with or endorsed by Ollama, Inc.">
        <ListRow
          icon={MessagesSquare}
          label="Official channels"
          accessory="chevron"
          onPress={(): void => router.push("/settings/ollama")}
          testID="about-open-ollama"
        />
      </Section>
    </SettingsPage>
  );
}
