// Presents an action sheet's cards: a bare sheet at the foot of the window, so a caller only says what it asks.

import React from "react";
import { Sheet } from "@/components/layout/Sheet";
import { ActionSheet, type ActionSheetProps } from "@/components/patterns/ActionSheet";

export interface ActionSheetPresenterProps extends ActionSheetProps {
  isOpen: boolean;
}

export function ActionSheetPresenter({ isOpen, ...sheet }: ActionSheetPresenterProps): React.ReactElement {
  return (
    <Sheet isOpen={isOpen} onClose={sheet.onCancel} snapPoints={[]} layout="bare" isScrimBlurred={false}>
      <ActionSheet {...sheet} />
    </Sheet>
  );
}
