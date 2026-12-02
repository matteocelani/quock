// Draft state for rewording the two excerpt-menu actions; a blanked draft is stored as null (the shipped wording).

import { useCallback, useState } from "react";
import {
  DEFAULT_DEEP_DIVE_INSTRUCTION,
  DEFAULT_WEB_SEARCH_INSTRUCTION,
} from "@/modules/chat/lib/selectionPrompts";
import { useSettingsStore } from "@/lib/stores/settings.store";

export type ExcerptAction = "deepDive" | "webSearch";

export interface UseExcerptEditorResult {
  editingAction: ExcerptAction | null;
  draft: string;
  setDraft: (draft: string) => void;
  openEditor: (action: ExcerptAction) => void;
  closeEditor: () => void;
  saveEditor: () => void;
}

export function useExcerptEditor(): UseExcerptEditorResult {
  const setDeepDiveInstruction = useSettingsStore(
    (st) => st.setDeepDiveInstruction,
  );
  const setWebSearchInstruction = useSettingsStore(
    (st) => st.setWebSearchInstruction,
  );
  const [editingAction, setEditingAction] = useState<ExcerptAction | null>(
    null,
  );
  const [draft, setDraft] = useState<string>("");
  const openEditor = useCallback((action: ExcerptAction): void => {
    const state = useSettingsStore.getState();
    setDraft(
      action === "deepDive"
        ? (state.deepDiveInstruction ?? DEFAULT_DEEP_DIVE_INSTRUCTION)
        : (state.webSearchInstruction ?? DEFAULT_WEB_SEARCH_INSTRUCTION),
    );
    setEditingAction(action);
  }, []);
  const closeEditor = useCallback((): void => {
    setEditingAction(null);
  }, []);
  const saveEditor = useCallback((): void => {
    if (editingAction === "deepDive") setDeepDiveInstruction(draft);
    if (editingAction === "webSearch") setWebSearchInstruction(draft);
    setEditingAction(null);
  }, [draft, editingAction, setDeepDiveInstruction, setWebSearchInstruction]);
  return { editingAction, draft, setDraft, openEditor, closeEditor, saveEditor };
}
