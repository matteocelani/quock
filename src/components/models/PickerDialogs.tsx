// The model sheet's alerts: remove (one model, or every size a card holds), cancel a download, start one. Each is the
// plain system-style alert the frames draw, centred against the display from the sheet's overlay slot.

// design: 30-model.html#Model · download confirm
// design: 30-model.html#Model · remove · confirm
// design: 30-model.html#Model · cancel download confirm

import React from "react";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { deviceNoun } from "@/lib/device/idiom";
import type { PickerDialog } from "@/modules/models/lib/modelPicker";
import { formatModelBytes, installedSizeEstimate, splitModelName } from "@/modules/models/lib/localModels";

const CANCEL_TITLE_LINES = 3;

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
        message={`Frees ${formatModelBytes(dialog.models.reduce((sum, m) => sum + (m.bytes ?? 0), 0))} on this ${deviceNoun()}. You can download ${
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
        titleLines={CANCEL_TITLE_LINES}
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
