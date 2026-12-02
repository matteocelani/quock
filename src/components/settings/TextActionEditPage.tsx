// Edit one text action: a multiline text view, Save in the nav bar and Reset to Default. Back without saving keeps the old wording.

import { useRouter } from "expo-router";
import React from "react";
import { Text, TextInput, View } from "react-native";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { EXCERPT_INSTRUCTION_MAX_CHARS, TEXT_VIEW_MIN_HEIGHT } from "@/modules/settings/constants";
import { useExcerptEditor } from "@/modules/settings/hooks/useExcerptEditor";
import type { TextAction } from "@/modules/settings/lib/textActions";

const TEXT_VIEW_PAD_Y = 12;

export function TextActionEditPage({
  action,
  initialDraft,
}: {
  action: TextAction;
  initialDraft?: string;
}): React.ReactElement {
  const router = useRouter();
  const colors = useThemeColors();
  const { info, draft, setDraft, canSave, save, reset } = useExcerptEditor(action, initialDraft);
  const layout = componentLayout.listSection;
  return (
    <SettingsPage
      title={info.title}
      hasKeyboardInsets
      testID="settings-edit-instruction"
      trailing={
        <Button
          size="nav"
          disabled={!canSave}
          onPress={(): void => {
            save();
            router.back();
          }}
          testID="instruction-save"
        >
          Save
        </Button>
      }
    >
      <View style={{ gap: layout.labelGap }}>
        <Text
          className="font-sans font-semibold text-footnote uppercase text-label-secondary"
          style={{ paddingHorizontal: layout.insetX, letterSpacing: layout.labelTracking }}
        >
          Instruction
        </Text>
        <View
          className="bg-card"
          style={{
            borderRadius: layout.cardRadius,
            borderWidth: layout.stroke,
            borderColor: colors.separator,
            paddingHorizontal: layout.insetX,
            // The 1pt outline counts into the 12pt inset, as the frame draws the text view.
            paddingVertical: TEXT_VIEW_PAD_Y - layout.stroke,
            minHeight: TEXT_VIEW_MIN_HEIGHT,
          }}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            multiline
            autoFocus
            maxLength={EXCERPT_INSTRUCTION_MAX_CHARS}
            selectionColor={colors.primary}
            placeholderTextColor={colors.labelTertiary}
            placeholder="Default wording"
            accessibilityLabel="Instruction"
            className="font-sans text-body text-foreground"
            style={{ padding: 0, minHeight: TEXT_VIEW_MIN_HEIGHT - 2 * TEXT_VIEW_PAD_Y }}
            testID="instruction-input"
          />
        </View>
        <Text className="font-sans text-footnote text-label-secondary" style={{ paddingHorizontal: layout.insetX }}>
          {info.footer}
        </Text>
      </View>
      <Section>
        <ListRow
          label="Reset to Default"
          tone="accent"
          onPress={(): void => {
            reset();
            router.back();
          }}
        />
      </Section>
    </SettingsPage>
  );
}
