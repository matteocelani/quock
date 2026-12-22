// Edit one text action: a multiline text view, Save in the nav bar and Reset to Default. Back without saving keeps the old wording.

import { useRouter } from "expo-router";
import React from "react";
import { TextInput, View } from "react-native";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { Button } from "@/components/ui/Button";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import { componentLayout } from "@/lib/design/tokens";
import { textScaleCap } from "@/lib/design/tokens/foundation";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  EXCERPT_INSTRUCTION_MAX_CHARS,
  TEXT_VIEW_MIN_HEIGHT,
} from "@/modules/settings/constants";
import { useExcerptEditor } from "@/modules/settings/hooks/useExcerptEditor";
import type { TextAction } from "@/modules/settings/lib/textActions";

const TEXT_VIEW_PAD_Y = 12;

export interface TextActionEditPageProps {
  action: TextAction;
  initialDraft?: string;
}

// design: 50-settings.html#Settings · edit deep dive
export function TextActionEditPage({
  action,
  initialDraft,
}: TextActionEditPageProps): React.ReactElement {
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
          size="md"
          isDisabled={!canSave}
          maxFontSizeMultiplier={textScaleCap.navTitle}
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
      <Section label="Instruction" footer={info.footer}>
        <View
          style={{
            paddingHorizontal: layout.insetX,
            // The 1pt outline counts into the 12pt inset, as the frame draws the text view.
            paddingVertical: TEXT_VIEW_PAD_Y - layout.stroke,
            minHeight: TEXT_VIEW_MIN_HEIGHT - 2 * layout.stroke,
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
      </Section>
      <Section>
        <Row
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
