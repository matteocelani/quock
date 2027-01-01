// Every model the Ollama on this Mac holds, with what is in memory now. Downloads stand over it while they last.

// design: 30-model.mac.html#Mac · Models · on this Mac

import React from "react";
import type { View } from "react-native";
import { MacAppleRow } from "@/components/mac/models/MacAppleRow";
import { MacDownloads } from "@/components/mac/models/MacDownloads";
import { MacLocalRow } from "@/components/mac/models/MacLocalRow";
import { MacModelDetails } from "@/components/mac/models/MacModelDetails";
import { MacModelsFilter } from "@/components/mac/models/MacModelsFilter";
import { MacModelsFoot } from "@/components/mac/models/MacModelsFoot";
import { MacTable } from "@/components/mac/models/MacTable";
import { useArrivedModel } from "@/components/mac/models/useArrivedModel";
import { useCopyModelName } from "@/components/mac/models/useCopyModelName";
import { useLocalModelActions } from "@/components/mac/models/useLocalModelActions";
import { useMacTable } from "@/components/mac/models/useMacTable";
import type { Rect } from "@/lib/device/types";
import { APPLE_INTELLIGENCE_LABEL, APPLE_INTELLIGENCE_MODEL } from "@/lib/onDevice/appleIntelligence";
import type { CloudModel } from "@/modules/models/api/models";
import type { OllamaModel } from "@/modules/models/api/ollamaModels";
import { useAppleIntelligence } from "@/modules/models/hooks/useAppleIntelligence";
import { useListLoadedModels } from "@/modules/models/hooks/useOllamaModels";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { useUpdateOllamaModel } from "@/modules/models/hooks/useUpdateOllamaModel";
import { APPLE_INTELLIGENCE_CLOUD_MODEL } from "@/modules/models/lib/appleIntelligenceModel";
import { isQueryMatch } from "@/modules/models/lib/cloudList";
import type { ModelCommand } from "@/modules/models/lib/macModelMenus";
import { LOCAL_SORT, localColumns, localRows, nextSort, selectionAfter } from "@/modules/models/lib/macModelTable";
import { footLabels } from "@/modules/models/lib/macModelWords";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";
import type { OllamaPull } from "@/modules/models/stores/ollamaPulls.store";

export interface MacLocalModelsProps {
  models: readonly OllamaModel[];
  pulls: readonly OllamaPull[];
  width: number;
  onUseInNewChat: (model: CloudModel) => void;
  onOpenOllama: () => void;
}

const NONE: readonly never[] = [];

function asChoice({ model, bytes, capabilities }: OllamaModel): CloudModel {
  return { name: model, isOnDevice: true, bytes, capabilities };
}

export function MacLocalModels({
  models,
  pulls,
  width,
  onUseInNewChat,
  onOpenOllama,
}: MacLocalModelsProps): React.ReactElement {
  const [query, setQuery] = React.useState<string>("");
  const [sort, setSort] = React.useState(LOCAL_SORT);
  const [details, setDetails] = React.useState<{ model: OllamaModel | null; anchor: Rect | null }>(NO_DETAILS);
  // A model deleted while its details are open takes them with it.
  if (details.anchor !== null && !models.some((m) => m.model === details.model?.model)) {
    setDetails({ ...details, anchor: null });
  }
  // Read with every answer, so that "4 min left" counts down.
  const { data: loaded = NONE, dataUpdatedAt: now } = useListLoadedModels(true);
  const { model: defaultModel, setModel } = useSelectedModel();
  const apple = useAppleIntelligence();
  const { unload, remove } = useLocalModelActions();
  const update = useUpdateOllamaModel();
  const copyName = useCopyModelName();
  const cells = React.useRef(new Map<string, View>());

  const rows = React.useMemo(() => localRows(models, loaded, query, sort), [models, loaded, query, sort]);
  const isAppleShown = apple !== "notEligible" && isQueryMatch(APPLE_INTELLIGENCE_LABEL, query);
  const names = React.useMemo(
    () => [...rows.map((row) => row.model.model), ...(isAppleShown ? [APPLE_INTELLIGENCE_MODEL] : [])],
    [rows, isAppleShown],
  );

  const run = (name: string, command: ModelCommand): void => {
    const model = models.find((m) => m.model === name);
    if (model === undefined) {
      if (apple !== "available") return;
      if (command === "use") onUseInNewChat(APPLE_INTELLIGENCE_CLOUD_MODEL);
      else if (command === "setDefault") setModel(APPLE_INTELLIGENCE_CLOUD_MODEL);
      return;
    }
    const commands: Record<ModelCommand, () => void> = {
      use: () => onUseInNewChat(asChoice(model)),
      setDefault: () => setModel(asChoice(model)),
      details: () => {
        table.select(name);
        cells.current
          .get(name)
          ?.measureInWindow((x, y, w, h) => setDetails({ model, anchor: { x, y, width: w, height: h } }));
      },
      copyName: () => copyName(name),
      unload: () => unload(name),
      update: () => void update(model),
      delete: () => remove(model, () => table.select(selectionAfter(names, name))),
    };
    commands[command]();
  };
  const table = useMacTable(names, {
    onUse: (name) => run(name, "use"),
    onDetails: (name) => run(name, "details"),
    onDelete: (name) => run(name, "delete"),
  });
  const { selected, select, isFocused } = table;
  useArrivedModel(names, select);

  const canCommandRow = rows.some((row) => row.model.model === selected);
  const setCanCommandRow = useMacModelsStore((s) => s.setCanCommandRow);
  React.useEffect(() => {
    setCanCommandRow(canCommandRow);
    return (): void => setCanCommandRow(false);
  }, [canCommandRow, setCanCommandRow]);
  const rowCommand = useMacModelsStore((s) => s.rowCommand);
  // No list of dependencies: `run` is new at every render, and the command is taken once because it is cleared.
  React.useEffect(() => {
    if (rowCommand === null) return;
    useMacModelsStore.getState().setRowCommand(null);
    if (selected !== null && names.includes(selected)) run(selected, rowCommand);
  });

  const columns = localColumns(width);
  const downloading = new Set(pulls.map((pull) => pull.model));
  const foot = footLabels(models, loaded);
  const shared = (name: string, index: number): RowShared => ({
    columns,
    isDefault: defaultModel?.name === name,
    isSelected: selected === name,
    isFocused,
    isAlternate: index % 2 === 0,
    onPress: () => table.onPressRow(name),
    onCommand: (command) => run(name, command),
  });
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
        above={<MacDownloads pulls={pulls} onOpenOllama={onOpenOllama} />}
      >
        {rows.map((row, index) => (
          <MacLocalRow
            key={row.model.model}
            {...shared(row.model.model, index)}
            row={row}
            now={now}
            isDownloading={downloading.has(row.model.model)}
            cellRef={(cell): void => {
              if (cell === null) cells.current.delete(row.model.model);
              else cells.current.set(row.model.model, cell);
            }}
          />
        ))}
        {isAppleShown ? <MacAppleRow {...shared(APPLE_INTELLIGENCE_MODEL, rows.length)} state={apple} /> : null}
      </MacTable>
      <MacModelsFoot leading={foot.disk} trailing={foot.memory} />
      <MacModelDetails
        {...details}
        onClose={(): void => {
          setDetails((current) => ({ ...current, anchor: null }));
          table.keysRef.current?.focus();
        }}
      />
    </>
  );
}

const NO_DETAILS = { model: null, anchor: null };

type RowShared = Pick<
  React.ComponentProps<typeof MacLocalRow>,
  "columns" | "isDefault" | "isSelected" | "isFocused" | "isAlternate" | "onPress" | "onCommand"
>;
