// A line between rows, one pixel thick on every display.

import clsx from "clsx";
import React from "react";
import { View } from "react-native";
import { macWindow } from "@/lib/design/tokens/components/mac";

export interface MacHairlineProps {
  // Where it stands: on the row's top edge, on its bottom edge, or in the flow between two views.
  edge?: "top" | "bottom";
  // What it leaves free at its ends, when it is on an edge.
  start?: number;
  end?: number;
}

// Half a point is one pixel on a Retina display. On any other it lies between two pixel centres and is not drawn at
// all, so it is stretched just enough to reach one; on Retina that changes nothing.
const REACH = { transform: [{ scaleY: macWindow.hairlineReach }] };

export function MacHairline({ edge, start = 0, end = 0 }: MacHairlineProps): React.ReactElement {
  return (
    <View
      className={clsx("bg-separator", edge !== undefined && "absolute", edge === "top" && "top-0", edge === "bottom" && "bottom-0")}
      style={[{ height: macWindow.hairline }, edge === undefined ? null : { left: start, right: end }, REACH]}
      testID="mac-hairline"
    />
  );
}
