import { useCloudBlock, useIsSwitchUnanswered } from "@/lib/ollama/cloudAccess";
import { useIsOllamaBackend } from "@/lib/ollama/resolveClient";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { type CloudHold, cloudHold } from "@/modules/auth/lib/cloudHold";

// Why the Mac's cloud models cannot answer right now, or null. Mac only: elsewhere the sign-in alone decides.
export function useCloudHold(): CloudHold | null {
  const block = useCloudBlock();
  const isSwitchUnanswered = useIsSwitchUnanswered();
  const isOllamaBackend = useIsOllamaBackend();
  const { status: ollama } = useOllamaConnection();
  const { status: authStatus } = useAuth();
  const accountStatus = useOllamaStore((s) => s.accountStatus);
  return cloudHold({ block, isSwitchUnanswered, isOllamaBackend, ollama, authStatus, accountStatus });
}
