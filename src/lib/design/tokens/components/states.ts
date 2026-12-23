import { iconSize } from "@/lib/design/tokens/foundation";

// The built-in states: one recipe per place a state is drawn (a full screen, the drawer's list, a sheet's list, a line
// in a list's flow), as the frames space each. `lone` overrides what changes when a message stands without a title.
export const stateView = {
  screen: {
    insetX: 16,
    padX: 24,
    gap: 16,
    icon: iconSize["3xl"],
    textGap: 6,
    actionsTop: 4,
    actionsGap: 2,
    actionPadX: 28,
    // Kept clear at the bottom when the composer stays on screen.
    composerRoom: 140,
  },
  drawer: {
    padX: 28,
    // Sits the group above the keyboard rather than behind it.
    padBottom: 24,
    gap: 14,
    icon: 26,
    textGap: 4,
    actionsTop: 4,
    lone: { gap: 16, actionsTop: 0 },
  },
  sheet: {
    padX: 20,
    gap: 6,
    tileGap: 10,
    icon: 26,
    textGap: 6,
    actionsTop: 18,
    actionsGap: 10,
  },
  inline: {
    padX: 20,
    padTop: 22,
    padBottom: 6,
    gap: 6,
    textGap: 6,
    actionsTop: 10,
    lone: { padTop: 32, padBottom: 32 },
  },
} as const;

// Placeholder bars, in the rhythm of the list they stand in for.
export const skeleton = {
  chatList: {
    rowHeight: 14,
    sectionHeight: 18,
    labelHeight: 10,
    // Section label and row widths from the frame, so the placeholder keeps the list's rhythm.
    sections: [
      { label: 46, rows: [176, 138, 204] },
      { label: 64, rows: [150, 192] },
      { label: 92, rows: [210, 124, 168, 186, 142, 198, 160] },
    ],
  },
  modelList: {
    labelPadY: 2,
    barGap: 7,
    name: { height: 12, radius: 6 },
    line: { height: 9, radius: 5 },
    context: { height: 10, radius: 5 },
    // Bar widths per row: a name, a line and the context label, varied so it does not read as a pattern.
    rows: [
      [112, 212],
      [96, 182],
      [132, 250],
      [64, 121],
      [118, 224],
      [140, 250],
      [80, 152],
      [104, 197],
    ],
  },
} as const;
