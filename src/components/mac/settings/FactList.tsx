// The facts as a list of the window: arrows move, Return or a double-click opens the fact as a field, Delete forgets it.

import React, { useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { scrollToRow } from "@/components/mac/scrollToRow";
import { FactField, FactRow } from "@/components/mac/settings/FactRow";
import { movedSelection } from "@/components/mac/settings/factSelection";
import { Text } from "@/components/ui/Text";
import type { DbMemoryFact } from "@/lib/db/types";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { MacKeys, type MacKey, type MacKeysHandle } from "@/lib/mac/MacKeys";
import type { FactId } from "@/lib/types/ids";
import { macWindow } from "@/lib/design/tokens/components/mac";

const { list } = macSettings;
const KEYS: readonly MacKey[] = ["up", "down", "return", "delete"];
// While a fact is a field, the arrows and Delete are the field's.
const NO_KEYS: readonly MacKey[] = [];
const VIEW_HEIGHT = list.height - list.pad * 2;

export interface FactListProps {
  facts: readonly DbMemoryFact[];
  selectedId: FactId | null;
  onSelect: (id: FactId | null) => void;
  // The fact open as a field, "new" for one being added, or null.
  editing: FactId | "new" | null;
  onEdit: React.Dispatch<React.SetStateAction<FactId | "new" | null>>;
  onSave: (fact: DbMemoryFact | null, text: string) => Promise<boolean>;
  onForget: (id: FactId) => void;
}

export function FactList({
  facts,
  selectedId,
  onSelect,
  editing,
  onEdit,
  onSave,
  onForget,
}: FactListProps): React.ReactElement {
  const keys = useRef<MacKeysHandle>(null);
  const scroll = useRef<ScrollView>(null);
  const offset = useRef<number>(0);
  const [isFocused, setIsFocused] = useState<boolean>(false);
  // A save can land after the next fact was opened, which then must stay open.
  const close = (closed: FactId | "new", isByKey: boolean): void => {
    onEdit((current) => (current === closed ? null : current));
    if (isByKey) keys.current?.focus();
  };
  const move = (step: 1 | -1): void => {
    const next = movedSelection(facts, selectedId, step);
    onSelect(next);
    const index = facts.findIndex((fact) => fact.id === next);
    const y = index === -1 ? null : scrollToRow(index, list.rowHeight, offset.current, VIEW_HEIGHT);
    if (y !== null) scroll.current?.scrollTo({ y, animated: false });
  };
  const onKey = (key: MacKey): void => {
    if (key === "up") move(-1);
    else if (key === "down") move(1);
    else if (selectedId === null) return;
    else if (key === "return") onEdit(selectedId);
    else if (key === "delete") onForget(selectedId);
  };
  return (
    <MacKeys ref={keys} isFocusable keys={editing === null ? KEYS : NO_KEYS} onKey={onKey} onFocusChange={setIsFocused}>
      <View
        className="overflow-hidden border-separator bg-mac-content"
        style={{ height: list.height, borderRadius: list.radius, borderWidth: macWindow.hairline }}
      >
        {facts.length === 0 && editing === null ? (
          <View className="flex-1 items-center justify-center">
            <Text tone="muted">Nothing remembered yet</Text>
          </View>
        ) : (
          <ScrollView
            ref={scroll}
            onScroll={(event): void => {
              offset.current = event.nativeEvent.contentOffset.y;
            }}
            // A new fact opens as a field under the last one.
            onContentSizeChange={(): void => {
              if (editing === "new") scroll.current?.scrollToEnd({ animated: false });
            }}
            contentContainerStyle={{ padding: list.pad, paddingRight: list.padRight }}
            testID="settings-facts"
          >
            {facts.map((fact, index) =>
              editing === fact.id ? (
                <FactField
                  key={fact.id}
                  initialText={fact.content}
                  label="Edit Fact"
                  onSave={(text): Promise<boolean> => onSave(fact, text)}
                  onClose={(isByKey): void => close(fact.id, isByKey)}
                />
              ) : (
                <FactRow
                  key={fact.id}
                  text={fact.content}
                  isAlternate={index % 2 === 0}
                  isSelected={fact.id === selectedId}
                  isListFocused={isFocused}
                  onPress={(): void => {
                    onSelect(fact.id);
                    keys.current?.focus();
                  }}
                  onEdit={(): void => onEdit(fact.id)}
                />
              ),
            )}
            {editing === "new" ? (
              <FactField
                initialText=""
                label="Add Fact"
                onSave={(text): Promise<boolean> => onSave(null, text)}
                onClose={(isByKey): void => close("new", isByKey)}
              />
            ) : null}
          </ScrollView>
        )}
      </View>
    </MacKeys>
  );
}
