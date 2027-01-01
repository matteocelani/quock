import React from "react";
import { ScrollView } from "react-native";
import { MacPopover } from "@/components/mac/MacPopover";
import { MacMakerMark } from "@/components/mac/models/MacMakerMark";
import { HStack } from "@/components/ui/HStack";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macModelDetails } from "@/lib/design/tokens/components/macModels";
import type { MacKey } from "@/lib/mac/MacKeys";
import type { Rect } from "@/lib/device/types";
import type { OllamaModel } from "@/modules/models/api/ollamaModels";
import { useGetOllamaModel } from "@/modules/models/hooks/useOllamaModels";
import { localModelLabel, modelFacts } from "@/modules/models/lib/macModelWords";

// Space opened it, so Space closes it too, as in Quick Look.
const CLOSING_KEYS: readonly MacKey[] = ["space"];

export interface MacModelDetailsProps {
  // Stays set while the popover fades, so its words do not vanish first.
  model: OllamaModel | null;
  anchor: Rect | null;
  onClose: () => void;
}

// What Ollama knows of one model. The part only `/api/show` holds is asked for when this opens.
// design: 30-model.mac.html#Mac · Models · details
export function MacModelDetails({ model, anchor, onClose }: MacModelDetailsProps): React.ReactElement {
  const { data: details } = useGetOllamaModel(anchor === null ? undefined : model?.model);
  const { width, maxHeight, padX, padTop, padBottom, gap, headGap, headBottom, labelWidth, labelGap, under } = macModelDetails;
  return (
    <MacPopover
      anchor={anchor}
      onClose={onClose}
      keys={CLOSING_KEYS}
      onKey={onClose}
      width={width}
      maxHeight={maxHeight}
      gap={under}
      testID="mac-model-details"
    >
      {model === null ? null : (
        <ScrollView>
          <Stack style={{ gap, paddingHorizontal: padX, paddingTop: padTop, paddingBottom: padBottom }}>
            <HStack style={{ gap: headGap, paddingBottom: headBottom }}>
              <MacMakerMark model={model.model} />
              <Text variant="headline" numberOfLines={1} ellipsizeMode="middle" className="flex-1">
                {localModelLabel(model.model)}
              </Text>
            </HStack>
            {modelFacts(model, details).map(({ label, value }) => (
              <HStack key={label} align="start" style={{ gap: labelGap }} accessible accessibilityLabel={`${label}, ${value}`}>
                <Text tone="muted" className="text-right" style={{ width: labelWidth }}>
                  {label}
                </Text>
                <Text className="flex-1">{value}</Text>
              </HStack>
            ))}
          </Stack>
        </ScrollView>
      )}
    </MacPopover>
  );
}
