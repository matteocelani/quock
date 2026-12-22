// One attachment: a photo tile or a file row; in the composer it carries remove, a red border and a reason when bad,
// a ring while a photo is prepared. Sent, it is the plain smaller tile and a photo opens the viewer.

import { Image } from "expo-image";
import React, { useEffect, useMemo } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import FileText from "lucide-react-native/icons/file-text";
import FileX from "lucide-react-native/icons/file-x";
import X from "lucide-react-native/icons/x";
import { AttachmentRing } from "@/components/chat/AttachmentRing";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Tag } from "@/components/ui/Tag";
import { Text, type TextCap } from "@/components/ui/Text";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout, motion, size, timings } from "@/lib/design/tokens";
import { baseAnimationDurationMs, surfaceSpring } from "@/lib/design/motion";
import { ATTACHMENT_CHIP_SLIDE_DISTANCE } from "@/modules/chat/constants";
import { fileLabel } from "@/modules/chat/lib/attachmentLabel";
import type { PdfTrim } from "@/modules/chat/lib/pdfTrim";
import { useLayoutMetrics } from "@/lib/device/DeviceProvider";

const STRIP = componentLayout.attachStrip;
const FILE = STRIP.fileRow;
const THUMB_DECODE_SCALE = 2;
// The badge's ring is a 1.5pt halo in the surface colour, so it reads against whatever the tile sits on.
const BADGE_HALO = 1.5;

export interface AttachmentChipProps {
  filename: string;
  uri?: string;
  isImage?: boolean;
  invalid?: boolean;
  // The one short reason under a bad item, one string per line; only the composer strip passes it.
  reasonLines?: string[];
  // A type Quock can't read: its file glyph is crossed out (a file that is only too large keeps the plain one).
  isUnreadable?: boolean;
  sizeBytes?: number;
  // A photo still being read and shrunk: the ring replaces the x, and tapping it calls onCancel.
  isPreparing?: boolean;
  progress?: number;
  onRemove?: () => void;
  onCancel?: () => void;
  // A sent photo, tapped: the viewer opens.
  onOpen?: () => void;
  // A scan read only up to the page cap keeps a lasting tag on its tile.
  trim?: PdfTrim | null;
  // A sent document whose text was cut to fit the request keeps a lasting "Trimmed" tag beside its size.
  isTextTrimmed?: boolean;
}

interface AlertBadgeProps {
  haloColor: string;
}

interface RemoveButtonProps {
  onPress: () => void;
}

interface TrimTagProps {
  trim: PdfTrim;
}

function AlertBadge({ haloColor }: AlertBadgeProps): React.ReactElement {
  const colors = useThemeColors();
  const size = STRIP.badge;
  return (
    <View
      className="items-center justify-center rounded-full"
      style={{ width: size + BADGE_HALO * 2, height: size + BADGE_HALO * 2, backgroundColor: haloColor }}
    >
      <View
        className="items-center justify-center rounded-full"
        style={{ width: size, height: size, backgroundColor: colors.destructive }}
      >
        <Text variant="footnote" cap="badge" style={{ color: colors.destructiveForeground, fontWeight: "800" }}>
          !
        </Text>
      </View>
    </View>
  );
}

function RemoveButton({ onPress }: RemoveButtonProps): React.ReactElement {
  const { resolved } = useTheme();
  // The remove x has no blur of its own: eight of them in a strip would be eight live blurs for a 28pt dot.
  return (
    <Pressable
      onPress={onPress}
      hitSlop={(STRIP.removeHit - STRIP.removeSize) / 2}
      scale={motion.scalePressXTight}
      accessibilityLabel="Remove attachment"
      className="items-center justify-center rounded-full"
      style={{
        width: STRIP.removeSize,
        height: STRIP.removeSize,
        backgroundColor: componentLayout.glassOrb.tint[resolved].regular,
        boxShadow: boxShadow.attachRemove,
      }}
    >
      <Icon icon={X} size="sm" stroke="strong" />
    </Pressable>
  );
}

function TrimTag({ trim }: TrimTagProps): React.ReactElement {
  return (
    <HStack gap={STRIP.metaGap} isWrapping>
      <Tag variant="outline" label={`First ${trim.readPages} pages`} />
      <Text variant="caption1" tone="muted">{`of ${trim.pageCount}`}</Text>
    </HStack>
  );
}

// design: 10-home.html#Home · attachment invalid
// design: 10-home.html#Home · unsupported file
export function AttachmentChip({
  filename,
  uri,
  isImage,
  invalid,
  reasonLines,
  isUnreadable = false,
  sizeBytes,
  isPreparing = false,
  progress,
  onRemove,
  onCancel,
  onOpen,
  trim,
  isTextTrimmed = false,
}: AttachmentChipProps): React.ReactElement {
  const colors = useThemeColors();
  const { bubbleMax } = useLayoutMetrics();
  const isImageChip = isImage ?? (uri !== undefined && uri.length > 0);
  const showThumb = isImageChip && uri !== undefined && uri.length > 0;
  const isInvalid = invalid === true;
  const isSent = onRemove === undefined && onCancel === undefined;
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
  const borderStyle = isInvalid ? { borderWidth: STRIP.invalidBorder, borderColor: colors.destructive } : null;
  // In the composer strip the text stops where the composer's toggles do, so the strip fits under the header at AX sizes;
  // a sent chip scales with the reply around it.
  const stripCap: { cap?: TextCap } = isSent ? {} : { cap: "control" };
  const reason =
    isInvalid && reasonLines !== undefined && reasonLines.length > 0 ? (
      <View className="items-center">
        {reasonLines.map((line) => (
          <Text key={line} variant="caption1" className="text-center" cap="control">
            {line}
          </Text>
        ))}
      </View>
    ) : null;
  if (showThumb) {
    const body = (
      <View
        className="overflow-hidden"
        style={[{ width: tile, height: tile, borderRadius: tileRadius, backgroundColor: colors.fillSecondary }, borderStyle]}
      >
        <Image source={imageSource} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={timings.fast} />
        {isPreparing ? (
          <View className="absolute inset-0 items-center justify-center" style={{ backgroundColor: colors.scrim }}>
            <Pressable
              onPress={onCancel}
              isDisabled={onCancel === undefined}
              accessibilityLabel="Cancel preparing photo"
              scale={motion.scalePressXTight}
              hitSlop={(size.hitTargetMin - STRIP.ringSize) / 2}
            >
              <AttachmentRing {...(progress !== undefined ? { progress } : {})} />
            </Pressable>
          </View>
        ) : null}
        {isInvalid ? (
          <View className="absolute" style={{ left: STRIP.badgeInset - BADGE_HALO, bottom: STRIP.badgeInset - BADGE_HALO }}>
            <AlertBadge haloColor={colors.card} />
          </View>
        ) : null}
        {onRemove !== undefined && !isPreparing ? (
          <View className="absolute" style={{ top: STRIP.removeInset, right: STRIP.removeInset }}>
            <RemoveButton onPress={onRemove} />
          </View>
        ) : null}
      </View>
    );
    return (
      <Animated.View
        className="items-center"
        style={[{ width: isInvalid && !isSent ? STRIP.invalidPhotoWidth : tile, gap: STRIP.reasonGap }, animatedStyle]}
      >
        {onOpen !== undefined ? (
          <Pressable onPress={onOpen} hasHaptic={false} accessibilityLabel={`Open ${filename}`}>
            {body}
          </Pressable>
        ) : (
          body
        )}
        {reason}
      </Animated.View>
    );
  }
  // The composer names a file without its extension (the meta line carries it); the sent tile keeps the full name.
  const label = fileLabel(filename, sizeBytes ?? 0);
  const FileIcon = isInvalid && isUnreadable ? FileX : FileText;
  return (
    <Animated.View className="items-center" style={[{ gap: STRIP.reasonGap }, animatedStyle]}>
      <HStack
        gap={FILE.gap}
        className="bg-fill-tertiary"
        style={[
          // The row's height is a floor: at accessibility sizes its two lines push it taller instead of being clipped.
          // A sent row never outgrows the bubble it sits over: a long name, or a large text size, middle-truncates instead.
          isSent
            ? { minHeight: tile, maxWidth: bubbleMax, paddingVertical: FILE.padY, paddingLeft: FILE.sentPadLeft, paddingRight: FILE.sentPadRight, borderRadius: tileRadius }
            : { width: STRIP.fileRowWidth, minHeight: tile, paddingVertical: FILE.padY, paddingLeft: FILE.padLeft, paddingRight: FILE.padRight, borderRadius: tileRadius },
          borderStyle,
        ]}
      >
        <View
          className="items-center justify-center bg-card"
          style={{ width: STRIP.fileIconBox, height: STRIP.fileIconBox, borderRadius: FILE.iconRadius, boxShadow: boxShadow.fileTile }}
        >
          <FileIcon size={FILE.glyph} color={colors.labelSecondary} strokeWidth={FILE.glyphStroke} />
          {isInvalid ? (
            <View className="absolute" style={{ right: -STRIP.badgeInset - BADGE_HALO, bottom: -STRIP.badgeInset - BADGE_HALO }}>
              <AlertBadge haloColor={colors.fillTertiary} />
            </View>
          ) : null}
        </View>
        <View className={isSent ? "flex-shrink" : "flex-1"} style={{ gap: isSent ? FILE.sentTextGap : FILE.textGap }}>
          <Text variant="footnote" weight="semibold" numberOfLines={1} ellipsizeMode="middle" {...stripCap}>
            {isSent ? filename : label.title}
          </Text>
          {trim !== undefined && trim !== null ? (
            <TrimTag trim={trim} />
          ) : label.meta !== "" || isTextTrimmed ? (
            <HStack gap={STRIP.metaGap} isWrapping>
              {label.meta !== "" ? (
                <Text variant="caption1" tone="muted" numberOfLines={1} {...stripCap}>
                  {label.meta}
                </Text>
              ) : null}
              {isTextTrimmed ? <Tag variant="outline" label="Trimmed" /> : null}
            </HStack>
          ) : null}
        </View>
        {onRemove !== undefined ? <RemoveButton onPress={onRemove} /> : null}
      </HStack>
      {reason}
    </Animated.View>
  );
}
