// Presents an action sheet's cards: a bare sheet at the foot of the window, so a caller only says what it asks.

import React from "react";
import { View } from "react-native";
import { Sheet } from "@/components/layout/Sheet";
import { ActionSheet, type ActionSheetProps } from "@/components/patterns/ActionSheet";
import { componentLayout } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";

const A = componentLayout.actionSheet;

export interface ActionSheetPresenterProps extends ActionSheetProps {
  isOpen: boolean;
}

export function ActionSheetPresenter({ isOpen, ...sheet }: ActionSheetPresenterProps): React.ReactElement {
  const { insets, regions } = useDevice();
  const bottom = Math.max(insets.bottom, A.bottomInset);
  return (
    <Sheet isOpen={isOpen} onClose={sheet.onCancel} snapPoints={[]} layout="bare" isScrimBlurred={false}>
      <View
        // At accessibility sizes the choices can outgrow the display: they scroll under the status bar, Cancel stays put.
        style={{ marginHorizontal: A.sideInset, marginBottom: bottom, maxHeight: regions.sheet.height - insets.top - bottom }}
      >
        <ActionSheet {...sheet} />
      </View>
    </Sheet>
  );
}
