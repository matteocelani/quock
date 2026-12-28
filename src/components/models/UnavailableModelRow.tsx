// A model Ollama has that cannot be downloaded here: its name and why, in one quiet row that does nothing. The rows are
// cells of a virtualized list, so each draws its own slice of the card a Section would draw around them all.

import React from "react";
import { View } from "react-native";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { Row } from "@/components/patterns/Row";
import { RowSeparatorContext } from "@/components/patterns/Section";
import { componentLayout } from "@/lib/design/tokens";
import { deviceNoun } from "@/lib/device/idiom";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { makerOf } from "@/modules/models/lib/catalog";
import type {
  UnavailableModel,
  UnavailableReason,
} from "@/modules/models/lib/localLibrary";

const CARD = componentLayout.listSection;

export interface UnavailableRowItem extends UnavailableModel {
  isFirst: boolean;
  isLast: boolean;
}

export function unavailableRows(
  models: readonly UnavailableModel[],
): UnavailableRowItem[] {
  return models.map((model, index) => ({
    ...model,
    isFirst: index === 0,
    isLast: index === models.length - 1,
  }));
}

// A software limit is never worded as a limit of the device.
function reasonLine(reason: UnavailableReason): string {
  const lines: Record<UnavailableReason, string> = {
    noBuild: `Not available for ${deviceNoun()}`,
    unsupported: "Not supported by Quock yet",
    notChat: "Not a chat model",
    tooBig: `Too big for this ${deviceNoun()}`,
  };
  return lines[reason];
}

interface UnavailableModelRowProps {
  item: UnavailableRowItem;
}

export const UnavailableModelRow = React.memo(function UnavailableModelRow({
  item: { family, reason, isFirst, isLast },
}: UnavailableModelRowProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="overflow-hidden bg-surface-raised-card"
      style={{
        borderColor: colors.separator,
        borderLeftWidth: CARD.stroke,
        borderRightWidth: CARD.stroke,
        borderTopWidth: isFirst ? CARD.stroke : 0,
        borderBottomWidth: isLast ? CARD.stroke : 0,
        borderTopLeftRadius: isFirst ? CARD.cardRadius : 0,
        borderTopRightRadius: isFirst ? CARD.cardRadius : 0,
        borderBottomLeftRadius: isLast ? CARD.cardRadius : 0,
        borderBottomRightRadius: isLast ? CARD.cardRadius : 0,
      }}
    >
      <RowSeparatorContext.Provider value={!isFirst}>
        <Row
          leading={<ProviderLogo provider={makerOf(family)} />}
          label={family}
          subtitle={reasonLine(reason)}
          tone="muted"
          testID={`model-unavailable-${family}`}
        />
      </RowSeparatorContext.Provider>
    </View>
  );
});
