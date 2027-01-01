// The way to the picture before and after the open one, among those of its message. The arrow keys do the same.

import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import React from "react";
import { View } from "react-native";
import { IconButton } from "@/components/ui/IconButton";

export interface MacPhotoStepsProps {
  onStep: (step: 1 | -1) => void;
  // From the window's sides.
  margin: number;
}

export function MacPhotoSteps({ onStep, margin }: MacPhotoStepsProps): React.ReactElement {
  const button = (step: 1 | -1): React.ReactElement => (
    <IconButton
      variant="circle"
      size="lg"
      isOnMedia
      icon={step === -1 ? ChevronLeft : ChevronRight}
      iconSize="orb"
      onPress={(): void => onStep(step)}
      accessibilityLabel={step === -1 ? "Previous picture" : "Next picture"}
      testID={step === -1 ? "photo-previous" : "photo-next"}
    />
  );
  return (
    <View
      pointerEvents="box-none"
      className="absolute bottom-0 top-0 flex-row items-center justify-between"
      style={{ left: margin, right: margin }}
    >
      {button(-1)}
      {button(1)}
    </View>
  );
}
