// Memory pane inside AccountSheet — the on/off switch with its explanation, and the facts the model remembers.

import React, { useEffect, useMemo } from "react";
import { ScrollView, Text, View } from "react-native";
import BookUser from "lucide-react-native/icons/book-user";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { Switch } from "@/components/ui/Switch";
import { componentLayout } from "@/lib/design/tokens";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { MEMORY_MAX_FACTS } from "@/modules/chat/constants";
import {
  SETTINGS_DRILL_SCROLL_PAD_TOP,
  SETTINGS_SCROLL_PAD_BOTTOM,
} from "@/modules/settings/constants";
import { useMemoryFacts } from "@/modules/settings/hooks/useMemoryFacts";
import { formatFactCount } from "@/modules/settings/lib/settingsSummary";

export interface MemoryViewProps {
  // Publishes the forget confirmation up to AccountSheet's `overlays` slot for full-display centering. Null clears it.
  onRenderOverlays?: (overlays: React.ReactNode) => void;
}

export function MemoryView({
  onRenderOverlays,
}: MemoryViewProps): React.ReactElement {
  const isMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const setMemoryEnabled = useSettingsStore((s) => s.setMemoryEnabled);
  const { facts, pendingForget, askForget, cancelForget, confirmForget } =
    useMemoryFacts();
  const overlays = useMemo(
    () => (
      <ConfirmDialog
        visible={pendingForget !== null}
        title="Forget this fact?"
        message={pendingForget?.content}
        destructive
        confirmLabel="Forget"
        onConfirm={confirmForget}
        onCancel={cancelForget}
      />
    ),
    [pendingForget, confirmForget, cancelForget],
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
  const inset = { paddingHorizontal: componentLayout.listSection.insetX };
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
      <Section className="mb-2">
        <ListRow
          icon={BookUser}
          label="Memory"
          trailing={
            <Switch value={isMemoryEnabled} onValueChange={setMemoryEnabled} />
          }
          showDivider={false}
        />
      </Section>
      <View style={inset} className="mb-6">
        <Text className="font-sans text-footnote text-label-secondary px-4">
          Quock remembers a few lasting facts you share and sends them to
          Ollama Cloud with each message, so replies fit you. Turning Memory off
          stops that and keeps the facts below.
        </Text>
      </View>
      {facts.length > 0 ? (
        <>
          <View style={inset} className="flex-row justify-between mb-2 px-4">
            <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary">
              Remembered facts
            </Text>
            <Text className="font-sans text-footnote text-label-secondary">
              {formatFactCount(facts.length, MEMORY_MAX_FACTS)}
            </Text>
          </View>
          <Section className="mb-2">
            {facts.map((fact, index) => (
              <ListRow
                key={fact.id}
                label={fact.content}
                onPress={(): void => askForget(fact)}
                showDivider={index < facts.length - 1}
              />
            ))}
          </Section>
          <View style={inset}>
            <Text className="font-sans text-footnote text-label-secondary px-4">
              Stored only on this device. Tap a fact to forget it.
            </Text>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}
