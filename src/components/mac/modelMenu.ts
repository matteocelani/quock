// The model menu: one list for the composer's button, the menu bar and the default model in Settings. Choosing here
// never downloads, loads or asks; sizes and plans are compared in the Models window.

import type { MacMenuItem } from "@/lib/mac/types";
import type { OllamaStatus } from "@/lib/ollama/describe";
import {
  APPLE_INTELLIGENCE_LABEL,
  APPLE_INTELLIGENCE_MODEL,
  type AppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";
import type { CloudHold } from "@/modules/auth/lib/cloudHold";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { formatModelBytes } from "@/modules/models/lib/localModels";

export type MacModelAction =
  | "openOllama"
  | "checkOllama"
  | "getOllama"
  | "downloadModel"
  | "signIn"
  | "turnCloudOn"
  | "switchAccount"
  | "checkAccount"
  | "reviewConsent"
  | "manageModels"
  | "appleSettings";

const MODEL_PREFIX = "model:";
const ACTION_PREFIX = "modelAction:";
// Past this many, the rest of the models on this Mac go one level down.
const LOCAL_SHOWN = 8;
const CLOUD_SHOWN = 5;

export interface MacLocalModel {
  name: string;
  bytes: number;
  isLoaded: boolean;
}

export interface MacModelMenuInput {
  selectedName: string | null;
  // Newest first.
  local: readonly MacLocalModel[];
  // Recommended first, then the rest of the catalogue in Popular order.
  recommended: readonly string[];
  cloud: readonly string[];
  apple: AppleIntelligenceState;
  ollama: OllamaStatus;
  canOpenOllama: boolean;
  cloudHold: CloudHold | null;
  isOffline: boolean;
  isManageShown: boolean;
  // What downloads now, said under Manage Models….
  downloadLine: string | null;
}

export function macModelItemId(name: string): string {
  return `${MODEL_PREFIX}${name}`;
}

export type MacModelPick = { kind: "model"; name: string } | { kind: "action"; action: MacModelAction };

export function readMacModelItem(id: string): MacModelPick | null {
  if (id.startsWith(MODEL_PREFIX)) return { kind: "model", name: id.slice(MODEL_PREFIX.length) };
  if (id.startsWith(ACTION_PREFIX)) return { kind: "action", action: id.slice(ACTION_PREFIX.length) as MacModelAction };
  return null;
}

function action(id: MacModelAction, title: string): MacMenuItem {
  return { id: `${ACTION_PREFIX}${id}`, title };
}

// Whether these items ask for a download already, as they do where no model is here yet.
export function offersDownload(items: readonly MacMenuItem[]): boolean {
  return items.some(({ id, children }) => id === `${ACTION_PREFIX}downloadModel` || offersDownload(children ?? []));
}

function appleItem({ apple, selectedName }: MacModelMenuInput): MacMenuItem[] {
  if (apple === "notEligible") return [];
  if (apple === "off") {
    return [{ ...action("appleSettings", APPLE_INTELLIGENCE_LABEL), subtitle: "Turned off in System Settings" }];
  }
  return [
    {
      id: macModelItemId(APPLE_INTELLIGENCE_MODEL),
      title: APPLE_INTELLIGENCE_LABEL,
      subtitle: apple === "preparing" ? "Getting ready" : "Built in",
      isChecked: selectedName === APPLE_INTELLIGENCE_MODEL,
      ...(apple === "preparing" ? { isDisabled: true } : {}),
    },
  ];
}

function localItem({ name, bytes, isLoaded }: MacLocalModel, selectedName: string | null): MacMenuItem {
  return {
    id: macModelItemId(name),
    title: formatModelName(name),
    subtitle: isLoaded ? `${formatModelBytes(bytes)} · In memory` : formatModelBytes(bytes),
    isChecked: name === selectedName,
  };
}

function onThisMac(input: MacModelMenuInput): MacMenuItem[] {
  const { ollama, selectedName } = input;
  if (ollama !== "running") {
    const way =
      ollama === "notInstalled"
        ? [action("getOllama", "Get Ollama…")]
        : ollama === "tooOld" || ollama === "refused" || input.canOpenOllama
          ? [action("openOllama", "Open Ollama")]
          : [action("checkOllama", "Check for Ollama Again")];
    return [...appleItem(input), ...(ollama === "checking" || ollama === "looking" || ollama === "starting" ? [] : way)];
  }
  if (input.local.length === 0) return [...appleItem(input), action("downloadModel", "Download a Model…")];
  // Those in memory lead: they answer at once.
  const sorted = [...input.local.filter((m) => m.isLoaded), ...input.local.filter((m) => !m.isLoaded)];
  const items = sorted.map((model) => localItem(model, selectedName));
  const rest = items.slice(LOCAL_SHOWN);
  return [
    ...items.slice(0, LOCAL_SHOWN),
    ...(rest.length > 0 ? [{ title: "More on This Mac", children: rest }] : []),
    ...appleItem(input),
  ];
}

// What stands where the cloud models would. Null: they are on their way.
const CLOUD_HOLDS: Readonly<Record<CloudHold, MacMenuItem | null>> = {
  noConsent: action("reviewConsent", "Review and Turn On…"),
  cloudOff: { title: "Turned Off in Ollama", isDisabled: true },
  switchUnanswered: action("turnCloudOn", "Turn On Cloud…"),
  signedOut: action("signIn", "Sign In to Use Cloud Models…"),
  accountChanged: action("switchAccount", "Switch Account…"),
  accountUnchecked: action("checkAccount", "Check Your Account Again"),
  ollamaNotRunning: { title: "Ollama Isn't Running", isDisabled: true },
  ollamaTooOld: { title: "Ollama Needs an Update", isDisabled: true },
  ollamaRefused: { title: "Ollama Refused the Connection", isDisabled: true },
  checking: null,
};
// These hide the list even when it is known: the person has not agreed to it, or has no account for it.
const CLOSED: readonly CloudHold[] = ["noConsent", "cloudOff", "switchUnanswered", "signedOut", "accountChanged", "accountUnchecked"];

function inTheCloud(input: MacModelMenuInput): MacMenuItem[] {
  const { cloudHold, selectedName } = input;
  const held = cloudHold === null ? null : CLOUD_HOLDS[cloudHold];
  if (held !== null && cloudHold !== null && (CLOSED.includes(cloudHold) || input.cloud.length === 0)) return [held];
  if (input.cloud.length === 0) {
    return [{ title: input.isOffline ? "No Internet Connection" : "Loading Models…", isDisabled: true }];
  }
  const item = (name: string): MacMenuItem => ({
    id: macModelItemId(name),
    title: formatModelName(name),
    isChecked: name === selectedName,
  });
  const isChosenHere = selectedName !== null && input.cloud.includes(selectedName);
  const lead = isChosenHere ? [selectedName] : [];
  const suggested = input.recommended.filter((name) => name !== selectedName).slice(0, CLOUD_SHOWN);
  return [
    ...[...lead, ...suggested].map(item),
    { title: "All Cloud Models", children: input.cloud.map(item) },
  ];
}

// design: 30-model.mac.html#Mac · Model · menu, downloading
function managing({ ollama, local, downloadLine }: MacModelMenuInput): MacMenuItem[] {
  const manage = action("manageModels", "Manage Models…");
  return [
    // With no model here it stands where they would.
    ...(ollama === "running" && local.length > 0 ? [action("downloadModel", "Download a Model…")] : []),
    downloadLine === null ? manage : { ...manage, subtitle: downloadLine },
  ];
}

export function macModelMenu(input: MacModelMenuInput): MacMenuItem[] {
  return [
    { isSection: true, title: "On This Mac", children: onThisMac(input) },
    { isSection: true, title: "Ollama Cloud", children: inTheCloud(input) },
    ...(input.isManageShown ? [{ isSection: true, children: managing(input) }] : []),
  ];
}
