// The card a failed reply shows in place of its text, with the ways out that need the model lists: the usage-limit
// card's switch to an on-device model, and the damaged-files card's list of the models on this device.

import React, { useMemo } from "react";
import { ReplyNotice } from "@/components/chat/ReplyNotice";
import type { ReplyNoticeAction } from "@/components/chat/replyCopy";
import { MacReplyNotice } from "@/components/mac/thread/MacReplyNotice";
import type { RunDetail } from "@/lib/db/messageExtrasRepository";
import type { DbMessage } from "@/lib/db/types";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { previewFlag } from "@/lib/dev/previewFlags";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useOnDeviceSupport } from "@/modules/models/hooks/useOnDeviceSupport";
import { useSwitchToOnDevice } from "@/modules/models/hooks/useSwitchToOnDevice";

export interface FailedReplyNoticeProps {
  message: DbMessage;
  resetAt: number | null;
  // What the Mac's Ollama said of the failure: memory, version.
  runDetail?: RunDetail;
  handlers: Partial<Record<ReplyNoticeAction, () => void>>;
}

// Its own component so only a failed row reads the model lists the usage-limit card's switch needs.
function FailedReplyNoticeImpl({ message, resetAt, handlers }: FailedReplyNoticeProps): React.ReactElement {
  const switchToOnDevice = useSwitchToOnDevice(message.chatId);
  const { canUseLocalModel } = useOnDeviceSupport();
  const openPicker = useOverlayStore((s) => s.openModelPicker);
  const withPicker = useMemo(() => {
    const openLocal = (): void => openPicker("current", "local");
    return {
      ...handlers,
      useOnDevice: (): void => {
        if (switchToOnDevice() === "choose") openLocal();
      },
      manageModels: openLocal,
    };
  }, [handlers, openPicker, switchToOnDevice]);
  return (
    <ReplyNotice
      code={message.errorCode}
      handlers={withPicker}
      model={message.model}
      resetAt={resetAt}
      isOnDevice={isOnDeviceModelName(message.model ?? "")}
      canUseOnDevice={previewFlag("hasOnDeviceSupport") ?? canUseLocalModel}
    />
  );
}

export const FailedReplyNotice = React.memo(IS_MAC_BUILD ? MacReplyNotice : FailedReplyNoticeImpl);
