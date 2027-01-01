// What the first page says about each place a reply can come from: facts in, words and at most one button out.

import type { OllamaStatus } from "@/lib/ollama/describe";
import { APPLE_INTELLIGENCE_LABEL, type AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";

export type FindingAction =
  | "openOllama"
  | "checkAgain"
  | "getOllama"
  | "explainOld"
  | "explainRefused"
  | "askAccount"
  | "signInDirectly"
  | "openAppleSettings";

export interface Finding {
  id: "mac" | "cloud" | "apple";
  title: string;
  // Null while a check is too young to mention.
  value: string | null;
  isReady?: boolean;
  isBusy?: boolean;
  action?: { id: FindingAction; label: string };
}

export interface FoundFacts {
  ollama: OllamaStatus;
  canOpen: boolean;
  // Null until Ollama has listed them.
  modelCount: number | null;
  isCloudOff: boolean;
  // Ollama was here and is gone: Quock can sign in to the cloud itself.
  canSignInDirectly: boolean;
  account: "checking" | "signedIn" | "signedOut" | "unavailable";
  accountLabel: string | null;
  // Cloud models answer through the Ollama on this Mac, so a closed one leaves nobody to ask.
  isCloudThroughOllama: boolean;
  apple: AppleIntelligenceState;
}

const CHECK_AGAIN = { id: "checkAgain", label: "Check Again" } as const;

function runningWords(modelCount: number | null): string {
  if (modelCount === null) return "Ollama is running";
  if (modelCount === 0) return "Ollama is running · no models yet";
  return `Ollama is running · ${modelCount} ${modelCount === 1 ? "model" : "models"}`;
}

function describeMac({ ollama, canOpen, modelCount }: FoundFacts): Omit<Finding, "id" | "title"> {
  switch (ollama) {
    case "running":
      // A check means it can answer, and an Ollama without models cannot yet.
      return { value: runningWords(modelCount), isReady: modelCount !== null && modelCount > 0 };
    case "checking":
      return { value: null };
    case "looking":
      return { value: "Looking for Ollama…", isBusy: true };
    case "starting":
      return { value: "Starting Ollama…", isBusy: true };
    case "slowToStart":
      return { value: "Ollama is slow to start", action: CHECK_AGAIN };
    case "notRunning":
      return {
        value: "Ollama isn't running",
        action: canOpen ? { id: "openOllama", label: "Open Ollama" } : CHECK_AGAIN,
      };
    case "notInstalled":
      return { value: "Ollama isn't installed", action: { id: "getOllama", label: "Get Ollama" } };
    case "tooOld":
      return { value: "Ollama needs an update", action: { id: "explainOld", label: "Details" } };
    case "refused":
      return { value: "Ollama refused the connection", action: { id: "explainRefused", label: "Details" } };
  }
}

function describeCloud(facts: FoundFacts): Omit<Finding, "id" | "title"> {
  const { ollama, account, accountLabel, isCloudOff, canSignInDirectly, isCloudThroughOllama } = facts;
  if (isCloudOff) return { value: "Cloud is turned off in Ollama" };
  if (account === "checking") return { value: null };
  if (account === "unavailable") {
    return { value: "Couldn't check your account", action: { id: "askAccount", label: "Try Again" } };
  }
  if (account === "signedOut") {
    if (!canSignInDirectly) return { value: "Not signed in" };
    return { value: "Not signed in", action: { id: "signInDirectly", label: "Sign In…" } };
  }
  return {
    value: accountLabel === null ? "Signed in" : `Signed in as ${accountLabel}`,
    isReady: ollama === "running" || !isCloudThroughOllama,
  };
}

function describeApple(apple: AppleIntelligenceState): Omit<Finding, "id" | "title"> | null {
  if (apple === "notEligible") return null;
  if (apple === "available") return { value: "Built into this Mac", isReady: true };
  if (apple === "preparing") return { value: "Getting ready…", isBusy: true };
  return { value: "Turned off in System Settings", action: { id: "openAppleSettings", label: "Open" } };
}

export function describeFindings(facts: FoundFacts): Finding[] {
  const apple = describeApple(facts.apple);
  return [
    { id: "mac", title: "On this Mac", ...describeMac(facts) },
    { id: "cloud", title: "Ollama Cloud", ...describeCloud(facts) },
    ...(apple === null ? [] : [{ id: "apple", title: APPLE_INTELLIGENCE_LABEL, ...apple } as const]),
  ];
}

// Something on this Mac answers, or will once it is opened or ready. An Ollama that is closed counts: its models are
// here, and without it the person who keeps everything on the Mac would have no way on.
export function canAnswerHere({ ollama, apple }: Pick<FoundFacts, "ollama" | "apple">): boolean {
  return ollama !== "notInstalled" || apple === "available" || apple === "preparing";
}

export function canContinue(facts: FoundFacts): boolean {
  return canAnswerHere(facts) || facts.account === "signedIn";
}
