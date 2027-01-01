import React from "react";
import { isMac } from "@/lib/device/idiom";
import { type CloudBlock, useCloudBlock } from "@/lib/ollama/cloudAccess";
import { isLocalModelName, isOllamaLocalModelName } from "@/lib/ollama/modelNames";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import type { ChatId } from "@/lib/types/ids";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useChatModel } from "@/modules/models/hooks/useChatModel";

export type SendBlockReason =
  | CloudBlock
  // Still looking, or Ollama was just asked to open: nothing is wrong yet.
  | "checking"
  | "ollamaNotRunning"
  | "ollamaTooOld"
  | "ollamaRefused"
  | "modelMissing"
  | "noModel";

export interface SendBlock {
  reason: SendBlockReason;
  // The model the notice names, when there is one.
  modelName: string | null;
}

// Why this chat cannot send on the Mac right now, or null. Always null off the Mac, where the composer decides as before.
export function useSendBlock(chatId: ChatId): SendBlock | null {
  const { model, pinnedName, removedName } = useChatModel(chatId);
  const { status } = useOllamaConnection();
  const cloudBlock = useCloudBlock();
  const { isAuthenticated } = useAuth();
  const modelName = pinnedName ?? model?.name ?? null;
  return React.useMemo(() => {
    const blocked = (reason: SendBlockReason): SendBlock => ({ reason, modelName });
    if (!isMac()) return null;
    if (modelName === null) return blocked(status === "checking" || status === "looking" ? "checking" : "noModel");
    if (!isLocalModelName(modelName)) {
      const reason = cloudBlock ?? (isAuthenticated ? null : "signedOut");
      return reason === null ? null : blocked(reason);
    }
    if (!isOllamaLocalModelName(modelName)) return null;
    if (status === "tooOld") return blocked("ollamaTooOld");
    if (status === "refused") return blocked("ollamaRefused");
    if (status === "notRunning" || status === "notInstalled" || status === "slowToStart") return blocked("ollamaNotRunning");
    if (status !== "running") return blocked("checking");
    return removedName !== null ? blocked("modelMissing") : null;
  }, [cloudBlock, isAuthenticated, modelName, removedName, status]);
}

// Why Search is not available to this model on the Mac, or null. A model on this Mac searches through Ollama's account.
export function useWebSearchBlock(modelName: string | undefined): CloudBlock | null {
  const cloudBlock = useCloudBlock();
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const isCloudOff = useOllamaStore((s) => s.isCloudOff);
  const accountStatus = useOllamaStore((s) => s.accountStatus);
  if (!isMac() || modelName === undefined) return null;
  if (!isOllamaLocalModelName(modelName)) return cloudBlock;
  if (!hasConsent) return "noConsent";
  if (isCloudOff) return "cloudOff";
  if (accountStatus === "differs") return "accountChanged";
  return accountStatus === "signedOut" ? "signedOut" : null;
}
