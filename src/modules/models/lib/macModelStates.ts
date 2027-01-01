// What the Models window shows in place of a table: why there is none, and the one way on. Pure, so that every state of
// Ollama can be checked against its words.

import { OLLAMA_MIN_VERSION } from "@/lib/ollama/constants";
import type { OllamaStatus } from "@/lib/ollama/describe";
import type { CloudHold } from "@/modules/auth/lib/cloudHold";

export type BlankAction =
  | "openOllama"
  | "getOllama"
  | "checkAgain"
  | "openSettings"
  | "download"
  | "reload"
  | "signIn"
  | "reviewConsent"
  | "turnCloudOn"
  | "switchAccount"
  | "checkAccount";

export interface BlankButton {
  label: string;
  action: BlankAction;
}

export interface Blank {
  title: string;
  text?: string;
  // A spinner over the title, while the state ends by itself.
  isBusy?: boolean;
  button?: BlankButton;
  link?: BlankButton;
}

export type ListView = { kind: "table" } | { kind: "loading" } | { kind: "blank"; blank: Blank };

const TABLE: ListView = { kind: "table" };
const LOADING: ListView = { kind: "loading" };
const OPEN: BlankButton = { label: "Open Ollama", action: "openOllama" };
const CHECK: BlankButton = { label: "Check Again", action: "checkAgain" };

function blank(content: Blank): ListView {
  return { kind: "blank", blank: content };
}

export interface LocalListFacts {
  status: OllamaStatus;
  canOpen: boolean;
  version: string | null;
  // Undefined until Ollama has said what it holds.
  modelCount: number | undefined;
  hasFailed: boolean;
  hasPulls: boolean;
}

function whileRunning({ modelCount, hasFailed, hasPulls }: LocalListFacts): ListView {
  if (modelCount === undefined) {
    if (!hasFailed) return LOADING;
    return blank({
      title: "Couldn't load models",
      text: "Ollama couldn't be reached this time.",
      button: { label: "Try Again", action: "reload" },
    });
  }
  // A first download on its way is the answer to an empty list, so the table waits for it.
  if (modelCount > 0 || hasPulls) return TABLE;
  return blank({
    title: "No models yet",
    text: "Download one to chat without the internet.",
    button: { label: "Download a Model…", action: "download" },
  });
}

export function localListView(facts: LocalListFacts): ListView {
  const { status, canOpen, version } = facts;
  switch (status) {
    case "running":
      return whileRunning(facts);
    case "checking":
      return LOADING;
    case "looking":
      return blank({ title: "Looking for Ollama…", isBusy: true });
    case "starting":
      return blank({ title: "Starting Ollama…", isBusy: true });
    case "slowToStart":
      return blank({ title: "Ollama is slow to start", button: CHECK });
    case "notRunning":
      return canOpen
        ? blank({ title: "Ollama isn't running", text: "Your models are still on this Mac.", button: OPEN })
        : blank({
            title: "Ollama isn't running",
            text: "Your models are still on this Mac.\nStart it the way you usually do. Quock connects by itself.",
            button: CHECK,
          });
    case "notInstalled":
      return blank({
        title: "Run models on this Mac",
        text: "Ollama runs them. It's a separate app, not made by Quock.\nOnce it's open, your models appear here.",
        button: { label: "Get Ollama", action: "getOllama" },
        link: CHECK,
      });
    case "tooOld":
      return blank({
        title: "Ollama needs an update",
        text: `Quock needs Ollama ${OLLAMA_MIN_VERSION} or later.${version === null ? "" : ` This Mac has ${version}.`}\nOllama updates from its icon in the menu bar.`,
        ...(canOpen ? { button: OPEN } : {}),
      });
    case "refused":
      return blank({
        title: "Ollama refused the connection",
        text: "Another app may be using Ollama's address. Check it in Settings.",
        button: { label: "Open Settings", action: "openSettings" },
      });
  }
}

export interface CloudListFacts {
  hold: CloudHold | null;
  // The state of Ollama itself, for the cloud that goes through it.
  ollama: Pick<LocalListFacts, "status" | "canOpen" | "version">;
  modelCount: number | undefined;
  hasFailed: boolean;
}

function whileHeld(hold: CloudHold, { ollama, modelCount }: CloudListFacts): ListView {
  const { canOpen } = ollama;
  switch (hold) {
    case "noConsent":
      return blank({
        title: "Cloud replies come from Ollama Cloud",
        text: "Your text, attachments and web searches\nare sent there to make each reply.",
        button: { label: "Review and Turn On…", action: "reviewConsent" },
      });
    case "cloudOff":
      return blank({
        title: "Cloud is turned off in Ollama",
        text: "Turn it on there, or choose a model on this Mac.",
        ...(canOpen ? { button: OPEN } : {}),
      });
    case "switchUnanswered":
      return blank({
        title: "Cloud was turned off in Ollama on this Mac",
        text: "Models on this Mac still work.",
        button: { label: "Turn On Cloud…", action: "turnCloudOn" },
      });
    case "accountChanged":
      return blank({
        title: "Ollama is signed in to a different account",
        button: { label: "Switch Account…", action: "switchAccount" },
      });
    case "accountUnchecked":
      return blank({
        title: "Couldn't check your account",
        text: "Models on this Mac still work.",
        button: { label: "Try Again", action: "checkAccount" },
      });
    case "signedOut":
      return blank({
        title: "Sign in to use cloud models",
        text: "Models on this Mac work without an account.",
        button: { label: "Sign In…", action: "signIn" },
      });
    // Only Ollama's answers are missing: a list that is known can still be read.
    case "checking":
    case "ollamaNotRunning":
    case "ollamaTooOld":
    case "ollamaRefused":
      if (modelCount !== undefined && modelCount > 0) return TABLE;
      if (ollama.status === "running") return LOADING;
      if (ollama.status === "notRunning") {
        return blank({
          title: "Ollama isn't running",
          text: "Cloud models come through it.",
          button: canOpen ? OPEN : CHECK,
        });
      }
      return localListView({ ...ollama, modelCount: undefined, hasFailed: false, hasPulls: false });
  }
}

export function cloudListView(facts: CloudListFacts): ListView {
  const { hold, modelCount, hasFailed } = facts;
  if (hold !== null) return whileHeld(hold, facts);
  if (modelCount !== undefined && modelCount > 0) return TABLE;
  if (hasFailed) {
    return blank({
      title: "Couldn't reach Ollama Cloud.",
      text: "Check your connection. Models on this Mac still work.",
      button: { label: "Try Again", action: "reload" },
    });
  }
  if (modelCount === undefined) return LOADING;
  return blank({
    title: "No cloud models available",
    text: "Ollama has no cloud models for this account right now.",
  });
}
