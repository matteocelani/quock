// How an overlay is presented on this window: the device spec decides, never the overlay. Compact width puts every sheet
// at the foot of its region; regular width centres it: the picker, a sheet, a small card and an action sheet alike.

import React from "react";
import { componentLayout } from "@/lib/design/tokens";
import { presentationSize } from "@/lib/design/tokens/layout";
import { useDevice } from "@/lib/device/DeviceProvider";
import type { LayoutSpec, Rect } from "@/lib/device/types";

export type PresentationKind = "sheet" | "picker";
export type PresentationLayout = "detents" | "floating" | "bare";

export type Presentation =
  // At the foot of its area, sliding up from below it.
  | { style: "sheet"; area: Rect }
  // Exactly this rect, fading in place.
  | { style: "modal"; rect: Rect; radius: number }
  // This wide and as tall as its content, in the middle of its area, fading in place.
  | { style: "centred"; area: Rect; width: number; radius: number };

type PresentationSpec = Pick<LayoutSpec, "idiom" | "modal" | "formSheet" | "regions">;

const A = componentLayout.actionSheet;

export function modalRadius(idiom: LayoutSpec["idiom"]): number {
  return (idiom === "mac" ? presentationSize.mac : presentationSize.regular).modalRadius;
}

export function choosePresentation(
  kind: PresentationKind,
  layout: PresentationLayout,
  { idiom, modal, formSheet, regions }: PresentationSpec,
): Presentation {
  if (modal === null || formSheet === null) return { style: "sheet", area: regions.sheet };
  const radius = modalRadius(idiom);
  if (layout === "bare") {
    // Half a folded Duo is hardly wider than the cards, which keep their side inset there.
    const width = Math.min(A.centredWidth, regions.alert.width - A.sideInset * 2);
    return { style: "centred", area: regions.alert, width, radius };
  }
  if (layout === "floating") return { style: "centred", area: formSheet, width: formSheet.width, radius };
  return { style: "modal", rect: kind === "picker" ? modal : formSheet, radius };
}

export function usePresentation(kind: PresentationKind, layout: PresentationLayout): Presentation {
  return choosePresentation(kind, layout, useDevice());
}

// What the home indicator covers of the card's foot, for a page that pads for it itself: 0 in a card that never touches it.
export const SheetBottomInsetContext = React.createContext<number>(0);
