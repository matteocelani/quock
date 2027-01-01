// What Quock remembers: the switch, the facts as an editable list, and the bar that adds and forgets.

import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import React, { useState } from "react";
import { View } from "react-native";
import { MacButton } from "@/components/mac/MacButton";
import { MacIconButton } from "@/components/mac/MacIconButton";
import { MacSwitch } from "@/components/mac/MacSwitch";
import { FactList } from "@/components/mac/settings/FactList";
import { selectionAfterForget } from "@/components/mac/settings/factSelection";
import { SettingsGroup, SettingsRow } from "@/components/mac/settings/SettingsForm";
import { HStack } from "@/components/ui/HStack";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { MEMORY_MAX_FACTS } from "@/lib/constants/magic-numbers";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { macAlert } from "@/lib/mac/macAlert";
import { useSettingsStore } from "@/lib/stores/settings.store";
import type { FactId } from "@/lib/types/ids";
import { useMemoryFacts } from "@/modules/settings/hooks/useMemoryFacts";
import { formatFactCount } from "@/modules/settings/lib/settingsSummary";

const { list } = macSettings;

// design: 50-settings.mac.html#Mac · Settings window · Memory
export function MemoryPane(): React.ReactElement {
  const isMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const setMemoryEnabled = useSettingsStore((s) => s.setMemoryEnabled);
  const { facts, isFull, forget, confirmForgetAll, save } = useMemoryFacts();
  const [picked, setPicked] = useState<FactId | null>(null);
  const [editing, setEditing] = useState<FactId | "new" | null>(null);
  // A reply can drop a fact while the pane is open, and a selection on nothing would forget nothing.
  const selected = facts.find((fact) => fact.id === picked) ?? null;
  const forgetFact = (id: FactId): void => {
    const fact = facts.find((candidate) => candidate.id === id);
    if (fact === undefined) return;
    setPicked(selectionAfterForget(facts, id));
    forget(fact);
  };
  const askToForgetAll = (): void => {
    macAlert(
      `Forget all ${facts.length} ${facts.length === 1 ? "fact" : "facts"}?`,
      "Quock won't use them in replies anymore. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Forget All", style: "destructive", onPress: confirmForgetAll },
      ],
    );
  };
  return (
    <>
      <SettingsGroup footer="Quock remembers a few lasting facts you share and adds them to each message, so replies fit you. With a cloud model they are sent to Ollama Cloud. Turning Memory off keeps the facts below.">
        <SettingsRow label="Memory">
          <MacSwitch
            isOn={isMemoryEnabled}
            onValueChange={setMemoryEnabled}
            accessibilityLabel="Memory"
            testID="settings-memory"
          />
        </SettingsRow>
      </SettingsGroup>
      <Stack gap={8}>
        <FactList
          facts={facts}
          selectedId={selected?.id ?? null}
          onSelect={setPicked}
          editing={editing}
          onEdit={setEditing}
          onSave={save}
          onForget={forgetFact}
        />
        <HStack gap={2} style={{ height: list.barHeight }}>
          <MacIconButton
            icon={Plus}
            glyph={list.barGlyph}
            label="Add a fact"
            {...(isFull ? { tooltip: "Memory is full: forget a fact to add another." } : {})}
            isDisabled={isFull}
            onPress={(): void => {
              // The minus would otherwise forget a fact that is out of sight.
              setPicked(null);
              setEditing("new");
            }}
            testID="settings-fact-add"
          />
          <MacIconButton
            icon={Minus}
            glyph={list.barGlyph}
            label="Forget the selected fact"
            isDisabled={selected === null}
            onPress={(): void => {
              if (selected !== null) forgetFact(selected.id);
            }}
            testID="settings-fact-forget"
          />
          <View className="flex-1" />
          <Text variant="subhead" tone="muted" style={{ marginRight: list.countRight }}>
            {formatFactCount(facts.length, MEMORY_MAX_FACTS)}
          </Text>
          <MacButton
            label="Forget All…"
            isDisabled={facts.length === 0}
            onPress={askToForgetAll}
            testID="settings-facts-forget-all"
          />
        </HStack>
      </Stack>
    </>
  );
}
