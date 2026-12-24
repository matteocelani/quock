// How an overlay is presented on this window: the device spec decides, never the overlay. A picker is a bottom sheet
// on compact and the centred model modal on regular.

import { presentationSize } from "@/lib/design/tokens/layout";
import { useDevice } from "@/lib/device/DeviceProvider";
import type { LayoutSpec, Rect } from "@/lib/device/types";

export type PresentationKind = "sheet" | "picker";

export type Presentation =
  | { style: "sheet"; area: Rect }
  | { style: "modal"; rect: Rect; radius: number };

export function choosePresentation(
  kind: PresentationKind,
  spec: Pick<LayoutSpec, "idiom" | "modal" | "regions">,
): Presentation {
  if (kind === "picker" && spec.modal !== null) {
    const sizes = spec.idiom === "mac" ? presentationSize.mac : presentationSize.regular;
    return { style: "modal", rect: spec.modal, radius: sizes.modalRadius };
  }
  return { style: "sheet", area: spec.regions.sheet };
}

export function usePresentation(kind: PresentationKind): Presentation {
  return choosePresentation(kind, useDevice());
}
