// The design's avatar (.q-avatar): the account photo, or the initials on fill-secondary. The raised kind is the Settings
// profile disc: the card surface, a hairline and a soft lift, the initials at title-1.

import { Image, type ImageSource } from "expo-image";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import User from "lucide-react-native/icons/user";
import { ScaledText } from "@/components/ui/ScaledText";
import type { Size } from "@/components/ui/vocabulary";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, size as sizeTokens, strokeWidth } from "@/lib/design/tokens";
import { textScaleCap } from "@/lib/design/tokens/foundation";

// The frames set the initials at 0.39 of the diameter (14 on 36, 11 on 28), semibold.
const AVATAR_INITIALS_FONT_RATIO = 0.39;
const AVATAR_INITIALS_LINE_RATIO = 1.2;
const AVATAR_IMAGE_TRANSITION_MS = 120;
// With no name to draw (signed out), a person glyph at half the diameter.
const AVATAR_GLYPH_RATIO = 0.5;

export type AvatarSize = Extract<Size, "md" | "lg">;

const DIAMETERS: Record<AvatarSize, number> = { md: sizeTokens.avatarDefault, lg: sizeTokens.settingsAvatar };

export interface AvatarProps {
  /** Remote image URL. */
  uri?: string;
  /** Bundled local image (e.g. via `require()`). Takes priority over `uri`. */
  source?: ImageSource | number;
  name?: string;
  // md is the drawer's 36pt disc, lg the Settings profile's 88.
  size?: AvatarSize;
  isRaised?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}
// Take up to 2 uppercase initials so single-word names still produce a glyph.
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (
    parts[0].charAt(0).toUpperCase() +
    parts[parts.length - 1].charAt(0).toUpperCase()
  );
}

export function Avatar({
  uri,
  source,
  name,
  size: sizeTier = "md",
  isRaised = false,
  testID,
  accessibilityLabel,
}: AvatarProps): React.ReactElement {
  const colors = useThemeColors();
  const size = DIAMETERS[sizeTier];
  const initials = useMemo(() => (name !== undefined ? getInitials(name) : ""), [name]);
  const imageSource = source !== undefined ? source : uri !== undefined && uri.length > 0 ? { uri } : null;
  const fontSize = Math.round(size * AVATAR_INITIALS_FONT_RATIO);
  return (
    <View
      className={isRaised ? "items-center justify-center bg-card" : "items-center justify-center bg-fill-secondary"}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        ...(isRaised
          ? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator, boxShadow: boxShadow.profileAvatar }
          : null),
      }}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
    >
      {imageSource !== null ? (
        <Image
          source={imageSource}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          contentFit="cover"
          transition={AVATAR_IMAGE_TRANSITION_MS}
        />
      ) : initials === "" ? (
        <User size={Math.round(size * AVATAR_GLYPH_RATIO)} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
      ) : isRaised ? (
        <ScaledText className="font-sans font-semibold text-title-1 text-foreground" maxFontSizeMultiplier={textScaleCap.badge}>
          {initials}
        </ScaledText>
      ) : (
        // The initials stay inside the disc at every text size, as the disc itself does not grow.
        <ScaledText
          allowFontScaling={false}
          className="font-sans font-semibold text-foreground"
          style={{ fontSize, lineHeight: Math.round(fontSize * AVATAR_INITIALS_LINE_RATIO) }}
        >
          {initials}
        </ScaledText>
      )}
    </View>
  );
}
