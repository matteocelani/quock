// One attachment: a photo tile or a file row. In the composer strip it carries a remove x and, when bad, a red border, an alert badge and one reason; in a sent message it is the plain, smaller tile.

import { Image } from "expo-image";
import React, { useEffect, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import FileText from "lucide-react-native/icons/file-text";
import X from "lucide-react-native/icons/x";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, motion, strokeWidth } from "@/lib/design/tokens";
import { baseAnimationDurationMs, surfaceSpring } from "@/lib/design/motion";
import { ATTACHMENT_CHIP_SLIDE_DISTANCE } from "@/modules/chat/constants";
import { fileLabel } from "@/modules/chat/lib/attachmentLabel";

const STRIP = componentLayout.attachStrip;
const FILE_ROW_WIDTH = 200;
const FILE_ICON_BOX = 40;
const THUMB_DECODE_SCALE = 2;
const REMOVE_HIT_SLOP = 8;
// A bad photo's reason wraps to two lines, so its column is a little wider than the tile.
const REASON_EXTRA_WIDTH = 12;

export interface AttachmentChipProps {
  filename: string;
  uri?: string;
  isImage?: boolean;
  invalid?: boolean;
  // The one short line under a bad item; only the composer strip passes it.
  reason?: string;
  sizeBytes?: number;
  onRemove?: () => void;
}

export function AttachmentChip({
  filename,
  uri,
  isImage,
  invalid,
  reason,
  sizeBytes,
  onRemove,
}: AttachmentChipProps): React.ReactElement {
  const colors = useThemeColors();
  const isImageChip = isImage ?? (uri !== undefined && uri.length > 0);
  const showThumb = isImageChip && uri !== undefined && uri.length > 0;
  const isInvalid = invalid === true;
  const isSent = onRemove === undefined;
  // Only composer chips slide in: sent-message chips live in a recycled FlashList row and would shimmer on every scroll-back.
  const translate = useSharedValue(isSent ? 0 : ATTACHMENT_CHIP_SLIDE_DISTANCE);
  const opacity = useSharedValue(isSent ? 1 : 0);
  useEffect(() => {
    if (isSent) return;
    translate.value = withSpring(0, surfaceSpring);
    opacity.value = withTiming(1, { duration: baseAnimationDurationMs });
  }, [isSent, translate, opacity]);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translate.value }],
  }));
  const tile = isSent ? STRIP.sentTile : STRIP.tile;
  const tileRadius = isSent ? STRIP.sentRadius : STRIP.tileRadius;
  // A stable source keeps expo-image from re-decoding on every render; the size is a decode hint, the upload source stays the original.
  const imageSource = useMemo(
    () => ({ uri, width: tile * THUMB_DECODE_SCALE, height: tile * THUMB_DECODE_SCALE }),
    [uri, tile],
  );
  const borderStyle = isInvalid ? { borderWidth: 2, borderColor: colors.destructive } : null;
  const removeButton =
    onRemove !== undefined ? (
      <Pressable
        onPress={onRemove}
        hitSlop={REMOVE_HIT_SLOP}
        scale={motion.scalePressXTight}
        accessibilityLabel="Remove attachment"
        className="items-center justify-center rounded-full bg-surface-raised-card"
        style={{ width: STRIP.removeSize, height: STRIP.removeSize }}
      >
        <X size={iconSize["2xs"]} color={colors.foreground} strokeWidth={strokeWidth.heavy} />
      </Pressable>
    ) : null;
  const alertBadge = isInvalid ? (
    <View
      className="items-center justify-center rounded-full"
      style={{
        width: STRIP.badge,
        height: STRIP.badge,
        backgroundColor: colors.destructive,
        borderWidth: 1.5,
        borderColor: colors.card,
      }}
    >
      <Text className="font-sans font-bold text-destructive-foreground" style={{ fontSize: 12, lineHeight: 14 }}>
        !
      </Text>
    </View>
  ) : null;
  const reasonLine =
    isInvalid && reason !== undefined ? (
      <Text className="font-sans text-caption-1 text-foreground text-center" numberOfLines={2}>
        {reason}
      </Text>
    ) : null;
  if (showThumb) {
    return (
      <Animated.View
        style={[{ width: isInvalid && !isSent ? tile + REASON_EXTRA_WIDTH : tile, alignItems: "center", gap: 5 }, animatedStyle]}
      >
        <View
          className="overflow-hidden bg-fill-secondary"
          style={[{ width: tile, height: tile, borderRadius: tileRadius }, borderStyle]}
        >
          <Image source={imageSource} style={{ width: tile, height: tile }} contentFit="cover" transition={120} />
          {alertBadge !== null ? (
            <View className="absolute" style={{ left: 3, bottom: 3 }}>
              {alertBadge}
            </View>
          ) : null}
          {removeButton !== null ? (
            <View className="absolute" style={{ top: STRIP.removeInset, right: STRIP.removeInset }}>
              {removeButton}
            </View>
          ) : null}
        </View>
        {reasonLine}
      </Animated.View>
    );
  }
  const label = fileLabel(filename, sizeBytes ?? 0);
  return (
    <Animated.View style={[{ alignItems: "center", gap: 5 }, animatedStyle]}>
      <View
        className="flex-row items-center bg-fill-tertiary"
        style={[
          isSent
            ? { height: tile, paddingLeft: 10, paddingRight: 14, gap: 10, borderRadius: tileRadius }
            : { width: FILE_ROW_WIDTH, height: tile, paddingLeft: 12, paddingRight: 8, gap: 10, borderRadius: tileRadius },
          borderStyle,
        ]}
      >
        <View
          className="items-center justify-center bg-card"
          style={{
            width: FILE_ICON_BOX,
            height: FILE_ICON_BOX,
            borderRadius: 10,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          <FileText size={iconSize.lg} color={colors.labelSecondary} strokeWidth={strokeWidth.regular} />
          {alertBadge !== null ? (
            <View className="absolute" style={{ right: -5, bottom: -5 }}>
              {alertBadge}
            </View>
          ) : null}
        </View>
        <View className="flex-shrink" style={{ gap: 1, maxWidth: FILE_ROW_WIDTH }}>
          <Text className="font-sans font-semibold text-footnote text-foreground" numberOfLines={1} ellipsizeMode="middle">
            {label.title}
          </Text>
          {label.meta !== "" ? (
            <Text className="font-sans text-caption-1 text-label-secondary" numberOfLines={1}>
              {label.meta}
            </Text>
          ) : null}
        </View>
        {removeButton !== null ? <View className="flex-1 items-end">{removeButton}</View> : null}
      </View>
      {reasonLine}
    </Animated.View>
  );
}
