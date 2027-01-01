// Pure rules behind the model picker: which tab it opens on, what a dialog's confirm does, how a stopped download
// resumes. `useModelPicker` wires them to the hooks and stores.

import { isAndroid } from "@/lib/device/platform";
import { isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import type { ModelPickerTab } from "@/lib/stores/overlay.store";
import { normalizeModelName, type CloudModel } from "@/modules/models/api/models";
import type { CloudFilter } from "@/modules/models/lib/cloudList";
import { downloadState } from "@/modules/models/lib/downloadStatus";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

export type PickerTab = "local" | "cloud";
export type PickerPage = "list" | "library";

// A build that can be downloaded, with its download size.
export type DownloadOffer = Pick<OnDeviceModelInfo, "model" | "bytes">;

export type PickerDialog =
  // One model from its chip's menu, or every size a card holds from its swipe.
  | { kind: "remove"; models: readonly CloudModel[] }
  | { kind: "cancel"; model: string; completedBytes: number }
  | {
      kind: "download";
      entry: DownloadOffer;
      // What it takes once compacted; null when nothing is compacted here or the bundled facts cannot say.
      installedBytes: number | null;
    };

// Apple builds are compacted at install (see `installedBytes`); Android runs its GGUF as published.
export const IS_COMPACTED = !isAndroid();

export interface PartitionedModels {
  cloud: CloudModel[];
  local: CloudModel[];
}
// Apple Intelligence is in neither: it belongs to iOS, and the picker draws it as a card of its own.
export function partitionModels(models: readonly CloudModel[]): PartitionedModels {
  return {
    cloud: models.filter((m) => m.isOnDevice !== true),
    local: models.filter((m) => m.isOnDevice === true && !isAppleIntelligenceModel(m.name)),
  };
}

// The models this phone holds; one still downloading is not here yet. Apple Intelligence counts only on a phone that
// holds nothing else, so the tab never reads 0 while a model is ready there.
export function localModelCount(installed: readonly CloudModel[], isAppleReady: boolean): number {
  const held = new Set(installed.map((m) => m.name)).size;
  return held === 0 && isAppleReady ? 1 : held;
}

// Whether a row is the model in use, or the one just picked.
export function isActive(name: string, activeName: string | undefined, confirming: string | null): boolean {
  if (confirming === name) return true;
  // A local model and its cloud twin share the bare name, so the side has to match too.
  if (
    activeName === undefined ||
    isLocalModelName(activeName) !== isLocalModelName(name)
  )
    return false;
  return normalizeModelName(activeName) === normalizeModelName(name);
}

export interface OpeningTabInput {
  requested: ModelPickerTab;
  isActiveOnDevice: boolean;
  hasRemovedModel: boolean;
  isOnDeviceEnabled: boolean;
}
// The tab the current model lives on, so "in use" is in view; a request for Local falls back where Local can't show.
export function openingTab({ requested, isActiveOnDevice, hasRemovedModel, isOnDeviceEnabled }: OpeningTabInput): PickerTab {
  const asked = requested === "local" && !isOnDeviceEnabled ? null : requested;
  if (asked !== null) return asked;
  return (isActiveOnDevice || hasRemovedModel) && isOnDeviceEnabled ? "local" : "cloud";
}

// Independent toggles rather than one selection: asking for a model that sees and is cheap is a real request.
export function toggleFilter(filters: readonly CloudFilter[], filter: CloudFilter): readonly CloudFilter[] {
  return filters.includes(filter) ? filters.filter((f) => f !== filter) : [...filters, filter];
}

// Damaged files are deleted before the model comes down again; anything else carries on from what it has.
export function resumeKind(download: OnDeviceDownload | undefined): "redownload" | "pull" {
  return download !== undefined && downloadState(download) === "damaged" ? "redownload" : "pull";
}

export interface DialogStep {
  op: "remove" | "cancel" | "pull";
  model: string;
}
// What confirming a dialog does, one step per model.
export function confirmSteps(dialog: PickerDialog | null): readonly DialogStep[] {
  if (dialog === null) return [];
  if (dialog.kind === "remove") return dialog.models.map((m) => ({ op: "remove", model: m.name }));
  if (dialog.kind === "cancel") return [{ op: "cancel", model: dialog.model }];
  return [{ op: "pull", model: dialog.entry.model }];
}
