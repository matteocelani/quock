// A markdown table: a header band over its rows in a rounded frame, scrolling sideways under a fade when it is too wide.

import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { ScrollView, StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from "react-native";
import { renderInline } from "@/components/chat/markdown/renderInline";
import { Text } from "@/components/ui/Text";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, nativeText } from "@/lib/design/tokens";
import type { InlineNode } from "@/lib/markdown/parseMarkdown";
import { useThemeColors } from "@/lib/theme/ThemeContext";

// A wide table gives each column a readable min width and scrolls sideways; one that already fits fills the width instead.
const TABLE_MIN_COLUMN_WIDTH = 112;

// Hairline rule between cells, matching the frame's 0.5pt separators.
function divider(color: string, edge: "left" | "top"): ViewStyle {
  return edge === "left"
    ? { borderLeftWidth: componentLayout.markdownTable.rule, borderLeftColor: color }
    : { borderTopWidth: componentLayout.markdownTable.rule, borderTopColor: color };
}

export interface TableBlockProps {
  headers: InlineNode[][];
  rows: InlineNode[][][];
  onLongPress?: () => void;
}
// Measures the row width: columns fill it when the table fits, else fall back to a min width and the whole table scrolls sideways so cells never crush to one glyph per line.
export function TableBlock({
  headers,
  rows,
  onLongPress,
}: TableBlockProps): React.ReactElement {
  const colors = useThemeColors();
  const [available, setAvailable] = React.useState(0);
  const columnCount = headers.length;
  const columnWidth =
    available > 0
      ? Math.max(TABLE_MIN_COLUMN_WIDTH, available / columnCount)
      : TABLE_MIN_COLUMN_WIDTH;
  const isScrollable = available > 0 && columnWidth * columnCount > available;
  const onLayout = (event: LayoutChangeEvent): void => {
    setAvailable(event.nativeEvent.layout.width);
  };
  const cell = componentLayout.markdownTable;
  return (
    <View style={{ marginBottom: nativeText.blockGap }} onLayout={onLayout}>
      {/* The rounded frame stays put at the column's width; the rows scroll sideways inside it, under a fade. */}
      <View
        className="overflow-hidden"
        style={{
          borderRadius: cell.radius,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.separator,
        }}
      >
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          {/* Header band uses the faint large-area fill (iOS quaternarySystemFill) so it reads as structure, not a control. An excerpt highlight sits on the unit behind it, so a tinted table shows the band slightly darker than its rows — the kit's structure wins over a uniform wash. */}
          <View className="flex-row bg-fill-quaternary">
            {headers.map((head, ci) => (
              <View
                key={ci}
                style={[{ width: columnWidth, paddingHorizontal: cell.padX, paddingVertical: cell.padY }, ci > 0 && divider(colors.separator, "left")]}
              >
                <Text
                  suppressHighlighting
                  onLongPress={onLongPress}
                  variant="subhead"
                  weight="semibold"
                >
                  {head.map(renderInline)}
                </Text>
              </View>
            ))}
          </View>
          {rows.map((row, ri) => (
            <View
              key={ri}
              className="flex-row"
              style={ri > 0 ? divider(colors.separator, "top") : undefined}
            >
              {row.map((body, ci) => (
                <View
                  key={ci}
                  style={[{ width: columnWidth, paddingHorizontal: cell.padX, paddingVertical: cell.padY }, ci > 0 && divider(colors.separator, "left")]}
                >
                  <Text
                    suppressHighlighting
                    onLongPress={onLongPress}
                    variant="subhead"
                  >
                    {body.map(renderInline)}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      {isScrollable ? (
        <View pointerEvents="none" className="absolute inset-y-0 right-0" style={{ width: cell.fadeWidth }}>
          <LinearGradient
            colors={[withAlpha(colors.background, 0), colors.background]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : null}
      </View>
    </View>
  );
}
