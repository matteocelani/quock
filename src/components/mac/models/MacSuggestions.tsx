import Check from "lucide-react-native/icons/check";
import React from "react";
import { ScrollView, View } from "react-native";
import { MacPressable } from "@/components/mac/MacPressable";
import { MacMakerMark } from "@/components/mac/models/MacMakerMark";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macDownloadSheet } from "@/lib/design/tokens/components/macModels";
import type { SuggestionRow } from "@/modules/models/lib/macSuggestions";
import { macWindow } from "@/lib/design/tokens/components/mac";

const S = macDownloadSheet;

interface MacSuggestionProps {
  row: SuggestionRow;
  isChosen: boolean;
  isLast: boolean;
  onChoose: (model: string) => void;
}

function MacSuggestion({ row, isChosen, isLast, onChoose }: MacSuggestionProps): React.ReactElement {
  const { model, description, fit, fact } = row;
  const isInstalled = fit === "installed";
  return (
    <MacPressable
      onPress={(): void => onChoose(model)}
      {...(isInstalled ? { accessibilityState: { disabled: true } } : { accessibilityState: { selected: isChosen } })}
      accessibilityLabel={[model, fact, description].filter(Boolean).join(", ")}
      testID={`mac-suggestion-${model}`}
    >
      <HStack style={{ height: S.rowHeight, paddingHorizontal: S.rowPadX, gap: S.rowGap }}>
        <View style={fit === "tooLarge" ? { opacity: S.tooLargeMark } : null}>
          <MacMakerMark model={model} />
        </View>
        <Stack className="flex-1" style={{ gap: S.rowTextGap }}>
          <HStack style={{ gap: S.rowFactGap }}>
            <Text numberOfLines={1} tone={fit === "tooLarge" ? "muted" : "default"} className="flex-1">
              {model}
            </Text>
            {isInstalled ? <Icon icon={Check} size={S.check} stroke="strong" tone="muted" /> : null}
            <Text variant="subhead" tone="muted">
              {fact}
            </Text>
          </HStack>
          {description === null ? null : (
            <Text variant="subhead" tone="muted" numberOfLines={1}>
              {description}
            </Text>
          )}
        </Stack>
      </HStack>
      {isLast ? null : (
        <View
          className="absolute bottom-0 bg-border"
          style={{ left: S.hairlineStart, right: S.rowPadX, height: macWindow.hairline }}
        />
      )}
    </MacPressable>
  );
}

export interface MacSuggestionsProps {
  rows: readonly SuggestionRow[];
  name: string;
  onChoose: (model: string) => void;
}

// What Ollama itself recommends for a Mac. One that is here already is listed, and cannot be chosen.
export function MacSuggestions({ rows, name, onChoose }: MacSuggestionsProps): React.ReactElement {
  return (
    <>
      <Text
        variant="subhead"
        weight="semibold"
        tone="muted"
        accessibilityRole="header"
        style={{ marginTop: S.labelTop, marginBottom: S.labelBottom }}
      >
        Suggested by Ollama
      </Text>
      <ScrollView className="bg-mac-group" style={{ maxHeight: S.listMax, borderRadius: S.groupRadius, flexGrow: 0 }}>
        {rows.map((row, index) => (
          <MacSuggestion
            key={row.model}
            row={row}
            isChosen={row.model === name}
            isLast={index === rows.length - 1}
            onChoose={row.fit === "installed" ? IGNORE : onChoose}
          />
        ))}
      </ScrollView>
    </>
  );
}

const IGNORE = (): void => undefined;
