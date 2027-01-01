// A labeled button at the Mac's sizes. One `primary` per sheet or page: the one Return presses.

import clsx from "clsx";
import React from "react";
import { MacPressable } from "@/components/mac/MacPressable";
import { HStack } from "@/components/ui/HStack";
import { Icon, type IconProps } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";
import { MacControl } from "@/lib/mac/MacControl";
import type { MacMenuItem } from "@/lib/mac/types";
import { macButton, macIconBox } from "@/lib/design/tokens/components/mac";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface MacButtonProps {
  label: string;
  onPress?: () => void;
  // `link` is the accent text at the end of a status row or a notice.
  variant?: "primary" | "normal" | "link";
  size?: "md" | "lg";
  icon?: IconProps["icon"];
  isDestructive?: boolean;
  isDisabled?: boolean;
  isBusy?: boolean;
  isFullWidth?: boolean;
  // Opens on press instead of `onPress`.
  menu?: readonly MacMenuItem[];
  onItemPress?: (id: string) => void;
  // Also where a disabled button says why.
  tooltip?: string;
  testID?: string;
}

export function MacButton({
  label,
  onPress,
  variant = "normal",
  size = "md",
  icon,
  isDestructive = false,
  isDisabled = false,
  isBusy = false,
  isFullWidth = false,
  menu,
  onItemPress,
  tooltip,
  testID,
}: MacButtonProps): React.ReactElement {
  const colors = useThemeColors();
  // As on macOS, a main button that cannot be pressed has no accent.
  const isPrimary = variant === "primary" && !isDisabled;
  const isLink = variant === "link";
  const box = macButton[size];
  const isInert = isDisabled || isBusy;
  const face = (
    <MacPressable
      {...(onPress !== undefined ? { onPress } : {})}
      isDisabled={isInert}
      accessibilityLabel={label}
      accessibilityState={{ disabled: isInert, busy: isBusy }}
      {...(testID !== undefined ? { testID } : {})}
    >
      <HStack
        justify="center"
        className={clsx("rounded-full", isPrimary ? "bg-primary" : !isLink && "bg-fill-secondary")}
        style={{ height: box.height, paddingHorizontal: isLink ? 0 : box.padX, gap: macButton.gap }}
      >
        {isBusy ? <Spinner size={macIconBox.glyph} /> : null}
        {icon !== undefined && !isBusy ? (
          <Icon icon={icon} size={macIconBox.glyph} color={isPrimary ? colors.primaryForeground : colors.foreground} />
        ) : null}
        <Text
          variant={isLink && size === "md" ? "callout" : "body"}
          tone={isDestructive && !isPrimary ? "destructive" : isLink ? "accent" : "default"}
          numberOfLines={1}
          {...(isPrimary ? { style: { color: colors.primaryForeground } } : {})}
        >
          {label}
        </Text>
      </HStack>
    </MacPressable>
  );
  if (menu === undefined && tooltip === undefined) return face;
  return (
    <MacControl
      {...(menu !== undefined ? { menu, accessibilityLabel: label } : {})}
      {...(onItemPress !== undefined ? { onItemPress } : {})}
      {...(tooltip !== undefined ? { tooltip } : {})}
      isDisabled={isInert}
      style={isFullWidth ? { alignSelf: "stretch" } : { alignSelf: "flex-start" }}
    >
      {face}
    </MacControl>
  );
}
