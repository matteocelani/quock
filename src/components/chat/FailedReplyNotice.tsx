// The card a failed reply shows in place of its text, with the usage-limit card's switch to an on-device model.

import React, { useMemo } from "react";
import { ReplyNotice } from "@/components/chat/ReplyNotice";
import type { ReplyNoticeAction } from "@/components/chat/replyCopy";
import type { DbMessage } from "@/lib/db/types";
import { previewFlag } from "@/lib/dev/previewFlags";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useOnDeviceSupport } from "@/modules/models/hooks/useOnDeviceSupport";
import { useSwitchToOnDevice } from "@/modules/models/hooks/useSwitchToOnDevice";

export interface FailedReplyNoticeProps {
  message: DbMessage;
  resetAt: number | null;
  handlers: Partial<Record<ReplyNoticeAction, () => void>>;
}

// Its own component so only a failed row reads the model lists the usage-limit card's switch needs.
function FailedReplyNoticeImpl({ message, resetAt, handlers }: FailedReplyNoticeProps): React.ReactElement {
  const switchToOnDevice = useSwitchToOnDevice(message.chatId);
  const { canUseLocalModel } = useOnDeviceSupport();
  const openPicker = useOverlayStore((s) => s.openModelPicker);
  const withSwitch = useMemo(() => ({ ...handlers, useOnDevice: (): void => { if (switchToOnDevice() === "choose") openPicker("current", "local"); } }), [handlers, openPicker, switchToOnDevice]);
  return (
    <ReplyNotice
      code={message.errorCode}
      handlers={withSwitch}
      model={message.model}
      resetAt={resetAt}
      isOnDevice={isOnDeviceModelName(message.model ?? "")}
      canUseOnDevice={previewFlag("hasOnDeviceSupport") ?? canUseLocalModel}
    />
  );
}

export const FailedReplyNotice = React.memo(FailedReplyNoticeImpl);
