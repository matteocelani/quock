import React from "react";
import { MacTag } from "@/components/mac/MacTag";
import { MacMakerMark } from "@/components/mac/models/MacMakerMark";
import { MacCellText, MacTableCell } from "@/components/mac/models/MacTableCell";
import { MacTableRow } from "@/components/mac/models/MacTableRow";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  APPLE_INTELLIGENCE_LABEL,
  APPLE_INTELLIGENCE_MODEL,
  type AppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";
import { appleIntelligenceMenu, type ModelCommand } from "@/modules/models/lib/macModelMenus";
import type { LocalColumn } from "@/modules/models/lib/macModelTable";

const WHY: Partial<Record<AppleIntelligenceState, string>> = {
  off: "Turned off in System Settings",
  preparing: "Getting ready…",
};

export interface MacAppleRowProps {
  state: AppleIntelligenceState;
  columns: readonly LocalColumn[];
  isDefault: boolean;
  isSelected: boolean;
  isFocused: boolean;
  isAlternate: boolean;
  onPress: () => void;
  onCommand: (command: ModelCommand) => void;
}

// The system's own model: always the last row, whatever the table is sorted by. Dimmed while it cannot answer.
export function MacAppleRow({
  state,
  columns,
  isDefault,
  isSelected,
  isFocused,
  isAlternate,
  onPress,
  onCommand,
}: MacAppleRowProps): React.ReactElement {
  const colors = useThemeColors();
  const isReady = state === "available";
  const why = WHY[state];
  return (
    <MacTableRow
      label={[APPLE_INTELLIGENCE_LABEL, isDefault && "Default", why ?? "Built in"].filter(Boolean).join(", ")}
      isSelected={isSelected}
      isFocused={isFocused}
      isAlternate={isAlternate}
      menu={appleIntelligenceMenu(isDefault, isReady)}
      onItemPress={(id): void => onCommand(id as ModelCommand)}
      onPress={onPress}
      {...(why === undefined ? {} : { tooltip: why })}
      testID="mac-model-apple-intelligence"
    >
      {(rowInk): React.ReactNode => {
        const ink = rowInk ?? (isReady ? undefined : colors.labelSecondary);
        return columns.map((column) => (
          <MacTableCell key={column} column={column} columns={columns}>
            {column === "name" ? (
              <>
                <MacMakerMark model={APPLE_INTELLIGENCE_MODEL} {...(ink === undefined ? {} : { ink })} />
                <MacCellText isName ink={ink}>
                  {APPLE_INTELLIGENCE_LABEL}
                </MacCellText>
                {isDefault ? <MacTag label="Default" {...(rowInk === undefined ? {} : { ink: rowInk })} /> : null}
              </>
            ) : column === "size" ? (
              <MacCellText ink={ink}>Built in</MacCellText>
            ) : null}
          </MacTableCell>
        ));
      }}
    </MacTableRow>
  );
}
