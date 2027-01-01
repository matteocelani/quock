// What the Ollama pane says in each state. The rows keep their places, so the pane does not jump when Ollama answers:
// what only Ollama knows reads as a dash.

import type { User } from "@/gotypes";
import type { CloudBlock } from "@/lib/ollama/cloudAccess";
import type { OllamaStatus } from "@/lib/ollama/describe";
import type { AddressProblem } from "@/lib/ollama/address";
import type { OllamaAccountStatus } from "@/lib/stores/ollama.store";
import type { CloudBackend } from "@/lib/stores/ollamaPrefs.store";
import { formatModelBytes } from "@/modules/models/lib/localModels";

export const UNKNOWN_VALUE = "—";

export type OllamaStatusAction = "open" | "get" | "check";

export const OLLAMA_STATUS_ACTIONS: Record<OllamaStatusAction, string> = {
  open: "Open Ollama",
  get: "Get Ollama",
  check: "Check Again",
} as const;

export interface OllamaStatusRow {
  value: string;
  // The dot beside the word: lit, unlit, or none while the answer is not known.
  dot: "on" | "off" | null;
  action: OllamaStatusAction | null;
}

export function ollamaStatusRow(status: OllamaStatus, canOpen: boolean): OllamaStatusRow {
  switch (status) {
    case "running":
      return { value: "Running", dot: "on", action: null };
    case "notRunning":
      return { value: "Not running", dot: "off", action: canOpen ? "open" : null };
    case "notInstalled":
      return { value: "Not installed", dot: "off", action: "get" };
    case "tooOld":
      return { value: "Needs an update", dot: "off", action: "open" };
    case "refused":
      return { value: "Ollama refused the connection", dot: "off", action: null };
    case "starting":
      return { value: "Starting Ollama…", dot: null, action: null };
    case "slowToStart":
      return { value: "Ollama is slow to start", dot: "off", action: "check" };
    case "looking":
      return { value: "Looking for Ollama…", dot: null, action: null };
    case "checking":
      return { value: UNKNOWN_VALUE, dot: null, action: null };
  }
}

export function formatInstalled(status: OllamaStatus, sizes: readonly number[] | undefined): string {
  if (status !== "running" || sizes === undefined) return UNKNOWN_VALUE;
  if (sizes.length === 0) return "0";
  return `${sizes.length} · ${formatModelBytes(sizes.reduce((sum, bytes) => sum + bytes, 0))}`;
}

export function formatAddress(address: string): string {
  return address.replace(/^https?:\/\//, "");
}

// An empty field says nothing yet; everything else that is refused is refused for one reason.
export function addressProblemText(problem: AddressProblem): string | null {
  return problem === "empty" ? null : "Quock connects only to Ollama on this Mac.";
}

// Ollama's own switch is named first: it is off for every app, whatever was agreed to in Quock.
export function cloudValue(isSwitchedOff: boolean, block: CloudBlock | null): string {
  if (isSwitchedOff) return "Turned off in Ollama";
  if (block === null) return "On";
  return block === "signedOut" ? "Not signed in" : "Off";
}

export type AccountView =
  | { kind: "signedIn"; user: User }
  | { kind: "signedOut" }
  // Ollama holds the account, and did not say whose it is.
  | { kind: "unavailable"; canRetry: boolean }
  | { kind: "checking" };

export interface AccountFacts {
  cloudBackend: CloudBackend | null;
  status: OllamaStatus;
  accountStatus: OllamaAccountStatus;
  user: User | null;
  otherUser: User | null;
  // Quock's own sign-in to Ollama Cloud, used where this Mac has no Ollama.
  directUser: User | null;
}

export function accountView(facts: AccountFacts): AccountView {
  const { cloudBackend, status, accountStatus, directUser } = facts;
  if (cloudBackend === "direct") {
    return directUser === null ? { kind: "signedOut" } : { kind: "signedIn", user: directUser };
  }
  if (status === "notInstalled") return { kind: "signedOut" };
  if (status !== "running") return { kind: "unavailable", canRetry: false };
  if (accountStatus === "unavailable") return { kind: "unavailable", canRetry: true };
  if (accountStatus === "signedOut") return { kind: "signedOut" };
  // The pane names the account Ollama holds, whether or not its chats are the ones on screen.
  const user = facts.user ?? facts.otherUser;
  return user === null ? { kind: "checking" } : { kind: "signedIn", user };
}
