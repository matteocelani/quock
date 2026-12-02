// The strip of attachments floating above the composer, always the composer's width. It scrolls sideways when the
// items outgrow it, and carries the one line that speaks for the whole pile (too large together).

import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import { AttachmentChip } from "@/components/chat/AttachmentChip";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout, iconSize } from "@/lib/design/tokens";
import { invalidReasonLines, TOTAL_TOO_LARGE_TEXT } from "@/modules/chat/lib/attachmentLabel";
import type { UiAttachment } from "@/modules/chat/types";

const STRIP = componentLayout.attachStrip;

export interface AttachmentStripProps {
  attachments: UiAttachment[];
  isTotalTooLarge: boolean;
  onRemove: (id: string) => void;
}

export function AttachmentStrip({ attachments, isTotalTooLarge, onRemove }: AttachmentStripProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="bg-card self-center"
      style={{
        width: "100%",
        maxWidth: STRIP.maxWidth,
        paddingHorizontal: STRIP.pad,
        paddingTop: STRIP.pad,
        paddingBottom: isTotalTooLarge ? 10 : STRIP.pad,
        gap: STRIP.gap,
        borderRadius: STRIP.radius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        boxShadow: boxShadow.attachStrip,
      }}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: STRIP.gap, alignItems: "flex-start" }}>
        {attachments.map((a) => {
          const isImage = a.mimeType?.startsWith("image/") === true;
          return (
            <AttachmentChip
              key={a.id}
              filename={a.filename}
              isImage={isImage}
              uri={a.uri}
              sizeBytes={a.sizeBytes}
              invalid={a.status === "invalid"}
              isUnreadable={a.invalidReason === "unsupported_type"}
              isPreparing={a.status === "preparing"}
              {...(a.progress !== undefined ? { progress: a.progress } : {})}
              {...(a.invalidReason !== undefined ? { reasonLines: invalidReasonLines(a.invalidReason, a.filename, isImage) } : {})}
              onRemove={() => onRemove(a.id)}
              onCancel={() => onRemove(a.id)}
            />
          );
        })}
      </ScrollView>
      {isTotalTooLarge ? (
        <View className="flex-row items-center" style={{ gap: 6, paddingLeft: 4 }}>
          <CircleAlert size={iconSize.sm + 1} color={colors.destructive} strokeWidth={2.2} />
          <Text className="flex-1 font-sans font-medium text-caption-1 text-foreground">{TOTAL_TOO_LARGE_TEXT}</Text>
        </View>
      ) : null}
    </View>
  );
}
