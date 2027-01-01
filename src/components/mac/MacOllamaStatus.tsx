// The line about Ollama at the foot of the sidebar, there only while something needs attention. With the sidebar away
// the same line stands over the composer, as wide as its words.

import CircleAlert from "lucide-react-native/icons/circle-alert";
import React, { useState } from "react";
import { View } from "react-native";
import { MacButton } from "@/components/mac/MacButton";
import { OLLAMA_ROW_ACTIONS, ollamaRowCopy, type OllamaRowAction } from "@/components/mac/ollamaStatusCopy";
import { useAnnounced } from "@/components/mac/useAnnounced";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macSidebar, macWindow } from "@/lib/design/tokens/components/mac";
import { explainOldOllama, explainRefusedOllama } from "@/lib/ollama/ollamaAlerts";
import { openOllamaApp, recheckOllama } from "@/lib/ollama/ollamaApp";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { ollamaHold } from "@/modules/auth/lib/cloudHold";

const FOOT = macSidebar.foot;

export interface MacOllamaStatusProps {
  isFloating?: boolean;
}

export function MacOllamaStatus({ isFloating = false }: MacOllamaStatusProps): React.ReactElement | null {
  const { status, canOpen } = useOllamaConnection();
  const copy = ollamaRowCopy(status, canOpen);
  const [width, setWidth] = useState<number>(0);
  const [wordsWidth, setWordsWidth] = useState<number>(0);
  const [actionWidth, setActionWidth] = useState<number>(0);
  useAnnounced("ollama", copy?.text ?? null, ollamaHold(status));
  if (copy === null) return null;
  const run: Record<OllamaRowAction, () => void> = {
    open: openOllamaApp,
    checkAgain: recheckOllama,
    details: () => (status === "tooOld" ? explainOldOllama() : explainRefusedOllama()),
  };
  const { action } = copy;
  // The action goes under the words where one line cannot hold both.
  const needed = FOOT.padX * 2 + macSidebar.row.glyph + FOOT.gap * 2 + wordsWidth + actionWidth;
  const isStacked = !isFloating && action !== null && width > 0 && needed > width;
  const link =
    action === null ? null : (
      <View onLayout={(event): void => setActionWidth(event.nativeEvent.layout.width)} className={isStacked ? "self-start" : undefined}>
        <MacButton variant="link" label={OLLAMA_ROW_ACTIONS[action]} onPress={run[action]} testID="ollama-status-action" />
      </View>
    );
  return (
    <View
      style={isFloating ? null : { marginHorizontal: macSidebar.row.marginX, paddingVertical: FOOT.padY }}
      className={isFloating ? "self-center" : undefined}
      onLayout={(event): void => setWidth(event.nativeEvent.layout.width)}
      testID="ollama-status"
    >
      {isFloating ? null : (
        <View className="absolute left-0 right-0 top-0 bg-separator" style={{ height: macWindow.hairline }} />
      )}
      <HStack
        align={isStacked ? "start" : "center"}
        style={{
          minHeight: isStacked ? FOOT.stackedHeight : FOOT.rowHeight,
          paddingHorizontal: FOOT.padX,
          ...(isStacked ? { paddingTop: FOOT.stackedTop } : {}),
          gap: FOOT.gap,
        }}
      >
        {copy.isBusy ? (
          <Spinner size={macSidebar.row.glyph} />
        ) : (
          <Icon icon={CircleAlert} size={macSidebar.row.glyph} tone="muted" />
        )}
        <Stack className={isFloating ? undefined : "flex-1"}>
          <Text
            variant="callout"
            tone="muted"
            numberOfLines={1}
          >
            {copy.text}
          </Text>
          {/* The words with all the room they want: drawn ones are cut first, and then always seem to fit. */}
          <View className="absolute opacity-0" style={{ width: FOOT.measure }} pointerEvents="none" accessibilityElementsHidden>
            <Text
              variant="callout"
              className="self-start"
              onLayout={(event): void => setWordsWidth(event.nativeEvent.layout.width)}
            >
              {copy.text}
            </Text>
          </View>
          {isStacked ? link : null}
        </Stack>
        {isStacked ? null : link}
      </HStack>
    </View>
  );
}
