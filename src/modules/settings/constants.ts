// Settings module constants.

// The nav title keeps near its normal size at the largest text sizes, as the AX3 frame draws it.
export const SETTINGS_TITLE_MAX_FONT_SCALE = 1.3;
// The profile name grows to 40pt at most (28 × 1.43), so it stays on one line as the AX3 frame draws it.
export const PROFILE_NAME_MAX_FONT_SCALE = 1.43;

// A reworded excerpt instruction is prepended to every excerpt action and persisted, so it gets the same bound as
// pasted document text: room for a paragraph of guidance, not for an essay that then rides on every turn.
export const EXCERPT_INSTRUCTION_MAX_CHARS = 400;
// The instruction card is a roomy text view even when the wording is short.
export const TEXT_VIEW_MIN_HEIGHT = 132;

// The Edit Fact card: the height of its field, and the gap above the keyboard.
export const FACT_FIELD_MIN_HEIGHT = 52;
export const FACT_SHEET_KEYBOARD_GAP = 6;
