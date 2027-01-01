// The cloud's models with what tells them apart: what each is good for, how much it holds, how fast it uses the plan.

// design: 30-model.mac.html#Mac · Models · Ollama Cloud

import Eye from "lucide-react-native/icons/eye";
import SquarePen from "lucide-react-native/icons/square-pen";
import React from "react";
import { MacTag } from "@/components/mac/MacTag";
import { MacMakerMark } from "@/components/mac/models/MacMakerMark";
import { MacModelsFilter } from "@/components/mac/models/MacModelsFilter";
import { MacModelsFoot } from "@/components/mac/models/MacModelsFoot";
import { MacTable } from "@/components/mac/models/MacTable";
import { MacCellText, MacTableCell } from "@/components/mac/models/MacTableCell";
import { MacTableRow } from "@/components/mac/models/MacTableRow";
import { useCopyModelName } from "@/components/mac/models/useCopyModelName";
import { useMacTable } from "@/components/mac/models/useMacTable";
import { UsageMeter } from "@/components/models/UsageMeter";
import { Icon } from "@/components/ui/Icon";
import { macModelsTable } from "@/lib/design/tokens/components/macModels";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { CloudModel } from "@/modules/models/api/models";
import { useListPickerModelDetails } from "@/modules/models/hooks/useListPickerModelDetails";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { usageLabel } from "@/modules/models/lib/catalog";
import { type CloudEntry, describeCloudModel, formatContext } from "@/modules/models/lib/cloudList";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { cloudModelMenu } from "@/modules/models/lib/macModelMenus";
import { CLOUD_SORT, type CloudColumn, cloudColumns, cloudRows, nextSort } from "@/modules/models/lib/macModelTable";
import { modelCountLabel, usageWord } from "@/modules/models/lib/macModelWords";

interface MacCloudCellProps {
  column: CloudColumn;
  entry: CloudEntry;
  isDefault: boolean;
  // Where the Images column has left, the eye stands by the name.
  isEyeByName: boolean;
  ink: string | undefined;
}

function MacCloudCell({ column, entry, isDefault, isEyeByName, ink }: MacCloudCellProps): React.ReactElement | null {
  const colors = useThemeColors();
  const { model, hasVision, context, usage, isPro, summary } = entry;
  const tagInk = ink === undefined ? {} : { ink };
  const eye = hasVision ? <Icon icon={Eye} size={macModelsTable.eye} color={ink ?? colors.labelSecondary} /> : null;
  if (column === "goodFor") return <MacCellText ink={ink}>{summary ?? ""}</MacCellText>;
  if (column === "images") return eye;
  if (column === "context") return <MacCellText ink={ink}>{context === null ? "" : formatContext(context)}</MacCellText>;
  if (column === "usage") {
    return usage === null ? null : (
      <>
        <UsageMeter tier={usage} {...tagInk} />
        <MacCellText ink={ink}>{usageWord(usage)}</MacCellText>
      </>
    );
  }
  return (
    <>
      <MacMakerMark model={model.name} {...tagInk} />
      <MacCellText isName ink={ink}>
        {formatModelName(model.name)}
      </MacCellText>
      {isDefault ? <MacTag label="Default" {...tagInk} /> : null}
      {isPro ? <MacTag label="Pro" {...tagInk} /> : null}
      {isEyeByName ? eye : null}
    </>
  );
}

function spokenRow({ model, hasVision, context, usage, isPro, summary }: CloudEntry, isDefault: boolean): string {
  return [
    formatModelName(model.name),
    isDefault && "Default",
    isPro && "Pro",
    summary,
    hasVision && "Reads images",
    context !== null && `${formatContext(context)} context`,
    usage !== null && usageLabel(usage),
  ]
    .filter(Boolean)
    .join(", ");
}

export interface MacCloudModelsProps {
  // By the names only the cloud uses, which is how a chat keeps them on the Mac.
  models: readonly CloudModel[];
  width: number;
  onUseInNewChat: (model: CloudModel) => void;
}

export function MacCloudModels({ models, width, onUseInNewChat }: MacCloudModelsProps): React.ReactElement {
  const [query, setQuery] = React.useState<string>("");
  const [sort, setSort] = React.useState(CLOUD_SORT);
  const details = useListPickerModelDetails(models, true);
  const { model: defaultModel, setModel } = useSelectedModel();
  const copyName = useCopyModelName();
  const rows = React.useMemo(
    () => cloudRows(models.map((model) => describeCloudModel(model, details.get(model.name))), query, sort),
    [models, details, query, sort],
  );
  const names = React.useMemo(() => rows.map((entry) => entry.model.name), [rows]);
  const table = useMacTable(names, {
    onUse: (name) => {
      const model = models.find((m) => m.name === name);
      if (model !== undefined) onUseInNewChat(model);
    },
  });
  const columns = cloudColumns(width);
  return (
    <>
      <MacModelsFilter query={query} onQueryChange={setQuery} onLeave={table.enter} />
      <MacTable
        table={table}
        names={names}
        query={query}
        columns={columns}
        sort={sort}
        onSort={(column): void => setSort((current) => nextSort(current, column))}
      >
        {rows.map((entry, index) => {
          const { model } = entry;
          const isDefault = defaultModel?.name === model.name;
          const commands: Readonly<Record<string, () => void>> = {
            use: () => onUseInNewChat(model),
            setDefault: () => setModel(model),
            copyName: () => copyName(model.name),
          };
          return (
            <MacTableRow
              key={model.name}
              label={spokenRow(entry, isDefault)}
              isSelected={table.selected === model.name}
              isFocused={table.isFocused}
              isAlternate={index % 2 === 0}
              menu={cloudModelMenu(isDefault)}
              onItemPress={(id): void => commands[id]?.()}
              onPress={(): void => table.onPressRow(model.name)}
              action={{ icon: SquarePen, label: "Use in New Chat", onPress: (): void => onUseInNewChat(model) }}
              testID={`mac-model-${model.name}`}
            >
              {(ink): React.ReactNode =>
                columns.map((column) => (
                  <MacTableCell key={column} column={column} columns={columns}>
                    <MacCloudCell
                      column={column}
                      entry={entry}
                      isDefault={isDefault}
                      isEyeByName={!columns.includes("images")}
                      ink={ink}
                    />
                  </MacTableCell>
                ))
              }
            </MacTableRow>
          );
        })}
      </MacTable>
      <MacModelsFoot leading={modelCountLabel(models.length)} />
    </>
  );
}
