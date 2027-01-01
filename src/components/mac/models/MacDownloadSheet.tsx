import React from "react";
import { View } from "react-native";
import { MacButton } from "@/components/mac/MacButton";
import { MacField } from "@/components/mac/MacField";
import { MacSheet } from "@/components/mac/MacSheet";
import { MacSuggestions } from "@/components/mac/models/MacSuggestions";
import { useOpenPage } from "@/components/mac/models/useOpenPage";
import { HStack } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import type { TextFieldHandle } from "@/components/ui/TextField";
import { macDownloadSheet } from "@/lib/design/tokens/components/macModels";
import { macShell } from "@/lib/mac/macShell";
import { isCloudSpelledName } from "@/lib/ollama/modelNames";
import type { CloudModel } from "@/modules/models/api/models";
import { OLLAMA_LIBRARY_URL } from "@/modules/models/constants";
import { useCreateOllamaModel } from "@/modules/models/hooks/useCreateOllamaModel";
import { useListOllamaModels, useListOllamaSuggestions } from "@/modules/models/hooks/useOllamaModels";
import { useOllamaPullToasts } from "@/modules/models/hooks/useOllamaPullToasts";
import { suggestionRows } from "@/modules/models/lib/macSuggestions";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

export interface MacDownloadSheetProps {
  // For the toast of a download that finished while the Models view was not on screen.
  onUseInNewChat: (model: CloudModel) => void;
  onShowModels: () => void;
}

const S = macDownloadSheet;

// Adds a model by name. Mounted once by the window, so that it opens over any view; `useMacModelsStore` opens it. It
// closes at once, because the progress belongs to the table.
// design: 30-model.mac.html#Mac · Models · download a model
export function MacDownloadSheet({ onUseInNewChat, onShowModels }: MacDownloadSheetProps): React.ReactElement {
  const isOpen = useMacModelsStore((s) => s.isDownloadOpen);
  const name = useMacModelsStore((s) => s.downloadName);
  const setName = useMacModelsStore((s) => s.setDownloadName);
  const close = useMacModelsStore((s) => s.closeDownload);
  const { data: suggestions } = useListOllamaSuggestions();
  const { data: installed } = useListOllamaModels();
  const { start, cancel } = useCreateOllamaModel();
  const openPage = useOpenPage();
  const field = React.useRef<TextFieldHandle>(null);
  const showDownloads = React.useCallback((): void => {
    useMacModelsStore.getState().setSegment("local");
    onShowModels();
  }, [onShowModels]);
  useOllamaPullToasts({ onUse: onUseInNewChat, onShow: showDownloads });

  const rows = React.useMemo(
    () => suggestionRows(suggestions?.local ?? [], (installed ?? []).map((m) => m.model), macShell.physicalMemory()),
    [suggestions, installed],
  );
  const typed = name.trim();
  // From the store, or the field itself: on a fast Return this render has not seen the last letter yet.
  const download = (text?: string): void => {
    const { isDownloadOpen, downloadName, replacedPull, setSegment } = useMacModelsStore.getState();
    const model = (text ?? downloadName).trim();
    if (!isDownloadOpen || model === "") return;
    close();
    if (replacedPull !== null) cancel(replacedPull);
    // A cloud model has nothing to download: it is in the other list already.
    if (isCloudSpelledName(model)) {
      setSegment("cloud");
      onShowModels();
      return;
    }
    setSegment("local");
    void start(model);
  };
  return (
    <MacSheet
      isOpen={isOpen}
      onClose={close}
      {...(typed === "" ? {} : { onConfirm: (): void => download() })}
      initialFocus={field}
      width={S.width}
      testID="mac-download-sheet"
    >
      <Text variant="title2" weight="semibold" accessibilityRole="header">
        Download a Model
      </Text>
      <MacField
        ref={field}
        value={name}
        onChangeText={setName}
        onSubmit={download}
        placeholder="Name, for example gemma4:12b"
        accessibilityLabel="Name"
        isOnSheet
        style={{ marginTop: S.fieldTop }}
        testID="mac-download-name"
      />
      {rows.length === 0 ? null : (
        <MacSuggestions
          rows={rows}
          name={typed}
          onChoose={(model): void => {
            setName(model);
            field.current?.focus();
          }}
        />
      )}
      <HStack style={{ gap: S.buttonsGap, marginTop: S.buttonsTop }}>
        <MacButton
          variant="link"
          label="Browse the Ollama Library"
          onPress={(): void => openPage(OLLAMA_LIBRARY_URL)}
        />
        <View className="flex-1" />
        <MacButton size="lg" label="Cancel" onPress={close} />
        <MacButton size="lg" variant="primary" label="Download" isDisabled={typed === ""} onPress={(): void => download()} />
      </HStack>
    </MacSheet>
  );
}
