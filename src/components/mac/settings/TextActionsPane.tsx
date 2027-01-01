// The instruction sent in front of selected text, edited where it is read and saved when the field loses the keyboard.

import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { MacButton } from "@/components/mac/MacButton";
import { FocusRing } from "@/components/mac/settings/FocusRing";
import { SettingsGroupLabel } from "@/components/mac/settings/SettingsForm";
import { HStack } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { typeRamp } from "@/lib/design/tokens/type";
import { EXCERPT_INSTRUCTION_MAX_CHARS } from "@/modules/settings/constants";
import { useExcerptEditor } from "@/modules/settings/hooks/useExcerptEditor";
import type { TextAction } from "@/modules/settings/lib/textActions";
import { macWindow } from "@/lib/design/tokens/components/mac";

const { textView } = macSettings;
const ACTIONS: readonly TextAction[] = ["deepDive", "webSearch"];

interface TextActionFieldProps {
  action: TextAction;
}

function TextActionField({ action }: TextActionFieldProps): React.ReactElement {
  const { info, draft, setDraft, canSave, save, reset } = useExcerptEditor(action);
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const keep = (): void => {
    if (canSave) save();
    // A field left empty goes back to the shipped words, which are what is sent from then on.
    if (draft.trim() === "") setDraft(info.defaultText);
  };
  // Closing the window or changing pane takes the field away with no blur.
  const keepRef = useRef(keep);
  useEffect(() => {
    keepRef.current = keep;
  });
  useEffect(() => () => keepRef.current(), []);
  return (
    <View>
      <SettingsGroupLabel>{info.title}</SettingsGroupLabel>
      <View>
        {isFocused ? <FocusRing radius={textView.ringRadius} /> : null}
        <TextField
          value={draft}
          onChangeText={setDraft}
          isMultiline
          maxLines={textView.lines}
          lineHeight={typeRamp.body.lineHeight}
          paddingY={textView.padY}
          maxLength={EXCERPT_INSTRUCTION_MAX_CHARS}
          onFocus={(): void => setIsFocused(true)}
          onBlur={(): void => {
            setIsFocused(false);
            keep();
          }}
          containerClassName="bg-mac-content border-separator"
          containerStyle={{
            height: textView.height,
            borderRadius: textView.radius,
            borderWidth: macWindow.hairline,
          }}
          inputStyle={{ height: textView.height, maxHeight: textView.height, paddingHorizontal: textView.padX }}
          accessibilityLabel={info.title}
          testID={`settings-${action}`}
        />
      </View>
      <HStack justify="end" style={{ marginTop: textView.buttonTop }}>
        <MacButton
          label="Restore Default"
          isDisabled={draft.trim() === info.defaultText.trim()}
          onPress={(): void => {
            reset();
            setDraft(info.defaultText);
          }}
          testID={`settings-${action}-restore`}
        />
      </HStack>
    </View>
  );
}

// design: 50-settings.mac.html#Mac · Settings window · Text Actions
export function TextActionsPane(): React.ReactElement {
  return (
    <>
      <Text variant="callout" tone="muted" style={{ paddingHorizontal: macSettings.group.inset }}>
        Select text in a reply, then right-click. Quock sends this instruction with the text you selected.
      </Text>
      {ACTIONS.map((action) => (
        <TextActionField key={action} action={action} />
      ))}
    </>
  );
}
