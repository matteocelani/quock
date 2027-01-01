// The one native window an overlay is presented in: the only `<Modal>` in the app. A sheet hosts the window's toasts
// over itself and tells the OverlayHost it is up, so the toasts underneath step aside.

import React, { useEffect } from "react";
import { Modal, StyleSheet, type ModalProps } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useOverlayHost, useWindowToasts } from "@/components/layout/OverlayHost";
import type { ToastArea } from "@/components/layout/toastArea";
import { ToastViewport } from "@/components/layout/ToastViewport";
import { useDismissable } from "@/lib/hooks/useDismissable";

// Only this part follows the toasts, so a new one does not re-render the sheet.
function SheetToasts({ area }: { area: ToastArea | null }): React.ReactElement {
  return <ToastViewport toasts={useWindowToasts()} isInSheet area={area} />;
}

// Left out, a phone's Modal holds the window upright, and an open Duo turns. What the app itself allows still wins.
const ORIENTATIONS: ModalProps["supportedOrientations"] = ["portrait", "portrait-upside-down", "landscape"];

export interface PresenterProps {
  // Held by the caller through its exit animation, so the window outlives the close.
  isOpen: boolean;
  // Android's back, which the window takes before any BackHandler.
  onRequestClose: () => void;
  // The window is on screen: an entrance started earlier would run where nobody sees it.
  onShow?: () => void;
  animation?: "none" | "fade";
  hasToasts?: boolean;
  // The card or the bar they sit in; without one they keep to the window.
  toastArea?: ToastArea | null;
  testID?: string;
  children: React.ReactNode;
}

export function Presenter({
  isOpen,
  onRequestClose,
  onShow,
  animation = "none",
  hasToasts = false,
  toastArea = null,
  testID,
  children,
}: PresenterProps): React.ReactElement {
  const { present, isWindowOpen } = useOverlayHost();
  useDismissable(isOpen, onRequestClose);
  useEffect(() => {
    if (!isOpen || !hasToasts) return;
    return present();
  }, [isOpen, hasToasts, present]);
  return (
    <Modal
      // Hidden with its window: a Modal comes up again only after it was.
      visible={isOpen && isWindowOpen}
      transparent
      animationType={animation}
      onRequestClose={onRequestClose}
      onShow={onShow}
      statusBarTranslucent
      supportedOrientations={ORIENTATIONS}
      testID={testID}
    >
      {/* A Modal is its own iOS window, which the app's gesture root does not reach. */}
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        {children}
        {hasToasts ? <SheetToasts area={toastArea} /> : null}
      </GestureHandlerRootView>
    </Modal>
  );
}
