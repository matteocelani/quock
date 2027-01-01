// The one sentence above the composer when this chat cannot send, and what solves it. One at a time; the sidebar's row
// tells of Ollama itself, this tells what it means for the message.

import type { SendBlockReason } from "@/modules/chat/hooks/useSendBlock";

export type ComposerNoticeAction = "openOllama" | "checkOllama" | "useApple" | "setUp" | "signIn" | "details" | "chooseModel" | "turnCloudOn" | "switchAccount" | "checkAccount";

export const COMPOSER_NOTICE_ACTIONS: Record<ComposerNoticeAction, string> = {
  openOllama: "Open Ollama",
  checkOllama: "Check Again",
  useApple: "Use Apple Intelligence",
  setUp: "Set Up…",
  signIn: "Sign In…",
  details: "Details",
  chooseModel: "Choose Model",
  turnCloudOn: "Turn On Cloud…",
  switchAccount: "Switch Account…",
  checkAccount: "Try Again",
} as const;

export interface ComposerNotice {
  text: string;
  actions: readonly ComposerNoticeAction[];
}

export interface ComposerNoticeInput {
  reason: SendBlockReason;
  modelLabel: string;
  canOpenOllama: boolean;
  isAppleReady: boolean;
  // Something else here could answer, so the way out is the model menu and not the first page.
  hasOtherModels: boolean;
}

// design: 60-ollama.mac.html#Mac · Ollama · not running
// design: 10-window.mac.html#Mac · Home · no model
export function composerNotice(input: ComposerNoticeInput): ComposerNotice | null {
  const { reason, modelLabel } = input;
  const apple: ComposerNoticeAction[] = input.isAppleReady ? ["useApple"] : [];
  switch (reason) {
    case "ollamaNotRunning":
      return {
        text: `Ollama isn't running. ${modelLabel} needs it.`,
        actions: [input.canOpenOllama ? "openOllama" : "checkOllama", ...apple],
      };
    case "ollamaTooOld":
      return { text: `Ollama needs an update to run ${modelLabel}.`, actions: ["details", ...apple] };
    case "ollamaRefused":
      return { text: `Ollama refused the connection. ${modelLabel} needs it.`, actions: ["details", ...apple] };
    case "noModel":
      return input.hasOtherModels
        ? { text: "Choose a model to start.", actions: ["chooseModel"] }
        : { text: "Choose where replies come from.", actions: ["setUp"] };
    case "modelMissing":
      return { text: `${modelLabel} isn't on this Mac anymore.`, actions: ["chooseModel"] };
    case "signedOut":
      return { text: `Sign in to Ollama to use ${modelLabel}.`, actions: ["signIn"] };
    case "noConsent":
      return { text: `${modelLabel} runs on Ollama Cloud. Review what is sent there first.`, actions: ["signIn"] };
    case "cloudOff":
      return {
        text: "Cloud is turned off in Ollama. Turn it on there, or choose a model on this Mac.",
        // One from a command line has no app to open.
        actions: [input.canOpenOllama ? "openOllama" : "chooseModel"],
      };
    case "switchUnanswered":
      return { text: `Cloud was turned off in Ollama on this Mac. ${modelLabel} needs it.`, actions: ["turnCloudOn"] };
    case "accountChanged":
      return { text: `Ollama is signed in to a different account. ${modelLabel} needs it.`, actions: ["switchAccount"] };
    case "accountUnchecked":
      return { text: `Couldn't check your account. ${modelLabel} needs it.`, actions: ["checkAccount"] };
    // The first moments after launch say nothing.
    case "checking":
      return null;
  }
}
