// The model sheet's alerts: remove (one model, or every size a card holds), cancel a download, start one. Each is the
// plain system-style alert the frames draw, centred against the display from the sheet's overlay slot.

// design: 30-model.html#Model · download confirm
// design: 30-model.html#Model · remove · confirm
// design: 30-model.html#Model · cancel download confirm

import React, { useRef } from "react";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { deviceNoun } from "@/lib/device/idiom";
import type { PickerDialog } from "@/modules/models/lib/modelPicker";
import {
  formatModelBytes,
  splitModelName,
} from "@/modules/models/lib/localModels";

const CANCEL_TITLE_LINES = 3;

interface PickerDialogsProps {
  dialog: PickerDialog | null;
  onConfirm: () => void;
  onDismiss: () => void;
}

type DialogOf<K extends PickerDialog["kind"]> = Extract<PickerDialog, { kind: K }>;

export function PickerDialogs({ dialog, onConfirm, onDismiss }: PickerDialogsProps): React.ReactElement {
  const shortName = (model: string): string => {
    const { family, tag } = splitModelName(model);
    return tag ? `${family}:${tag}` : family;
  };
  // Each alert stays mounted and keeps its last words, so closing it fades them out instead of blanking at once.
  const removeRef = useRef<DialogOf<"remove"> | null>(null);
  const cancelRef = useRef<DialogOf<"cancel"> | null>(null);
  const downloadRef = useRef<DialogOf<"download"> | null>(null);
  if (dialog?.kind === "remove") removeRef.current = dialog;
  if (dialog?.kind === "cancel") cancelRef.current = dialog;
  if (dialog?.kind === "download") downloadRef.current = dialog;
  const removeModels = removeRef.current?.models ?? [];
  const cancelling = cancelRef.current;
  const downloading = downloadRef.current;
  const installedBytes = downloading?.installedBytes ?? null;
  const installed =
    installedBytes === null
      ? ""
      : `, about ${formatModelBytes(installedBytes)} once installed`;
  const cancelledBytes = cancelling?.completedBytes ?? 0;
  const cancelTitle =
    cancelledBytes > 0 ? `Delete the ${formatModelBytes(cancelledBytes)} downloaded so far?` : "Delete this download?";
  return (
    <>
      <ConfirmDialog
        isOpen={dialog?.kind === "remove"}
        title={`Remove ${removeModels.map((m) => shortName(m.name)).join(" and ")}?`}
        message={`Frees ${formatModelBytes(removeModels.reduce((sum, m) => sum + (m.bytes ?? 0), 0))} on this ${deviceNoun()}. You can download ${
          removeModels.length > 1 ? "them" : "it"
        } again at any time.`}
        confirmLabel="Remove"
        tone="destructive"
        onConfirm={onConfirm}
        onCancel={onDismiss}
        testID="model-remove-confirm"
      />
      <ConfirmDialog
        isOpen={dialog?.kind === "cancel"}
        title={cancelTitle}
        message={`${shortName(cancelling?.model ?? "")} stops downloading. You can download it again at any time.`}
        confirmLabel="Delete"
        cancelLabel="Keep Downloading"
        tone="destructive"
        actionLayout="stacked"
        titleLines={CANCEL_TITLE_LINES}
        onConfirm={onConfirm}
        onCancel={onDismiss}
        testID="model-cancel-download-confirm"
      />
      <ConfirmDialog
        isOpen={dialog?.kind === "download"}
        title={`Download ${shortName(downloading?.entry.model ?? "")}?`}
        message={`${formatModelBytes(downloading?.entry.bytes ?? 0)} download${installed}. Wi‑Fi is recommended.`}
        confirmLabel="Download"
        onConfirm={onConfirm}
        onCancel={onDismiss}
        testID="model-download-confirm"
      />
    </>
  );
}
