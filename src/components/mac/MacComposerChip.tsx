// A file waiting in the composer: a picture as itself, anything else by name. The remove button comes with the pointer,
// and is always there for VoiceOver through the context menu.

import { Image } from "expo-image";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import FileText from "lucide-react-native/icons/file-text";
import X from "lucide-react-native/icons/x";
import React from "react";
import { StyleSheet, View } from "react-native";
import { MacPressable } from "@/components/mac/MacPressable";
import { useMacHover } from "@/components/mac/useMacHover";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macComposer } from "@/lib/design/tokens/components/mac";
import { MacControl } from "@/lib/mac/MacControl";
import type { MacMenuItem } from "@/lib/mac/types";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { fileLabel, invalidReasonText } from "@/modules/chat/lib/attachmentLabel";
import type { UiAttachment } from "@/modules/chat/types";

const CHIP = macComposer.chips;
const REMOVE = macComposer.remove;
const MENU: readonly MacMenuItem[] = [{ id: "remove", title: "Remove" }];
const PICTURE_MENU: readonly MacMenuItem[] = [{ id: "open", title: "Quick Look" }, ...MENU];

export interface MacComposerChipProps {
  attachment: UiAttachment;
  onRemove: (id: string) => void;
  // A picture alone can be looked at larger.
  onOpen: (attachment: UiAttachment) => void;
}

// design: 10-window.mac.html#Mac · Home · attachments
export function MacComposerChip({ attachment, onRemove, onOpen }: MacComposerChipProps): React.ReactElement {
  const colors = useThemeColors();
  const [isHovered, onHoverChange] = useMacHover();
  const { filename, mimeType, sizeBytes, status, invalidReason, uri } = attachment;
  const isImage = attachment.mimeType?.startsWith("image/") === true;
  const isInvalid = status === "invalid";
  const label = fileLabel(filename, sizeBytes);
  const detail = isInvalid && invalidReason !== undefined ? invalidReasonText(invalidReason, filename, mimeType) : label.meta;
  const isPicture = isImage && !isInvalid;
  const remove = (): void => onRemove(attachment.id);
  const open = (): void => onOpen(attachment);
  return (
    <MacControl
      contextMenu={isPicture ? PICTURE_MENU : MENU}
      onItemPress={(item): void => (item === "open" ? open() : remove())}
      onHoverChange={onHoverChange}
      tooltip={filename}
    >
      {isPicture ? (
        <MacPressable onPress={open} accessibilityLabel={`${filename}, ${detail}`} testID={`composer-chip-${attachment.id}`}>
          <View className="overflow-hidden bg-fill-tertiary" style={{ width: CHIP.height, height: CHIP.height, borderRadius: CHIP.radius }}>
            <Image source={{ uri }} cachePolicy="memory" contentFit="cover" style={FULL} />
            {status === "preparing" ? (
              <View className="absolute inset-0 items-center justify-center">
                <Spinner size={CHIP.glyph} />
              </View>
            ) : null}
          </View>
        </MacPressable>
      ) : (
        <View accessible accessibilityLabel={`${filename}, ${detail}`} testID={`composer-chip-${attachment.id}`}>
          <HStack
            className="bg-fill-tertiary"
            style={{
              height: CHIP.height,
              paddingLeft: CHIP.padLeft,
              paddingRight: CHIP.padRight,
              borderRadius: CHIP.radius,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: isInvalid ? colors.destructive : "transparent",
              gap: CHIP.gap,
            }}
          >
            <Icon icon={isInvalid ? CircleAlert : FileText} size={CHIP.glyph} stroke="medium" tone={isInvalid ? "destructive" : "muted"} />
            <Stack style={{ gap: CHIP.textGap }}>
              <Text variant="callout" weight="medium" numberOfLines={1}>{label.title}</Text>
              <Text variant="subhead" tone={isInvalid ? "destructive" : "muted"} numberOfLines={1}>{detail}</Text>
            </Stack>
          </HStack>
        </View>
      )}
      {isHovered ? (
        <View className="absolute" style={{ top: REMOVE.offset, right: REMOVE.offset }}>
          <MacPressable onPress={remove} isIconAction accessibilityLabel={`Remove ${filename}`} testID={`composer-chip-remove-${attachment.id}`}>
            <View
              className="items-center justify-center rounded-full border-mac-composer bg-foreground"
              style={{ width: REMOVE.size, height: REMOVE.size, borderWidth: REMOVE.border }}
            >
              <Icon icon={X} size={REMOVE.glyph} stroke="strong" color={colors.macComposer} />
            </View>
          </MacPressable>
        </View>
      ) : null}
    </MacControl>
  );
}

const FULL = { width: "100%", height: "100%" } as const;
