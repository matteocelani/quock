// What keeps a cloud model from answering now, in the order the person has to solve it. The Mac's cloud goes through
// Ollama, so a stopped Ollama comes before its account: nobody can say who is signed in there.

import type { CloudBlock } from "@/lib/ollama/cloudAccess";
import type { OllamaStatus } from "@/lib/ollama/describe";
import type { OllamaAccountStatus } from "@/lib/stores/ollama.store";
import type { AuthStatus } from "@/modules/auth/context/AuthContext";

export type OllamaHold = "checking" | "ollamaNotRunning" | "ollamaTooOld" | "ollamaRefused";

// "switchUnanswered": the cloud was turned off in an Ollama that is not here to turn it on again, so Quock asks.
export type CloudHold = CloudBlock | OllamaHold | "accountUnchecked" | "switchUnanswered";

export interface CloudHoldFacts {
  block: CloudBlock | null;
  isSwitchUnanswered: boolean;
  isOllamaBackend: boolean;
  ollama: OllamaStatus;
  authStatus: AuthStatus;
  accountStatus: OllamaAccountStatus;
}

// Null while Ollama answers.
export function ollamaHold(status: OllamaStatus): OllamaHold | null {
  if (status === "running") return null;
  if (status === "tooOld") return "ollamaTooOld";
  if (status === "refused") return "ollamaRefused";
  if (status === "notRunning" || status === "notInstalled" || status === "slowToStart") return "ollamaNotRunning";
  return "checking";
}

export function cloudHold(facts: CloudHoldFacts): CloudHold | null {
  const { block, isOllamaBackend, ollama, authStatus, accountStatus } = facts;
  if (block === "noConsent") return block;
  const held = isOllamaBackend ? ollamaHold(ollama) : null;
  if (held !== null) return held;
  if (block === "cloudOff" && facts.isSwitchUnanswered) return "switchUnanswered";
  if (block !== null) return block;
  if (authStatus === "checking") return "checking";
  if (authStatus === "authenticated") return null;
  return isOllamaBackend && accountStatus === "unavailable" ? "accountUnchecked" : "signedOut";
}
