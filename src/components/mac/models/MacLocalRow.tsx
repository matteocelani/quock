import Eject from "lucide-react-native/icons/eject";
import Eye from "lucide-react-native/icons/eye";
import React from "react";
import { View } from "react-native";
import { MacTag } from "@/components/mac/MacTag";
import { MacMakerMark } from "@/components/mac/models/MacMakerMark";
import { MacCellText, MacTableCell } from "@/components/mac/models/MacTableCell";
import { MacTableRow } from "@/components/mac/models/MacTableRow";
import { Icon } from "@/components/ui/Icon";
import { macModelsTable } from "@/lib/design/tokens/components/macModels";
import { MacControl } from "@/lib/mac/MacControl";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useIsModelReplying } from "@/modules/chat/hooks/useOllamaWait";
import { VISION_CAPABILITY } from "@/modules/models/constants";
import { formatModelBytes } from "@/modules/models/lib/localModels";
import { installedModelMenu, type ModelCommand } from "@/modules/models/lib/macModelMenus";
import type { LocalColumn, LocalRow } from "@/modules/models/lib/macModelTable";
import { memoryLabel, memoryTooltip, parametersLabel } from "@/modules/models/lib/macModelWords";

export interface MacLocalRowProps {
  row: LocalRow;
  columns: readonly LocalColumn[];
  now: number;
  isDefault: boolean;
  isDownloading: boolean;
  isSelected: boolean;
  isFocused: boolean;
  isAlternate: boolean;
  onPress: () => void;
  onCommand: (command: ModelCommand) => void;
  // The name's cell, which the details popover hangs from.
  cellRef: (cell: View | null) => void;
}

const { dot, eye } = macModelsTable;

export function MacLocalRow({
  row,
  columns,
  now,
  isDefault,
  isDownloading,
  isSelected,
  isFocused,
  isAlternate,
  onPress,
  onCommand,
  cellRef,
}: MacLocalRowProps): React.ReactElement {
  const colors = useThemeColors();
  const { model, label, loaded } = row;
  const isReplying = useIsModelReplying(model.model);
  const hasVision = model.capabilities.includes(VISION_CAPABILITY);
  const size = formatModelBytes(model.bytes);
  const memory = loaded === null ? "" : memoryLabel(loaded, now);
  const spoken = [
    label,
    isDefault && "Default",
    hasVision && "Reads images",
    size,
    loaded !== null && `In memory, ${memory}`,
  ].filter(Boolean);

  const cell = (column: LocalColumn, ink: string | undefined): React.ReactNode => {
    if (column === "parameters") return <MacCellText ink={ink}>{parametersLabel(model.parameterSize)}</MacCellText>;
    if (column === "quantization") return <MacCellText ink={ink}>{model.quantization ?? ""}</MacCellText>;
    if (column === "size") return <MacCellText ink={ink}>{size}</MacCellText>;
    if (column === "memory") {
      return loaded === null ? null : (
        <>
          <View className="rounded-full" style={{ width: dot, height: dot, backgroundColor: ink ?? colors.green }} />
          <MacControl tooltip={memoryTooltip(loaded)}>
            <MacCellText ink={ink}>{memory}</MacCellText>
          </MacControl>
        </>
      );
    }
    return (
      <>
        <MacMakerMark model={model.model} {...(ink === undefined ? {} : { ink })} />
        <MacCellText isName ink={ink}>
          {label}
        </MacCellText>
        {isDefault ? <MacTag label="Default" {...(ink === undefined ? {} : { ink })} /> : null}
        {hasVision ? <Icon icon={Eye} size={eye} color={ink ?? colors.labelSecondary} /> : null}
      </>
    );
  };

  return (
    <MacTableRow
      label={spoken.join(", ")}
      isSelected={isSelected}
      isFocused={isFocused}
      isAlternate={isAlternate}
      menu={installedModelMenu({ isDefault, isLoaded: loaded !== null, isReplying, isDownloading })}
      onItemPress={(id): void => onCommand(id as ModelCommand)}
      onPress={onPress}
      action={
        loaded === null
          ? undefined
          : {
              icon: Eject,
              label: "Unload from memory",
              isDisabled: isReplying,
              onPress: (): void => onCommand("unload"),
            }
      }
      testID={`mac-model-${model.model}`}
    >
      {(ink): React.ReactNode =>
        columns.map((column) => (
          <MacTableCell key={column} column={column} columns={columns} {...(column === "name" ? { ref: cellRef } : {})}>
            {cell(column, ink)}
          </MacTableCell>
        ))
      }
    </MacTableRow>
  );
}
