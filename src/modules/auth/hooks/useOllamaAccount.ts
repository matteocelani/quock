import React from "react";
import type { User } from "@/gotypes";
import { isMac } from "@/lib/device/idiom";
import { useCloudBlock } from "@/lib/ollama/cloudAccess";
import { type OllamaAccountStatus, useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { chooseOllama } from "@/modules/auth/lib/ollamaAccount";

export interface OllamaAccount {
  // "differs": ask before the chats of `otherUser` replace the ones on screen (`acceptOllamaAccount`).
  status: OllamaAccountStatus;
  user: User | null;
  otherUser: User | null;
}

export function useOllamaAccount(): OllamaAccount {
  const status = useOllamaStore((s) => s.accountStatus);
  const user = useOllamaStore((s) => s.user);
  const otherUser = useOllamaStore((s) => s.otherUser);
  return React.useMemo(() => ({ status, user, otherUser }), [status, user, otherUser]);
}

export interface OllamaOffer {
  // Ollama appeared on a Mac already signed in to Ollama Cloud from Quock, and the question was not asked yet.
  isOffered: boolean;
  accept: () => void;
  decline: () => void;
}

export function useOllamaOffer(): OllamaOffer {
  const isRunning = useOllamaStore((s) => s.phase === "running");
  const isOpen = useOllamaPrefsStore((s) => s.cloudBackend === "direct" && !s.hasOfferedOllama);
  const decline = useOllamaPrefsStore((s) => s.setHasOfferedOllama);
  return { isOffered: isMac() && isRunning && isOpen, accept: chooseOllama, decline };
}

// Cloud models may be listed and used: signed in, and on the Mac also agreed to and not switched off in Ollama.
export function useIsCloudOpen(): boolean {
  const { isAuthenticated } = useAuth();
  const block = useCloudBlock();
  return isAuthenticated && block === null;
}
