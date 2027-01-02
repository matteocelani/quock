// Once per installed build, when the app is idle: clears the photo and document files that chats deleted long ago left behind.

import * as Application from "expo-application";
import { Image } from "expo-image";
import { useEffect } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { FILE_SWEEP_DELAY_MS } from "@/modules/chat/constants";
import { sweepAttachmentFiles } from "@/modules/chat/lib/attachmentFiles";
import { forgetRequests } from "@/modules/chat/lib/backgroundAssertion";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const BUILD = `${Application.nativeApplicationVersion} (${Application.nativeBuildVersion})`;

export function useSweepLeftoverFiles(): void {
  const { attachments } = useDb();
  const isSwept = useSettingsStore((s) => s.sweptFilesBuild === BUILD);
  const setSweptFilesBuild = useSettingsStore((s) => s.setSweptFilesBuild);
  const isReplying = useStreamingStore((s) => s.streamingChatIds.size > 0);
  useEffect(() => {
    if (isSwept || isReplying) return;
    let idle: number | undefined;
    const sweep = (): void => {
      void sweepAttachmentFiles(attachments).then((isDone) => {
        if (isDone) setSweptFilesBuild(BUILD);
      });
      // Older builds left the last request, with its chat, in the system's cache.
      forgetRequests();
      // Older builds let expo-image keep a copy of every photo drawn. Only here: the account picture goes with them.
      Image.clearDiskCache().catch((err: unknown) => {
        console.warn("useSweepLeftoverFiles: could not empty the image cache", err);
      });
    };
    const timer = setTimeout(() => {
      idle = requestIdleCallback(sweep);
    }, FILE_SWEEP_DELAY_MS);
    return (): void => {
      clearTimeout(timer);
      if (idle !== undefined) cancelIdleCallback(idle);
    };
  }, [attachments, isReplying, isSwept, setSweptFilesBuild]);
}
