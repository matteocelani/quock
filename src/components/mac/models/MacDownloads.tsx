// Downloads through the Mac's Ollama, over the table while they last: how far each is, or why it stopped.

// design: 30-model.mac.html#Mac · Models · downloads

import React from "react";
import { View } from "react-native";
import { MacButton } from "@/components/mac/MacButton";
import { MacProgressBar } from "@/components/mac/MacProgress";
import { MacDownloadButton } from "@/components/mac/models/MacDownloadButton";
import { askStopDownload } from "@/components/mac/models/macModelAlerts";
import { MacMakerMark } from "@/components/mac/models/MacMakerMark";
import { useCopyModelName } from "@/components/mac/models/useCopyModelName";
import { HStack } from "@/components/ui/HStack";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macDownloads, macModelsTable } from "@/lib/design/tokens/components/macModels";
import { MacControl } from "@/lib/mac/MacControl";
import { useMacWindowName } from "@/lib/mac/MacWindowName";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { PULL_STOP_ASK_BYTES } from "@/modules/models/constants";
import { useCreateOllamaModel } from "@/modules/models/hooks/useCreateOllamaModel";
import { pullMenu, type PullCommand } from "@/modules/models/lib/macModelMenus";
import { localModelLabel } from "@/modules/models/lib/macModelWords";
import { describePull, type PullAction, type PullContext } from "@/modules/models/lib/pullStatus";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";
import type { OllamaPull } from "@/modules/models/stores/ollamaPulls.store";
import { macWindow } from "@/lib/design/tokens/components/mac";

interface MacDownloadRowProps {
  pull: OllamaPull;
  context: PullContext;
  isLast: boolean;
  onOpenOllama: () => void;
}

const TEXT_BUTTONS: Readonly<Partial<Record<PullAction, string>>> = {
  editName: "Edit Name",
  openOllama: "Open Ollama",
  tryAgain: "Try Again",
};

function MacDownloadRow({ pull, context, isLast, onOpenOllama }: MacDownloadRowProps): React.ReactElement {
  const { start, pause, cancel } = useCreateOllamaModel();
  const copyName = useCopyModelName();
  const editName = useMacModelsStore((s) => s.editDownloadName);
  const window = useMacWindowName();
  const { model, tally } = pull;
  const label = localModelLabel(model);
  const { detail, action, isActionDisabled, isMoving } = describePull(pull, context, Date.now());
  const resume = (): void => void start(model);
  const stop = (): void => {
    if (tally.completed > PULL_STOP_ASK_BYTES) askStopDownload(label, tally.completed, () => cancel(model));
    else cancel(model);
  };
  const run: Record<PullAction, () => void> = {
    pause: () => pause(model),
    resume,
    tryAgain: resume,
    openOllama: onOpenOllama,
    editName: () => editName(label, model, window),
  };
  const commands: Record<PullCommand, () => void> = {
    pause: run.pause,
    resume,
    copyName: () => copyName(model),
    stop,
  };
  const textButton = action === null ? undefined : TEXT_BUTTONS[action];
  return (
    <MacControl
      contextMenu={pullMenu(action, isActionDisabled)}
      onItemPress={(id): void => commands[id as PullCommand]()}
    >
      <HStack style={{ height: macDownloads.rowHeight, paddingHorizontal: macDownloads.padX, gap: macDownloads.gap }}>
        <MacMakerMark model={model} />
        <Stack className="flex-1" style={{ gap: macDownloads.textGap }}>
          <Text numberOfLines={1} ellipsizeMode="middle">
            {label}
          </Text>
          <Text variant="subhead" tone="muted" numberOfLines={1}>
            {detail}
          </Text>
        </Stack>
        {tally.fraction !== null && pull.failure !== "notFound" ? (
          <View style={{ marginRight: macDownloads.barEnd }}>
            <MacProgressBar fraction={tally.fraction} isPaused={!isMoving} accessibilityLabel={`${label}, ${detail}`} />
          </View>
        ) : null}
        <HStack
          justify="end"
          style={{ gap: macDownloads.controls.gap, minWidth: macDownloads.controls.minWidth }}
        >
          {action !== null && textButton !== undefined ? (
            <MacButton label={textButton} isDisabled={isActionDisabled} onPress={run[action]} />
          ) : null}
          {action === "pause" || action === "resume" ? (
            <MacDownloadButton control={action} model={label} isDisabled={isActionDisabled} onPress={run[action]} />
          ) : null}
          <MacDownloadButton control="stop" model={label} onPress={stop} />
        </HStack>
      </HStack>
      {isLast ? null : (
        <View
          className="absolute bottom-0 bg-border"
          style={{ left: macDownloads.padX, right: macDownloads.padX, height: macWindow.hairline }}
        />
      )}
    </MacControl>
  );
}

export interface MacDownloadsProps {
  pulls: readonly OllamaPull[];
  onOpenOllama: () => void;
}

export function MacDownloads({ pulls, onOpenOllama }: MacDownloadsProps): React.ReactElement | null {
  const { status, canOpen, version } = useOllamaConnection();
  if (pulls.length === 0) return null;
  const context = { isOllamaRunning: status === "running", canOpen, version };
  return (
    <View style={{ marginHorizontal: macModelsTable.side, marginBottom: macDownloads.bottom }}>
      {pulls.map((pull, index) => (
        <MacDownloadRow
          key={pull.model}
          pull={pull}
          context={context}
          isLast={index === pulls.length - 1}
          onOpenOllama={onOpenOllama}
        />
      ))}
    </View>
  );
}
