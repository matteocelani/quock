// Text actions: the instruction sent with selected text for Deep Dive and Search the Web. Each row pushes its editor.

import { useRouter } from "expo-router";
import React from "react";
import { Text } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import Sparkles from "lucide-react-native/icons/sparkles";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { ListRow } from "@/components/patterns/ListRow";
import { Section } from "@/components/patterns/Section";
import { componentLayout } from "@/lib/design/tokens";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { TEXT_ACTIONS, currentInstruction } from "@/modules/settings/lib/textActions";

const ROW_PAD_Y = 12;
const ROW_BODY_GAP = 2;
const SUBTITLE_LINES = 4;

// design: 50-settings.html#Settings · text actions
export function TextActionsView(): React.ReactElement {
  const router = useRouter();
  const deepDive = useSettingsStore((s) => s.deepDiveInstruction);
  const webSearch = useSettingsStore((s) => s.webSearchInstruction);
  return (
    <SettingsPage title="Text Actions" testID="settings-text-actions">
      <Text
        className="font-sans text-subhead text-label-secondary"
        style={{ paddingHorizontal: componentLayout.listSection.insetX }}
      >
        Select text in a reply, then choose Deep Dive or Search the Web. Quock sends your instruction with the text you
        selected.
      </Text>
      <Section label="Actions">
        <ListRow
          icon={Sparkles}
          label={TEXT_ACTIONS.deepDive.title}
          subtitle={currentInstruction(deepDive, TEXT_ACTIONS.deepDive.defaultText)}
          meta={deepDive === null ? "Default" : "Custom"}
          accessory="chevron"
          padY={ROW_PAD_Y}
          bodyGap={ROW_BODY_GAP}
          subtitleLines={SUBTITLE_LINES}
          onPress={(): void => router.push("/settings/text-actions/deepDive")}
        />
        <ListRow
          icon={Globe}
          label={TEXT_ACTIONS.webSearch.title}
          subtitle={currentInstruction(webSearch, TEXT_ACTIONS.webSearch.defaultText)}
          meta={webSearch === null ? "Default" : "Custom"}
          accessory="chevron"
          padY={ROW_PAD_Y}
          bodyGap={ROW_BODY_GAP}
          subtitleLines={SUBTITLE_LINES}
          onPress={(): void => router.push("/settings/text-actions/webSearch")}
        />
      </Section>
    </SettingsPage>
  );
}
