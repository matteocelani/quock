// A chat that is still being read: only a spinner, and only once the wait outlasts a fast open.

import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Spinner } from "@/components/ui/Spinner";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { iconSize, timingsNamed } from "@/lib/design/tokens";

export interface ChatLoadingProps {
  // Skips the wait, for a preview that must show the spinner.
  isImmediate?: boolean;
}

// design: 70-system.html#System · chat loading
export function ChatLoading({ isImmediate = false }: ChatLoadingProps): React.ReactElement {
  const colors = useThemeColors();
  const [isVisible, setIsVisible] = useState<boolean>(isImmediate);
  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), timingsNamed.routeSpinnerDefer);
    return (): void => clearTimeout(timer);
  }, []);
  return (
    <View className="absolute inset-0 items-center justify-center" testID="chat-loading">
      {isVisible ? <Spinner size={iconSize.xl} color={colors.labelSecondary} /> : null}
    </View>
  );
}
