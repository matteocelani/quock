// About Quock: the app, Community, Help and legal (Settings' only place for Support and the policies) and a way into Ollama's channels.

import { useRouter } from "expo-router";
import React from "react";
import FileText from "lucide-react-native/icons/file-text";
import Info from "lucide-react-native/icons/info";
import LifeBuoy from "lucide-react-native/icons/life-buoy";
import Lock from "lucide-react-native/icons/lock";
import MessagesSquare from "lucide-react-native/icons/messages-square";
import Share from "lucide-react-native/icons/share";
import Star from "lucide-react-native/icons/star";
import GithubSvg from "@/assets/icons/Github.svg";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { BearTile } from "@/components/ui/Tile";
import { componentLayout } from "@/lib/design/tokens";
import { space } from "@/lib/design/tokens/foundation";
import type { SettingsSample } from "@/components/settings/settingsSample";
import { useAbout } from "@/modules/settings/hooks/useAbout";

const HEAD_PAD_TOP = space[6];

export interface AboutViewProps {
  sample?: SettingsSample;
}

// design: 50-settings.html#Settings · about
export function AboutView({ sample }: AboutViewProps): React.ReactElement {
  const router = useRouter();
  const { openPrivacy, openTerms, openSupport, openRepo, rate, share, versionLabel } = useAbout();
  return (
    <SettingsPage title="About" testID="settings-about-page">
      <Stack align="center" gap={14} style={{ paddingTop: HEAD_PAD_TOP }}>
        <BearTile />
        <Stack align="center" gap={4}>
          <Text variant="title1" weight="bold">
            Quock
          </Text>
          <Text tone="muted" className="text-center" style={{ paddingHorizontal: componentLayout.listSection.insetX }}>
            Chat with Ollama Cloud and on-device models.
          </Text>
        </Stack>
      </Stack>
      <Section label="Community">
        <Row icon={Share} label="Share Quock" onPress={share} />
        <Row icon={Star} label="Rate Quock" accessory="external" onPress={rate} />
        <Row
          renderGlyph={(color, scale): React.ReactNode => (
            <GithubSvg width={componentLayout.listSection.brandGlyph * scale} height={componentLayout.listSection.brandGlyph * scale} color={color} />
          )}
          label="Quock on GitHub"
          accessory="external"
          onPress={openRepo}
        />
      </Section>
      <Section label="Help and legal">
        <Row icon={LifeBuoy} label="Support" accessory="external" onPress={openSupport} />
        <Row icon={Lock} label="Privacy Policy" accessory="external" onPress={openPrivacy} />
        <Row icon={FileText} label="Terms of Service" accessory="external" onPress={openTerms} />
        <Row icon={Info} label="Version" value={sample?.versionLabel ?? versionLabel} />
      </Section>
      <Section label="Ollama" footer="Quock isn’t affiliated with or endorsed by Ollama, Inc.">
        <Row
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
