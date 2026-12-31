// The frame of a route that is a card on regular width and a page on compact. It draws the scrim and the card, gives the
// pages inside a device model of their own, and lifts their alerts and menus out of the card, over the whole window.

import clsx from "clsx";
import { vars } from "nativewind";
import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { OverlayHost, useOverlayHost, useWindowToasts } from "@/components/layout/OverlayHost";
import { modalRadius } from "@/components/layout/presentation";
import { Backdrop } from "@/components/ui/Backdrop";
import { boxShadow } from "@/lib/design/tokens";
import { CardDeviceProvider, useDevice } from "@/lib/device/DeviceProvider";
import { OpenOverlaysContext } from "@/lib/hooks/useDismissable";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";

interface FormSheetApi {
  isCard: boolean;
  onClose: () => void;
  // The view that spans the window: what a page's menus are laid out in and their anchors measured against.
  layer: View | null;
  place: (id: string, overlays: ReactNode) => void;
}

const FormSheetContext = React.createContext<FormSheetApi | null>(null);

// Null outside a card, the whole-window page included.
export function useFormSheet(): FormSheetApi | null {
  const api = React.useContext(FormSheetContext);
  return api?.isCard === true ? api : null;
}

interface WindowLayer {
  // What is left for the page to draw itself: nothing once the frame has taken it.
  overlays: ReactNode;
  // The frame's own window-wide view; undefined when the page's root is that view.
  view: View | null | undefined;
}

// A page's window-wide layers are drawn by the frame, card or not, so an alert stays up when a Duo folds under it. They
// reach it a commit late: a text field among them must keep its text in a state of its own.
export function useWindowLayer(overlays: ReactNode): WindowLayer {
  const api = React.useContext(FormSheetContext);
  const place = api?.place;
  const id = useId();
  useLayoutEffect(() => place?.(id, overlays ?? null), [place, id, overlays]);
  useLayoutEffect(() => {
    if (place === undefined) return;
    return (): void => place(id, null);
  }, [place, id]);
  return { overlays: place === undefined ? overlays : null, view: api?.layer };
}

interface PresentedProps {
  isActive: boolean;
  children: ReactNode;
}

// UIKit shows a presented page over everything the window draws, its toasts included, so the page hosts its own.
function Presented({ isActive, children }: PresentedProps): React.ReactElement {
  const { present } = useOverlayHost();
  const toasts = useWindowToasts();
  useEffect(() => (isActive ? present() : undefined), [isActive, present]);
  return (
    // Around the toasts too: VoiceOver ignores whatever sits beside a modal view.
    <GestureHandlerRootView style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <OverlayHost toasts={toasts} isInSheet>
        {children}
      </OverlayHost>
    </GestureHandlerRootView>
  );
}

export interface FormSheetProps {
  // Presented over the window rather than pushed: held by the route for as long as it is open.
  isPresented: boolean;
  // False for a page drawn ahead of its opening, which must not take the window's toasts.
  isActive: boolean;
  onClose: () => void;
  // True while an alert or a menu of a page is up.
  onCoveredChange?: (isCovered: boolean) => void;
  // Drawn over the window, beside the card.
  overlays?: ReactNode;
  children: ReactNode;
}

// design: 10-ipad-13-landscape.ipad.html#Settings · form sheet
// design: 11-ipad-13-portrait.ipad.html#Settings · form sheet
// design: 13-ipad-mini.ipad.html#Settings · form sheet
// design: 20-inner-landscape.duo.html#Inner · Settings · form sheet
export function FormSheet({ isPresented, isActive, onClose, onCoveredChange, overlays, children }: FormSheetProps): React.ReactElement {
  const { resolved } = useTheme();
  const colors = useThemeColors();
  const { formSheet: rect, idiom } = useDevice();
  const isCard = rect !== null;
  const isOverChat = isPresented && isCard;
  const [layer, setLayer] = useState<View | null>(null);
  const [placed, setPlaced] = useState<ReadonlyMap<string, ReactNode>>(new Map());
  const place = useCallback((id: string, node: ReactNode): void => {
    setPlaced((current) => {
      const next = new Map(current);
      if (node === null) next.delete(id);
      else next.set(id, node);
      return next;
    });
  }, []);
  const api = useMemo<FormSheetApi>(() => ({ isCard, onClose, layer, place }), [isCard, onClose, layer, place]);
  const [openCount, setOpenCount] = useState<number>(0);
  const countOpen = useCallback((change: 1 | -1): void => setOpenCount((count) => count + change), []);
  const isCovered = openCount > 0;
  // Only a change is told: a page preloaded behind the chat may not touch its route yet.
  const wasCoveredRef = useRef<boolean>(false);
  useEffect(() => {
    if (wasCoveredRef.current === isCovered) return;
    wasCoveredRef.current = isCovered;
    onCoveredChange?.(isCovered);
  }, [isCovered, onCoveredChange]);
  // The page's roles step up to the raised pair on the card, as .q-sheet redefines them. Always set: NativeWind remounts
  // a view that gains its first variable later.
  const surfaces = useMemo(
    () =>
      vars({
        "--color-background": isCard ? colors.surfaceRaised : colors.background,
        "--color-card": isCard ? colors.surfaceRaisedCard : colors.card,
      }),
    [isCard, colors],
  );
  const radius = isCard ? modalRadius(idiom) : 0;
  const frame = isCard
    ? {
        position: "absolute" as const,
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        borderRadius: radius,
        boxShadow: boxShadow.sheet[resolved],
      }
    : StyleSheet.absoluteFill;
  const content = (
    <View
      ref={setLayer}
      collapsable={false}
      className={clsx("flex-1", !isOverChat && "bg-background")}
      onAccessibilityEscape={isCard ? onClose : undefined}
    >
      {isOverChat ? <Backdrop onPress={onClose} accessibilityLabel="Close" /> : null}
      {/* The shadow sits on this unclipped wrapper: Fabric drops outset shadows under overflow hidden. */}
      <View style={[surfaces, frame]}>
        <View className={clsx("flex-1 bg-background", isCard && "overflow-hidden")} style={{ borderRadius: radius }}>
          <FormSheetContext.Provider value={api}>
            <CardDeviceProvider card={rect}>{children}</CardDeviceProvider>
          </FormSheetContext.Provider>
        </View>
      </View>
      <OpenOverlaysContext.Provider value={countOpen}>
        {[...placed].map(([id, node]) => (
          <React.Fragment key={id}>{node}</React.Fragment>
        ))}
      </OpenOverlaysContext.Provider>
      {overlays}
    </View>
  );
  return isPresented ? <Presented isActive={isActive}>{content}</Presented> : content;
}
