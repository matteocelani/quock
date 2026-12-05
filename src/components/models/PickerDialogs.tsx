// The model sheet's alerts: remove (one model, or every size a card holds), cancel a download, start one. Each is the
// plain system-style alert the frames draw, centred against the display from the sheet's overlay slot.

// design: 30-model.html#Model · download confirm
// design: 30-model.html#Model · remove · confirm
// design: 30-model.html#Model · cancel download confirm

import React from "react";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import type { CloudModel } from "@/modules/models/api/models";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import { DEVICE_NOUN, formatModelBytes, installedSizeEstimate, splitModelName } from "@/modules/models/lib/localModels";

export type PickerDialog =
  // One model from its chip's menu, or every size a card holds from its swipe.
  | { kind: "remove"; models: readonly CloudModel[] }
  | { kind: "cancel"; model: string; completedBytes: number }
  | { kind: "download"; entry: OnDeviceModelInfo; isCompacted: boolean };

interface PickerDialogsProps {
  dialog: PickerDialog | null;
  onConfirm: () => void;
  onDismiss: () => void;
}

export function PickerDialogs({ dialog, onConfirm, onDismiss }: PickerDialogsProps): React.ReactElement {
  const shortName = (model: string): string => {
    const { family, tag } = splitModelName(model);
    return tag ? `${family}:${tag}` : family;
  };
  if (dialog?.kind === "remove") {
    return (
      <ConfirmDialog
        isOpen
        title={`Remove ${dialog.models.map((m) => shortName(m.name)).join(" and ")}?`}
        message={`Frees ${formatModelBytes(dialog.models.reduce((sum, m) => sum + (m.bytes ?? 0), 0))} on this ${DEVICE_NOUN}. You can download ${
          dialog.models.length > 1 ? "them" : "it"
        } again at any time.`}
        confirmLabel="Remove"
        tone="destructive"
        onConfirm={onConfirm}
        onCancel={onDismiss}
        testID="model-remove-confirm"
      />
    );
  }
  if (dialog?.kind === "cancel") {
    return (
      <ConfirmDialog
        isOpen
        title={`Delete the ${formatModelBytes(dialog.completedBytes)} downloaded so far?`}
        message={`${shortName(dialog.model)} stops downloading. You can download it again at any time.`}
        confirmLabel="Delete"
        cancelLabel="Keep Downloading"
        tone="destructive"
        actionLayout="stacked"
        titleLines={3}
        onConfirm={onConfirm}
        onCancel={onDismiss}
        testID="model-cancel-download-confirm"
      />
    );
  }
  if (dialog?.kind === "download") {
    const installed = dialog.isCompacted
      ? `, about ${formatModelBytes(installedSizeEstimate(dialog.entry.bytes, true))} once installed`
      : "";
    return (
      <ConfirmDialog
        isOpen
        title={`Download ${shortName(dialog.entry.model)}?`}
        message={`${formatModelBytes(dialog.entry.bytes)} download${installed}. Wi‑Fi is recommended.`}
        confirmLabel="Download"
        onConfirm={onConfirm}
        onCancel={onDismiss}
        testID="model-download-confirm"
      />
    );
  }
  return <></>;
}
