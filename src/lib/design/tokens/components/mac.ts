// Measures of the parts only the Mac window has (design/v2/mac.css). Imported directly, never through the index: no
// other build carries them.

import { StyleSheet } from "react-native";
import { glassOrb } from "@/lib/design/tokens/components/controls";
import { iconSize, space } from "@/lib/design/tokens/foundation";

export const macWindow = {
  // One pixel: a whole point of this ink is twice as heavy as the frames.
  hairline: StyleSheet.hairlineWidth,
  hairlineReach: 1.2,
  panelRadius: 18,
  toolbarHeight: 52,
  // The system's sidebar slide, measured on macOS 26: a critically damped spring of this rate (1/s).
  slideMs: 500,
  slideRate: 18.5,
  hoverOutMs: 120,
  // Keyboard moves through the chats open one only once they rest.
  selectRestMs: 150,
} as const;

export const macSidebar = {
  // Over a narrow window's page; beside it AppKit draws the panel.
  overShadow: "0 0 0 0.5px rgba(0,0,0,0.14), 0 8px 48px rgba(0,0,0,0.25)",
  search: { top: 48, side: 10, bottom: space[8] },
  section: { padTop: 14, padX: 18, padBottom: space[4] },
  row: {
    height: 28,
    tallHeight: 44,
    marginX: space[8],
    padX: 10,
    radius: 8,
    gap: 7,
    glyph: iconSize.sm,
    slot: 16,
    dot: 7,
    answering: { dot: 4, gap: 2 },
    snippetGap: 2,
    targetRing: 2,
  },
  // The focus ring around the field takes the rest of the row.
  rename: { ring: 3, radius: 5, reach: 7 },
  foot: { padX: 10, padY: space[4], rowHeight: 32, stackedHeight: 47, stackedTop: space[8], gap: 7, measure: 400 },
  listBottom: space[8],
  emptyPad: 20,
  emptyGap: space[8],
  // Optical centre: as high above the middle as the search field is tall with its margins.
  emptyLift: 84,
  emptyGlyph: 22,
} as const;

export const macHome = {
  bottom: 100,
  lift: 48,
  // What stays free between the question and a composer that has grown up to it.
  clearance: space[12],
  tile: 56,
  tileRadius: 16,
  tileGlyph: 32,
  // It fades out before its edge: this leaves the 200 points of light the frame draws.
  aura: 240,
  tileGap: 16,
  textGap: space[4],
} as const;

export const macComposer = {
  shadow: "0 2px 10px rgba(0,0,0,0.06)",
  // The card never moves: the note of an empty chat sits in this room too.
  bottom: 24,
  noteBottom: 5,
  noticeGap: 12,
  radius: 18,
  // The room the outline has, of which the line itself takes a hairline.
  edge: 1,
  // UIKit leaves a line's spare height above the words; `sink` is how far that pushes them down.
  text: { padTop: 12, padX: 14, padBottom: space[8], fontSize: 14, lineHeight: 20, sink: 1.5 },
  maxLines: 10,
  bar: { side: space[8], bottom: space[8], gap: space[4] },
  control: { height: 28, padX: 9, gap: 5, glyph: iconSize.sm, chevron: 9, modelChevron: 10, radius: 14 },
  modelMax: 220,
  // Under this column width the two toggles drop their words: the smallest window leaves 480.
  wordsFrom: 500,
  plus: 15,
  sendGlyph: 15,
  stop: { size: 10, radius: 2 },
  strip: { padTop: 10, padX: 14, gap: 6 },
  // The text under it keeps its own room above, of which the strip takes back a little.
  editStrip: { marginTop: space[8], marginBottom: -4, marginLeft: 14, marginRight: space[8], gap: 6 },
  editGlyph: 12,
  chips: { gap: space[8], pad: 10, height: 44, padLeft: 10, padRight: 12, radius: 10, glyph: 18, textGap: 1 },
  remove: { size: 18, offset: -5, border: 2, glyph: 10 },
  // The ring sits on the card's outline.
  drop: { ring: 2, radius: 19, gap: 6, glyph: 15 },
  fadeBottom: 132,
  // Between the last reply and the card: the actions that hang under it, and a gap.
  threadGap: 40,
  jump: { size: 32, glyph: 16, gap: 12 },
} as const;

export const macNotice = { radius: 12, padX: 14, padY: 12, gap: 10, glyph: 16, textGap: 2, buttonGap: space[8], stackBelow: 480 } as const;

export const macButton = {
  md: { height: 24, padX: 12 },
  lg: { height: 28, padX: 12 },
  gap: 5,
  // A press darkens nothing and scales nothing on the Mac: the control gives way a little.
  pressed: 0.6,
} as const;

export const macIconBox = { width: 26, height: 24, radius: 6, glyph: iconSize.sm, round: 28 } as const;

export const macField = {
  height: 28,
  padX: space[8],
  radius: 8,
  gap: space[6],
  ring: 3,
  ringRadius: 11,
  ringOpacity: 0.5,
  glyph: 13,
} as const;

export const macSwitch = { width: 38, height: 22, pad: 2, knobWidth: 22, knobHeight: 18 } as const;

export const macPopup = { height: 24, padLeft: 10, padRight: space[8], gap: space[6], chevron: 11 } as const;

export const macTag = { height: 16, padX: 5, radius: 5 } as const;

export const macProgress = { width: 200, narrowWidth: 100, wideFrom: 580, height: 4 } as const;

export const macPopover = {
  radius: 16,
  gap: space[8],
  edge: space[8],
  // Points at the middle of what it was opened from.
  tip: { width: 24, height: 10 },
  // The glass orb's regular tint without its blur, over the page's own color.
  tint: { light: glassOrb.tint.light.regular, dark: glassOrb.tint.dark.regular },
} as const;

export const macSheet = { radius: 20, pad: 20, shadow: "0 0 0 0.5px rgba(0,0,0,0.12), 0 16px 48px rgba(0,0,0,0.24)" } as const;

export const macToast = {
  height: 32,
  padLeft: 11,
  padRight: 14,
  gap: 7,
  above: 12,
  glyph: 15,
  // The four actions of a reply and a gap, which a toast leaves free.
  actions: 118,
  // The room at a long toast's trailing side goes long before its words are cut.
  yields: 1000,
} as const;
