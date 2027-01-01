// The card a failed reply shows in the Mac's thread, and what its buttons do. What happens outside the thread (Ollama's
// own app, the model menu) is asked of the page through MacThreadActions.

import React, { useState } from "react";
import { View } from "react-native";
import Ban from "lucide-react-native/icons/ban";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import CircleUser from "lucide-react-native/icons/circle-user";
import Gauge from "lucide-react-native/icons/gauge";
import Hourglass from "lucide-react-native/icons/hourglass";
import MessageSquareWarning from "lucide-react-native/icons/message-square-warning";
import WifiOff from "lucide-react-native/icons/wifi-off";
import type { ReplyNoticeAction } from "@/components/chat/replyCopy";
import { MacButton } from "@/components/mac/MacButton";
import { MacNotice } from "@/components/mac/MacNotice";
import { askAboutOtherAccount } from "@/components/mac/onboarding/MacAccountQuestions";
import {
  MAC_NOTICE_LABELS,
  macReplyNotice,
  type MacNoticeAction,
  type MacNoticeIcons,
} from "@/components/mac/thread/replyNoticeCopy";
import { useMacThreadActions } from "@/components/mac/thread/MacThread";
import type { RunDetail } from "@/lib/db/messageExtrasRepository";
import type { DbMessage } from "@/lib/db/types";
import { ReadingScaleContext } from "@/lib/device/readingScale";
import { openMacSettings } from "@/lib/mac/openMacSettings";
import { isOllamaLocalModelName, withTag } from "@/lib/ollama/modelNames";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { askMacConsent } from "@/modules/auth/stores/macConsent.store";
import { useOllamaRunsStore } from "@/modules/chat/stores/ollamaRuns.store";
import type { LoadedModel } from "@/modules/models/api/ollamaModels";
import { useCreateOllamaModel, useListOllamaPulls } from "@/modules/models/hooks/useCreateOllamaModel";
import { useDeleteLoadedModel, useListLoadedModels, useListOllamaModels } from "@/modules/models/hooks/useOllamaModels";

const ICONS: MacNoticeIcons = {
  "circle-alert": CircleAlert,
  "circle-user": CircleUser,
  "message-square-warning": MessageSquareWarning,
  "wifi-off": WifiOff,
  ban: Ban,
  gauge: Gauge,
  hourglass: Hourglass,
};

export interface MacReplyNoticeProps {
  message: DbMessage;
  resetAt: number | null;
  runDetail?: RunDetail;
  handlers: Partial<Record<ReplyNoticeAction, () => void>>;
}

// The largest other model in memory, unless it is writing for another chat.
function useModelInTheWay(model: string | null): LoadedModel | null {
  const { data = [] } = useListLoadedModels(true);
  const runs = useOllamaRunsStore((s) => s.runs);
  const others = data.filter(
    (loaded) => loaded.model !== withTag(model ?? "") && !runs.some((run) => withTag(run.model) === loaded.model),
  );
  return others.reduce<LoadedModel | null>(
    (most, loaded) => (most === null || loaded.memoryBytes > most.memoryBytes ? loaded : most),
    null,
  );
}

interface CardProps extends MacReplyNoticeProps {
  loaded: LoadedModel | null;
}

// Its own component so only the out-of-memory card asks Ollama, again and again, what it holds.
function LowMemoryCard(props: MacReplyNoticeProps): React.ReactElement {
  return <Card {...props} loaded={useModelInTheWay(props.message.model)} />;
}

function Card({ message, resetAt, runDetail, handlers, loaded }: CardProps): React.ReactElement {
  const model = message.model;
  const { onOpenOllama, onChooseModel } = useMacThreadActions();
  const { status, canOpen, version } = useOllamaConnection();
  const signIn = useSignInFromMac();
  const unload = useDeleteLoadedModel();
  const pulls = useListOllamaPulls();
  const { start } = useCreateOllamaModel();
  const { data: installed } = useListOllamaModels();
  const [didDownload, setDidDownload] = useState<boolean>(false);
  const isInstalled = model !== null && (installed ?? []).some((entry) => entry.model === withTag(model));
  const pull = pulls.find((entry) => model !== null && entry.model === withTag(model));
  const isDownloading = pull?.status === "starting" || pull?.status === "running" || pull?.status === "verifying";
  const { tryAgain } = handlers;
  const copy = macReplyNotice(message.errorCode, {
    model,
    isLocal: isOllamaLocalModelName(model ?? ""),
    resetAt,
    ...(runDetail !== undefined ? { detail: runDetail } : {}),
    isOllamaRunning: status === "running",
    ollamaVersion: version,
    loaded,
    isModelBack: didDownload || (message.errorCode === "modelMissing" && isInstalled),
  });
  const download = (): void => {
    if (model === null) return;
    // A download that fails says why on its own row, in Models.
    start(model)
      .then(setDidDownload)
      .catch((err: unknown) => console.warn("MacReplyNotice: the download did not start", err));
  };
  const run: Partial<Record<MacNoticeAction, () => void>> = {
    ...handlers,
    ...(canOpen && onOpenOllama !== undefined ? { openOllama: onOpenOllama } : {}),
    ...(onChooseModel !== undefined
      ? { chooseLocal: (): void => onChooseModel("local"), chooseOther: (): void => onChooseModel("any") }
      : {}),
    openSettings: () => openMacSettings("ollama"),
    reviewConsent: (): void => {
      askMacConsent()
        .then((isAgreed) => (isAgreed ? tryAgain?.() : undefined))
        .catch((err: unknown) => console.warn("MacReplyNotice: the consent failed", err));
    },
    switchAccount: askAboutOtherAccount,
    signIn: (): void => {
      void signIn().then((isSignedIn) => (isSignedIn ? tryAgain?.() : undefined));
    },
    // Retried even when the other model would not go: the card comes back with the figures of that moment.
    ...(loaded !== null ? { unload: (): void => unload.mutate(loaded.model, { onSettled: () => tryAgain?.() }) } : {}),
    download,
    downloadAgain: download,
  };
  const offered = copy.actions.filter((action) => run[action] !== undefined);
  // A card whose way out is not at hand still offers another go.
  const shown: readonly MacNoticeAction[] = offered.length > 0 || tryAgain === undefined ? offered : ["tryAgain"];
  return (
    <View className="self-stretch">
      <MacNotice
        icon={ICONS[copy.icon]}
        title={copy.title}
        {...(copy.detail !== undefined ? { detail: copy.detail } : {})}
        isStacked={copy.isStacked ?? false}
        testID="reply-notice"
      >
        {shown.length === 0
          ? undefined
          : shown.map((action) => (
              <MacButton
                key={action}
                label={MAC_NOTICE_LABELS[action]}
                onPress={run[action]}
                isBusy={
                  (action === "unload" && unload.isPending) ||
                  ((action === "download" || action === "downloadAgain") && isDownloading)
                }
                testID={`reply-notice-${action}`}
              />
            ))}
      </MacNotice>
    </View>
  );
}

// design: 60-ollama.mac.html#Mac · Ollama · reply cards
export function MacReplyNotice(props: MacReplyNoticeProps): React.ReactElement {
  return (
    // A card is a control of the window, which the reading size leaves alone.
    <ReadingScaleContext.Provider value={1}>
      {props.message.errorCode === "lowMemory" ? <LowMemoryCard {...props} /> : <Card {...props} loaded={null} />}
    </ReadingScaleContext.Provider>
  );
}
