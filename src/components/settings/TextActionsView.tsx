// Text actions pane inside AccountSheet — the two excerpt-menu actions whose instruction wording is editable.

import React, { useCallback, useEffect, useMemo } from "react";
import { ScrollView, Text, View } from "react-native";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Globe from "lucide-react-native/icons/globe";
import Sparkles from "lucide-react-native/icons/sparkles";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  DEFAULT_DEEP_DIVE_INSTRUCTION,
  DEFAULT_WEB_SEARCH_INSTRUCTION,
} from "@/modules/chat/lib/selectionPrompts";
import {
  EXCERPT_INSTRUCTION_MAX_CHARS,
  SETTINGS_DRILL_SCROLL_PAD_TOP,
  SETTINGS_SCROLL_PAD_BOTTOM,
} from "@/modules/settings/constants";
import { useExcerptEditor } from "@/modules/settings/hooks/useExcerptEditor";

export interface TextActionsViewProps {
  // Publishes the editor dialog up to AccountSheet's `overlays` slot for full-display centering. Null clears it.
  onRenderOverlays?: (overlays: React.ReactNode) => void;
}

export function TextActionsView({
  onRenderOverlays,
}: TextActionsViewProps): React.ReactElement {
  const colors = useThemeColors();
  const deepDive = useSettingsStore((st) => st.deepDiveInstruction);
  const webSearch = useSettingsStore((st) => st.webSearchInstruction);
  const { editingAction, draft, setDraft, openEditor, closeEditor, saveEditor } =
    useExcerptEditor();
  const handleDeepDive = useCallback((): void => {
    openEditor("deepDive");
  }, [openEditor]);
  const handleWebSearch = useCallback((): void => {
    openEditor("webSearch");
  }, [openEditor]);
  const overlays = useMemo(
    () => (
      <ConfirmDialog
        visible={editingAction !== null}
        title={editingAction === "webSearch" ? "Web search" : "Deep dive"}
        message={
          editingAction === "webSearch"
            ? "Sent with the excerpt when you tap Web search."
            : "Sent with the excerpt when you tap Deep dive."
        }
        confirmLabel="Save"
        inputValue={draft}
        onChangeInput={setDraft}
        // Short on purpose: an empty multiline field is pinned to one line, so a long placeholder would be clipped.
        inputPlaceholder="Default wording"
        inputMaxLength={EXCERPT_INSTRUCTION_MAX_CHARS}
        onConfirm={saveEditor}
        onCancel={closeEditor}
      />
    ),
    [editingAction, draft, setDraft, saveEditor, closeEditor],
  );
  useEffect(() => {
    onRenderOverlays?.(overlays);
  }, [onRenderOverlays, overlays]);
  useEffect(
    () => (): void => {
      onRenderOverlays?.(null);
    },
    [onRenderOverlays],
  );
  const chevron = (
    <ChevronRight
      size={iconSize.md}
      color={colors.labelTertiary}
      strokeWidth={strokeWidth.bold}
    />
  );
  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{
        paddingTop: SETTINGS_DRILL_SCROLL_PAD_TOP,
        paddingBottom: SETTINGS_SCROLL_PAD_BOTTOM,
      }}
      showsVerticalScrollIndicator={false}
      bounces
      decelerationRate="normal"
    >
      <View style={{ paddingHorizontal: componentLayout.listSection.insetX }}>
        <Text className="font-sans text-footnote text-label-secondary mb-4 px-4">
          Select text in a reply, then choose Deep dive or Web search. Quock
          sends your instruction with the text you selected.
        </Text>
      </View>
      <Section label="Actions">
        <ListRow
          icon={Sparkles}
          label="Deep dive"
          subtitle={deepDive ?? DEFAULT_DEEP_DIVE_INSTRUCTION}
          subtitleNumberOfLines={2}
          trailingMeta={deepDive === null ? "Default" : "Custom"}
          onPress={handleDeepDive}
          trailing={chevron}
        />
        <ListRow
          icon={Globe}
          label="Web search"
          subtitle={webSearch ?? DEFAULT_WEB_SEARCH_INSTRUCTION}
          subtitleNumberOfLines={2}
          trailingMeta={webSearch === null ? "Default" : "Custom"}
          onPress={handleWebSearch}
          trailing={chevron}
          showDivider={false}
        />
      </Section>
    </ScrollView>
  );
}
