// The page of the Mac's Models window: what Ollama holds on this Mac or offers in its cloud, or why there is no list.

// design: 60-ollama.mac.html#Mac · Ollama · not installed

import Cloud from "lucide-react-native/icons/cloud";
import Cpu from "lucide-react-native/icons/cpu";
import React from "react";
import { View } from "react-native";
import { MacBlank } from "@/components/mac/models/MacBlank";
import { MacCloudModels } from "@/components/mac/models/MacCloudModels";
import { MacDownloads } from "@/components/mac/models/MacDownloads";
import { MacLocalModels } from "@/components/mac/models/MacLocalModels";
import { useOpenLink } from "@/components/mac/useOpenLink";
import { DeferredSpinner } from "@/components/patterns/DeferredSpinner";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { macModelsFilter } from "@/lib/design/tokens/components/macModels";
import { useMacWindowName } from "@/lib/mac/MacWindowName";
import { openMacSettings } from "@/lib/mac/openMacSettings";
import { checkOllama } from "@/lib/ollama/connection";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useCloudHold } from "@/modules/auth/hooks/useCloudHold";
import { turnCloudOn } from "@/modules/auth/lib/cloudSwitch";
import { type CloudModel, toCloudSpelling } from "@/modules/models/api/models";
import { useCloudModels } from "@/modules/models/hooks/useCloudModels";
import { useListOllamaPulls } from "@/modules/models/hooks/useCreateOllamaModel";
import { useListOllamaModels } from "@/modules/models/hooks/useOllamaModels";
import { type BlankAction, cloudListView, localListView } from "@/modules/models/lib/macModelStates";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

export interface MacModelsViewProps {
  // Opens a chat with this model chosen for it.
  onUseInNewChat: (model: CloudModel) => void;
  onOpenOllama: () => void;
  onSignIn: () => void;
  // The cloud consent, asked again.
  onReviewConsent: () => void;
  // Asks whether to follow Ollama to the account it holds now.
  onSwitchAccount: () => void;
}

interface SegmentProps extends MacModelsViewProps {
  width: number;
}

function Waiting(): React.ReactElement {
  return (
    <View className="flex-1 items-center justify-center">
      <DeferredSpinner />
    </View>
  );
}

function useBlankActions({
  onOpenOllama,
  onSignIn,
  onReviewConsent,
  onSwitchAccount,
}: Omit<MacModelsViewProps, "onUseInNewChat">, reload: () => void): (action: BlankAction) => void {
  const openLink = useOpenLink();
  const openDownload = useMacModelsStore((s) => s.openDownload);
  const window = useMacWindowName();
  const actions: Record<BlankAction, () => void> = {
    openOllama: onOpenOllama,
    getOllama: () => openLink(OLLAMA_LINKS.download),
    checkAgain: () => {
      // A start that took too long is given up, or its words would stand over the new answer.
      useOllamaStore.getState().setOpened(null);
      void checkOllama();
    },
    openSettings: () => openMacSettings("ollama"),
    download: () => openDownload(window),
    reload,
    signIn: onSignIn,
    reviewConsent: onReviewConsent,
    turnCloudOn: () => void turnCloudOn(),
    switchAccount: onSwitchAccount,
    checkAccount: () => useOllamaStore.getState().requestAccountCheck(),
  };
  return (action) => actions[action]();
}

function LocalSegment({ width, onUseInNewChat, ...ways }: SegmentProps): React.ReactElement {
  const { status, canOpen, version } = useOllamaConnection();
  const { data: models, isError, refetch } = useListOllamaModels();
  const pulls = useListOllamaPulls();
  const onAction = useBlankActions(ways, () => void refetch());
  const setListShown = useMacModelsStore((s) => s.setLocalListShown);
  const view = localListView({
    status,
    canOpen,
    version,
    modelCount: models?.length,
    hasFailed: isError,
    hasPulls: pulls.length > 0,
  });
  const isTable = view.kind === "table";
  React.useEffect(() => {
    setListShown(isTable);
    return (): void => setListShown(false);
  }, [isTable, setListShown]);
  if (view.kind === "loading") return <Waiting />;
  if (view.kind === "table") {
    return (
      <MacLocalModels
        models={models ?? []}
        pulls={pulls}
        width={width}
        onUseInNewChat={onUseInNewChat}
        onOpenOllama={ways.onOpenOllama}
      />
    );
  }
  const hasPulls = pulls.length > 0;
  return (
    <>
      {hasPulls ? (
        <View style={{ marginTop: macModelsFilter.top }}>
          <MacDownloads pulls={pulls} onOpenOllama={ways.onOpenOllama} />
        </View>
      ) : null}
      <MacBlank icon={Cpu} blank={view.blank} onAction={onAction} isUnderContent={hasPulls} />
    </>
  );
}

function CloudSegment({ width, onUseInNewChat, ...ways }: SegmentProps): React.ReactElement {
  const { status, canOpen, version } = useOllamaConnection();
  const { data, isError, isPaused, refetch } = useCloudModels();
  const hold = useCloudHold();
  const onAction = useBlankActions(ways, () => void refetch());
  // A bare name on the Mac means the model held here, so the cloud's goes by the spelling only the cloud uses.
  const models = React.useMemo(
    () => data?.map((m) => (isLocalModelName(m.name) ? { ...m, name: toCloudSpelling(m.name) } : m)),
    [data],
  );
  const view = cloudListView({
    hold,
    ollama: { status, canOpen, version },
    modelCount: models?.length,
    // With no network the request waits instead of failing.
    hasFailed: isError || isPaused,
  });
  if (view.kind === "loading") return <Waiting />;
  if (view.kind === "blank") return <MacBlank icon={Cloud} blank={view.blank} onAction={onAction} />;
  return <MacCloudModels models={models ?? []} width={width} onUseInNewChat={onUseInNewChat} />;
}

export function MacModelsView(props: MacModelsViewProps): React.ReactElement {
  const segment = useMacModelsStore((s) => s.segment);
  const [width, setWidth] = React.useState<number>(0);
  const Segment = segment === "local" ? LocalSegment : CloudSegment;
  return (
    <View
      className="flex-1"
      onLayout={(event): void => setWidth(event.nativeEvent.layout.width)}
      testID="mac-models"
    >
      {width === 0 ? null : <Segment {...props} width={width} />}
    </View>
  );
}
