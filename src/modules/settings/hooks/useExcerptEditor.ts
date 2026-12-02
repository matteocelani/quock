// Draft state for rewording one text action: the field, whether Save is on offer, saving, and resetting to the shipped wording.

import { useCallback, useState } from "react";
import { useSettingsStore } from "@/lib/stores/settings.store";
import {
  TEXT_ACTIONS,
  currentInstruction,
  instructionToStore,
  isInstructionChanged,
  type TextAction,
  type TextActionInfo,
} from "@/modules/settings/lib/textActions";

export interface UseExcerptEditorResult {
  info: TextActionInfo;
  draft: string;
  setDraft: (draft: string) => void;
  canSave: boolean;
  save: () => void;
  reset: () => void;
}

// `initialDraft` opens the field already edited, as a frame of the page mid-edit is drawn.
export function useExcerptEditor(action: TextAction, initialDraft?: string): UseExcerptEditorResult {
  const info = TEXT_ACTIONS[action];
  const stored = useSettingsStore((s) =>
    action === "deepDive" ? s.deepDiveInstruction : s.webSearchInstruction,
  );
  const setStored = useSettingsStore((s) =>
    action === "deepDive" ? s.setDeepDiveInstruction : s.setWebSearchInstruction,
  );
  const [draft, setDraft] = useState<string>(() => initialDraft ?? currentInstruction(stored, info.defaultText));
  const save = useCallback((): void => {
    setStored(instructionToStore(draft, info.defaultText));
  }, [draft, info.defaultText, setStored]);
  const reset = useCallback((): void => {
    setStored(null);
  }, [setStored]);
  return {
    info,
    draft,
    setDraft,
    canSave: isInstructionChanged(draft, stored, info.defaultText),
    save,
    reset,
  };
}
