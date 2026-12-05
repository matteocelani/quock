// The design's tile (.q-tile): a rounded square on the card surface with a 1pt stroke and a soft lift, holding the bear or a
// state's icon. On a raised layer (drawer, sheet) it takes the raised card, as the frames step it up in Dark. The fill
// variant is a screen state's quiet tile: flat on the tertiary fill, no stroke, no lift.

import React from "react";
import { View } from "react-native";
import QuockSvg from "@/assets/icons/Quock.svg";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout } from "@/lib/design/tokens";

export type TileSize = "lg" | "md" | "sm";
export type TileVariant = "card" | "fill";

export interface TileProps {
  size?: TileSize;
  variant?: TileVariant;
  // On a sheet or the drawer rather than the page.
  isRaised?: boolean;
  // Some frames set the tile flat, inside a card that already lifts.
  hasShadow?: boolean;
  children: React.ReactNode;
  testID?: string;
}

export function Tile({
  size = "lg",
  variant = "card",
  isRaised = false,
  hasShadow = true,
  children,
  testID,
}: TileProps): React.ReactElement {
  const colors = useThemeColors();
  const tile = componentLayout.tile[size];
  if (variant === "fill") {
    return (
      <View
        className="items-center justify-center bg-fill-tertiary"
        style={{ width: tile.size, height: tile.size, borderRadius: tile.radius }}
        testID={testID}
      >
        {children}
      </View>
    );
  }
  return (
    <View
      className={isRaised ? "items-center justify-center bg-surface-raised-card" : "items-center justify-center bg-card"}
      style={{
        width: tile.size,
        height: tile.size,
        borderRadius: tile.radius,
        borderWidth: componentLayout.listSection.stroke,
        borderColor: colors.separator,
        ...(hasShadow ? { boxShadow: boxShadow.stateTile } : null),
      }}
      testID={testID}
    >
      {children}
    </View>
  );
}

// The bear in its tile: Welcome, Consent, Home's empty state and About.
interface BearTileProps {
  size?: Exclude<TileSize, "md">;
  hasShadow?: boolean;
  // Left out where the bear is decoration beside a greeting that already speaks.
  accessibilityLabel?: string;
}
export function BearTile({ size = "lg", hasShadow = true, accessibilityLabel }: BearTileProps): React.ReactElement {
  const colors = useThemeColors();
  const bear = componentLayout.tile[size].bear;
  return (
    <Tile size={size} hasShadow={hasShadow}>
      <QuockSvg width={bear} height={bear} color={colors.foreground} accessibilityLabel={accessibilityLabel} />
    </Tile>
  );
}
