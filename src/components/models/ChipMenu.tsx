// The long-press menu on a size chip: the chip lifts, the page dims and a glass menu opens under it (title, actions,
// destructive last). Rendered in the sheet's overlay slot, so it covers the whole display.

// design: 30-model.html#Model · local · size menu
// design: 30-model.html#Model · local · download menu

import React, { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { MenuLayer } from "@/components/layout/MenuLayer";
import type { MenuAction } from "@/components/patterns/Menu";
import { componentLayout } from "@/lib/design/tokens";
import { anchorRelativeTo } from "@/lib/geometry/anchorRect";
import type { AnchorRect } from "@/lib/types/geometry";

type ViewRef = React.RefObject<React.ElementRef<typeof View> | null>;

export interface ChipMenuItem extends Pick<MenuAction, "label" | "onPress" | "tone"> {
  icon: LucideIcon;
}

export interface ChipMenuState {
  anchor: AnchorRect;
  title: string;
  items: readonly ChipMenuItem[];
  // The chip again, drawn lifted (a raised tile with a shadow), exactly where it was.
  chip: React.ReactElement;
}

interface ChipMenuProps {
  menu: ChipMenuState | null;
  onDismiss: () => void;
  // From `useChipMenu`: marks the overlay's origin, which the chip is measured against.
  originRef: ViewRef;
}
export function ChipMenu({ menu, onDismiss, originRef }: ChipMenuProps): React.ReactElement | null {
  const anchor = menu?.anchor ?? { top: 0, bottom: 0, left: 0, width: 0 };
  const items = menu?.items ?? [];
  return (
    <>
      <View ref={originRef} collapsable={false} pointerEvents="none" className="absolute inset-0" />
      <MenuLayer
        isOpen={menu !== null}
        anchor={anchor}
        // MenuLayer keeps it off the trailing side.
        edge={{ left: Math.max(componentLayout.menu.sideInset, anchor.left) }}
        backdrop="dimOverSheet"
        preview={
          menu === null ? undefined : (
            <View style={{ position: "absolute", left: anchor.left, top: anchor.top }}>{menu.chip}</View>
          )
        }
        title={menu?.title}
        sections={[
          items.filter((item) => item.tone !== "destructive"),
          items.filter((item) => item.tone === "destructive"),
        ]}
        onClose={onDismiss}
        testID="model-chip-menu"
      />
    </>
  );
}

// A chip that can open the menu: it measures itself where it is on the display when the long press lands.
export interface UseChipMenuResult {
  menu: ChipMenuState | null;
  open: (anchor: ViewRef, config: Omit<ChipMenuState, "anchor">) => void;
  close: () => void;
  originRef: ViewRef;
}
export function useChipMenu(): UseChipMenuResult {
  const [menu, setMenu] = useState<ChipMenuState | null>(null);
  const originRef = useAnchorRef();
  // Both reads in one press, the chip's minus the overlay's, so Android's viewport offset cancels out.
  const open = useCallback<UseChipMenuResult["open"]>((anchor, config) => {
    anchor.current?.measureInWindow((x, y, width, height) => {
      const origin = originRef.current;
      if (!origin) return;
      origin.measureInWindow((originX, originY) => {
        setMenu({ ...config, anchor: anchorRelativeTo({ x, y, width, height }, { x: originX, y: originY }) });
      });
    });
  }, [originRef]);
  const close = useCallback((): void => setMenu(null), []);
  return { menu, open, close, originRef };
}

export function useAnchorRef(): ViewRef {
  return useRef<React.ElementRef<typeof View> | null>(null);
}
