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
  chatList: { rowHeight: 14, sectionHeight: 18, labelHeight: 10 },
  modelList: {
    labelPadY: 2,
    barGap: 7,
    name: { height: 12, radius: 6 },
    line: { height: 9, radius: 5 },
    context: { height: 10, radius: 5 },
  },
} as const;
