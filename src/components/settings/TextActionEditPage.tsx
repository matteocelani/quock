// Edit one text action: a multiline text view, Save in the nav bar and Reset to Default. Back without saving keeps the old wording.

import { useRouter } from "expo-router";
import React from "react";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import { componentLayout } from "@/lib/design/tokens";
import { EXCERPT_INSTRUCTION_MAX_CHARS } from "@/modules/settings/constants";
import { useExcerptEditor } from "@/modules/settings/hooks/useExcerptEditor";
import type { TextAction } from "@/modules/settings/lib/textActions";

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
          cap="navTitle"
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
        <TextField
          value={draft}
          onChangeText={setDraft}
          isMultiline
          autoFocus
          maxLength={EXCERPT_INSTRUCTION_MAX_CHARS}
          placeholder="Default wording"
          accessibilityLabel="Instruction"
          containerClassName="self-stretch"
          containerStyle={{ paddingHorizontal: layout.insetX }}
          // The 1pt outline counts into the 12pt inset, as the frame draws the text view.
          paddingY={layout.textViewPadY - layout.stroke}
          inputStyle={{ minHeight: layout.textViewMinHeight - 2 * layout.stroke }}
          testID="instruction-input"
        />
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
