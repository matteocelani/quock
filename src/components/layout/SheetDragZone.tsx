import React from "react";
import { View } from "react-native";
import { GestureDetector, type PanGesture } from "react-native-gesture-handler";

// The pan that drags the sheet down, handed to a head drawn without a grabber.
export const SheetPanContext = React.createContext<PanGesture | null>(null);

export interface SheetDragZoneProps {
  children: React.ReactNode;
}

export function SheetDragZone({ children }: SheetDragZoneProps): React.ReactElement {
  const pan = React.useContext(SheetPanContext);
  if (!pan) return <>{children}</>;
  return (
    <GestureDetector gesture={pan}>
      <View>{children}</View>
    </GestureDetector>
  );
}
