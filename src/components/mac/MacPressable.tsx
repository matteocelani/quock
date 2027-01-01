// A press the Mac way: no scale and no haptic, the control only gives way while it is held.

import React, { useState } from "react";
import { View } from "react-native";
import { Pressable, type PressableProps } from "@/components/ui/Pressable";
import { macButton } from "@/lib/design/tokens/components/mac";

export type MacPressableProps = Omit<PressableProps, "scale" | "hasHaptic" | "onPressIn" | "onPressOut">;

export const MacPressable = React.forwardRef<View, MacPressableProps>(function MacPressable(
  { children, ...rest },
  ref,
): React.ReactElement {
  const [isPressed, setIsPressed] = useState<boolean>(false);
  return (
    <Pressable
      {...rest}
      ref={ref}
      scale={1}
      onPressIn={(): void => setIsPressed(true)}
      onPressOut={(): void => setIsPressed(false)}
    >
      <View style={isPressed && rest.onPress !== undefined ? { opacity: macButton.pressed } : null}>{children}</View>
    </Pressable>
  );
});
