// A wait that may end at once: the spinner shows only once it outlasts a fast open, so a quick one never flashes it.

import React, { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/Spinner";
import { iconSize, timingsNamed } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export function DeferredSpinner(): React.ReactElement | null {
  const colors = useThemeColors();
  const [isVisible, setIsVisible] = useState<boolean>(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), timingsNamed.routeSpinnerDefer);
    return (): void => clearTimeout(timer);
  }, []);
  return isVisible ? <Spinner size={iconSize.xl} color={colors.labelSecondary} /> : null;
}
