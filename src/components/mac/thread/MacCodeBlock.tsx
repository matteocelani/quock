// A code block on the Mac: the language on a muted plate, Copy while the pointer is on it, and lines that scroll
// sideways and select inside the block.

import React, { useCallback, useContext, useMemo } from "react";
import { ScrollView, View } from "react-native";
import Check from "lucide-react-native/icons/check";
import Copy from "lucide-react-native/icons/copy";
import type { CodeBlockProps } from "@/components/chat/markdown/CodeBlock";
import {
  DEEP_DIVE_ACTION_ID,
  selectionMenuItems,
  useSelectionActions,
  WEB_SEARCH_ACTION_ID,
} from "@/components/chat/SelectionActionsContext";
import { MacPressable } from "@/components/mac/MacPressable";
import { MacTurnContext } from "@/components/mac/thread/MacTurn";
import { useCopied } from "@/components/mac/thread/useCopied";
import { useMacHover } from "@/components/mac/useMacHover";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { grow, useReadingScale } from "@/lib/device/readingScale";
import { MacControl } from "@/lib/mac/MacControl";
import { buildCodePayload, codeSize } from "@/lib/markdown/codePayload";
import { highlightCode } from "@/lib/markdown/highlight";
import { NativeSelectableText } from "@/lib/native/NativeSelectableText";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const CODE = macThread.code;
const COPY_CODE = [{ id: "copyCode", title: "Copy Code" }] as const;
// Code holds no links and its height is counted, not measured.
const ignore = (): void => {};

// design: 20-conversation.mac.html#Mac · Conversation · markdown
export function MacCodeBlock({ lang, children, testID }: CodeBlockProps): React.ReactElement {
  const colors = useThemeColors();
  const scale = useReadingScale();
  const selection = useSelectionActions();
  const { isScreenReaderOn } = useContext(MacTurnContext);
  const [isHovered, onHoverChange] = useMacHover();
  const { isCopied, copy } = useCopied(children);
  const runs = useMemo(
    () => highlightCode(children, lang ?? "plain").map(({ text, kind }) => ({ text, color: colors.syntax[kind] })),
    [children, colors.syntax, lang],
  );
  const payload = useMemo(
    () =>
      buildCodePayload({
        runs,
        colors: { label: colors.foreground, secondary: colors.labelSecondary, link: colors.primary },
        actions: selection === null ? [] : selectionMenuItems(selection.canWebSearch, selection.isDisabled),
        emptyActions: COPY_CODE,
        scale,
      }),
    [colors.foreground, colors.labelSecondary, colors.primary, runs, scale, selection],
  );
  const handleMenuAction = useCallback(
    ({ nativeEvent: { id, text } }: { nativeEvent: { id: string; text: string } }): void => {
      if (text.length === 0) copy();
      else if (id === DEEP_DIVE_ACTION_ID) selection?.onDeepDive(text);
      else if (id === WEB_SEARCH_ACTION_ID) selection?.onWebSearch(text);
    },
    [copy, selection],
  );
  const pad = grow(CODE.pad, scale, macThread.boxGrowth);
  const isCopyShown = isHovered || isCopied || isScreenReaderOn;
  return (
    <MacControl contextMenu={COPY_CODE} onItemPress={copy} onHoverChange={onHoverChange}>
      <View className="overflow-hidden bg-muted" style={{ borderRadius: CODE.radius }} testID={testID}>
        <HStack justify="between" style={{ height: grow(CODE.headHeight, scale, macThread.boxGrowth), paddingHorizontal: pad }}>
          <Text variant="subhead" tone="muted">
            {lang ?? "text"}
          </Text>
          <View style={isCopyShown ? null : { opacity: macThread.actions.hidden }}>
            <MacPressable onPress={copy} accessibilityLabel={isCopied ? "Copied" : "Copy code"} testID="code-copy">
              <HStack style={{ gap: CODE.copyGap }}>
                <Icon icon={isCopied ? Check : Copy} size={CODE.copyGlyph} />
                <Text variant="subhead">{isCopied ? "Copied" : "Copy"}</Text>
              </HStack>
            </MacPressable>
          </View>
        </HStack>
        <ScrollView horizontal contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: pad }}>
          {NativeSelectableText === null ? (
            <Text isMonospaced variant="callout" style={{ lineHeight: CODE.lineHeight }}>
              {runs.map((run, index) => (
                <Text key={index} style={{ color: run.color }}>
                  {run.text}
                </Text>
              ))}
            </Text>
          ) : (
            <NativeSelectableText
              payload={payload}
              style={codeSize(children, scale)}
              onMenuAction={handleMenuAction}
              onLinkPress={ignore}
              onLinkShare={ignore}
              onContentSize={ignore}
            />
          )}
        </ScrollView>
      </View>
    </MacControl>
  );
}
