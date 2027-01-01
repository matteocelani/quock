// A table on the Mac: as wide as its columns, with rules between rows only, scrolling sideways when it is too wide.

import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import type { TableBlockProps } from "@/components/chat/markdown/TableBlock";
import { renderInline } from "@/components/chat/markdown/renderInline";
import { tableColumns } from "@/components/mac/thread/tableColumns";
import { Text } from "@/components/ui/Text";
import { withAlpha } from "@/lib/design/color";
import { componentLayout } from "@/lib/design/tokens";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { useReadingScale } from "@/lib/device/readingScale";
import { blockToPlainText } from "@/lib/markdown/toPlainText";
import type { InlineNode } from "@/lib/markdown/parseMarkdown";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { macWindow } from "@/lib/design/tokens/components/mac";

const CELL = componentLayout.markdownTable;
const STILL = { flexGrow: 0 } as const;

function lengthOf(cell: InlineNode[] | undefined): number {
  return cell === undefined ? 0 : blockToPlainText({ type: "paragraph", children: cell }).length;
}

// design: 20-conversation.mac.html#Mac · Conversation · markdown
export function MacTable({ headers, rows }: Pick<TableBlockProps, "headers" | "rows">): React.ReactElement {
  const colors = useThemeColors();
  const scale = useReadingScale();
  const [available, setAvailable] = useState<number>(0);
  const widths = tableColumns(
    headers.map((_head, column) => Math.max(...[headers, ...rows].map((row) => lengthOf(row[column])))),
    available,
    scale,
  );
  const total = widths.reduce((sum, width) => sum + width, macWindow.hairline * 2);
  const [isAtEnd, setIsAtEnd] = useState<boolean>(false);
  const isCut = available > 0 && total > available && !isAtEnd;
  const onScroll = ({ nativeEvent: at }: NativeSyntheticEvent<NativeScrollEvent>): void =>
    setIsAtEnd(at.contentOffset.x + at.layoutMeasurement.width >= at.contentSize.width - 1);
  const line = {
    borderColor: colors.separator,
    borderWidth: macWindow.hairline,
    borderRadius: CELL.radius,
    ...(available > 0 ? { width: Math.min(total, available) } : {}),
  };
  return (
    <View onLayout={(event): void => setAvailable(event.nativeEvent.layout.width)}>
      <View className="overflow-hidden" style={line}>
        {/* A scroll view grows by default, and inside a box that takes its height from it that never ends. */}
        <ScrollView horizontal style={STILL} onScroll={onScroll}>
          <View>
            {[headers, ...rows].map((row, index) => (
              <View
                key={index}
                className={index === 0 ? "flex-row bg-fill-quaternary" : "flex-row"}
                style={index === 0 ? null : { borderTopWidth: macWindow.hairline, borderTopColor: colors.separator }}
              >
                {row.map((cell, column) => (
                  <View key={column} style={{ width: widths[column], paddingHorizontal: CELL.padX, paddingVertical: CELL.padY }}>
                    <Text variant="body" weight={index === 0 ? "semibold" : undefined} style={{ lineHeight: macThread.table.lineHeight }}>
                      {cell.map(renderInline)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
        {/* A column cut at the frame reads as the last one: the fade says there are more, and goes at the end of them. */}
        {isCut ? (
          <LinearGradient
            pointerEvents="none"
            colors={[withAlpha(colors.background, 0), colors.background]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: CELL.fadeWidth }}
          />
        ) : null}
      </View>
    </View>
  );
}
