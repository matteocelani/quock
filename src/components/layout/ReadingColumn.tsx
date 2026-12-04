// The reading column: thread, composer, banner and empty state share its width, centred in the pane, so their edges agree.

import React from "react";
import { View } from "react-native";
import { useDevice } from "@/lib/device/DeviceProvider";

interface ReadingColumnProps {
  children: React.ReactNode;
}

export const ReadingColumn = React.memo(function ReadingColumn({
  children,
}: ReadingColumnProps): React.ReactElement {
  const { column } = useDevice();
  // The width already holds the device margins; max-w-full keeps it inside a parent narrower than the pane.
  return (
    <View className="max-w-full self-center" style={{ width: column.width }}>
      {children}
    </View>
  );
});
