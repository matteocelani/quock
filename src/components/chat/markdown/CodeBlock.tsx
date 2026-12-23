// Fenced code block — header (lang + copy) over a horizontally-scrollable mono body.

import clsx from "clsx";
import * as Clipboard from "expo-clipboard";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { LinearGradient } from "expo-linear-gradient";
import { ScrollView, StyleSheet, View } from "react-native";
import Check from "lucide-react-native/icons/check";
import Copy from "lucide-react-native/icons/copy";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, timingsNamed } from "@/lib/design/tokens";
import { highlightCode } from "@/lib/markdown/highlight";
import { copyFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";

const CODE = componentLayout.codeBlock;

export interface CodeBlockProps {
  lang?: string;
  children: string;
  className?: string;
  testID?: string;
}

export function CodeBlock({
  lang,
  children,
  className,
  testID,
}: CodeBlockProps): React.ReactElement {
  const colors = useThemeColors();
  const toast = useToast();
  // The glyph grows with the label beside it, as the AX3 frame draws it.
  const { fontScale, isLarge: isLargeText } = useTextScale();
  const copyIcon = CODE.copyIcon * fontScale;
  const [didCopy, setDidCopy] = useState<boolean>(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);
  // Highlighter runs once per content/lang pair; renderer reuses the same segments while only Copy state changes.
  const segments = useMemo(
    () => highlightCode(children, lang ?? "plain"),
    [children, lang],
  );
  const handleCopy = useCallback(async function copy(): Promise<void> {
    try {
      await Clipboard.setStringAsync(children);
      setDidCopy(true);
      if (resetTimerRef.current !== null) {
        clearTimeout(resetTimerRef.current);
      }
      resetTimerRef.current = setTimeout(() => {
        setDidCopy(false);
        resetTimerRef.current = null;
      }, timingsNamed.copyFeedback);
    } catch (err: unknown) {
      console.warn("CodeBlock: clipboard write failed", err);
      toast(copyFailedToast((): void => { void copy(); }));
    }
  }, [children, toast]);
  return (
    <View
      testID={testID}
      style={{ borderRadius: CODE.radius, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }}
      className={clsx("bg-card overflow-hidden", className)}
    >
      <View
        className="flex-row items-center justify-between"
        style={{
          paddingLeft: isLargeText ? CODE.ax.headPadLeft : CODE.headPadLeft,
          paddingRight: isLargeText ? CODE.ax.headPadRight : CODE.headPadRight,
          paddingVertical: isLargeText ? CODE.ax.headPadY : CODE.headPadY,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.separator,
        }}
      >
        <Text variant="footnote" tone="muted">
          {lang ?? "text"}
        </Text>
        <Pressable
          onPress={() => {
            void handleCopy();
          }}
          accessibilityLabel={didCopy ? "Copied" : "Copy code"}
          // Copy actions feel best without a heavy haptic — the action is ambient.
          hasHaptic={false}
        >
          {/* A floor, not a fixed height: at accessibility sizes the label grows past 24pt and must not be clipped. */}
          <HStack style={{ minHeight: CODE.copyHeight, gap: CODE.copyGap }}>
            {didCopy ? (
              <Icon icon={Check} size={copyIcon} stroke="medium" tone="muted" />
            ) : (
              <Icon icon={Copy} size={copyIcon} stroke="medium" tone="muted" />
            )}
            <Text variant="footnote" weight="medium" tone="muted">{didCopy ? "Copied" : "Copy"}</Text>
          </HStack>
        </Pressable>
      </View>
      <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: isLargeText ? CODE.ax.bodyPadX : CODE.bodyPadX, paddingVertical: CODE.bodyPadY }}
      >
        {/* Code does not follow Dynamic Type past AX3's 22pt: wider lines would only scroll further sideways. */}
        <Text
          variant="code"
          cap={isLargeText ? "fixed" : undefined}
          style={isLargeText ? { fontSize: CODE.ax.fontSize, lineHeight: CODE.ax.lineHeight } : { lineHeight: CODE.lineHeight }}
        >
          {segments.map((segment, index) => (
            <Text key={index} style={{ color: colors.syntax[segment.kind] }}>
              {segment.text}
            </Text>
          ))}
        </Text>
      </ScrollView>
      {/* Lines run on sideways under a fade into the card, so a cut line reads as "scroll", not as the end. */}
      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(colors.card, 0), colors.card]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: CODE.fadeWidth }}
      />
      </View>
    </View>
  );
}
