// Settings module constants.

// A reworded excerpt instruction is prepended to every excerpt action and persisted, so it gets the same bound as
// pasted document text: room for a paragraph of guidance, not for an essay that then rides on every turn.
export const EXCERPT_INSTRUCTION_MAX_CHARS = 400;

// The facts are scoped to the signed-in account, so nothing outlives the Memory page: the next visit reads them afresh.
export const MEMORY_FACTS_GC_TIME_MS = 0;
