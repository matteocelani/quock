// How an overlay is presented on this window: the device spec decides, never the overlay. A picker is a bottom sheet
// on compact and the centred model modal on regular; an alert centres in the alert region.

import { presentationSize } from "@/lib/design/tokens/layout";
import { useDevice } from "@/lib/device/DeviceProvider";
import type { LayoutSpec, Rect } from "@/lib/device/types";

// sheet: always a bottom sheet (attach, sources, edit fact). actions: a bare sheet until regular width gets popovers.
export type PresentationKind = "sheet" | "picker" | "actions" | "alert";

export type Presentation =
  | { style: "sheet"; area: Rect }
  | { style: "modal"; rect: Rect; radius: number }
  | { style: "alert"; area: Rect };

export function choosePresentation(
  kind: PresentationKind,
  spec: Pick<LayoutSpec, "idiom" | "modal" | "regions">,
): Presentation {
  if (kind === "alert") return { style: "alert", area: spec.regions.alert };
  if (kind === "picker" && spec.modal !== null) {
    const sizes = spec.idiom === "mac" ? presentationSize.mac : presentationSize.regular;
    return { style: "modal", rect: spec.modal, radius: sizes.modalRadius };
  }
  return { style: "sheet", area: spec.regions.sheet };
}

export function usePresentation(kind: PresentationKind): Presentation {
  return choosePresentation(kind, useDevice());
}
