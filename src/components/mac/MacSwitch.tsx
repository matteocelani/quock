import clsx from "clsx";
import React from "react";
import { View } from "react-native";
import { MacPressable } from "@/components/mac/MacPressable";
import { macSwitch } from "@/lib/design/tokens/components/mac";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface MacSwitchProps {
  isOn: boolean;
  onValueChange: (isOn: boolean) => void;
  isDisabled?: boolean;
  accessibilityLabel: string;
  testID?: string;
}

// The Mac's small switch: 38 by 22, with a knob wider than it is tall.
export function MacSwitch({
  isOn,
  onValueChange,
  isDisabled = false,
  accessibilityLabel,
  testID,
}: MacSwitchProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <MacPressable
      onPress={(): void => onValueChange(!isOn)}
      isDisabled={isDisabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn, disabled: isDisabled }}
      accessibilityLabel={accessibilityLabel}
      {...(testID !== undefined ? { testID } : {})}
    >
      <View
        className={clsx("rounded-full", isOn ? "items-end" : "items-start")}
        style={{
          width: macSwitch.width,
          height: macSwitch.height,
          padding: macSwitch.pad,
          backgroundColor: isOn ? colors.toggleOn : colors.fillSecondary,
        }}
      >
        <View
          className="rounded-full"
          style={{ width: macSwitch.knobWidth, height: macSwitch.knobHeight, backgroundColor: colors.thumbFill }}
        />
      </View>
    </MacPressable>
  );
}
