// Every page a web-search reply read, in reading order. A row opens the page in Safari View; a long press shares its link.

import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import { ScrollView, Share, StyleSheet, Text, View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import X from "lucide-react-native/icons/x";
import { Pressable } from "@/components/ui/Pressable";
import { Sheet } from "@/components/ui/Sheet";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, strokeWidth } from "@/lib/design/tokens";
import type { DbMessageSource } from "@/lib/db/types";
import { SOURCES_SHEET_SNAP } from "@/modules/chat/constants";
import { domainOf } from "@/modules/chat/lib/sources";

const CARD_RADIUS = 22;
const ROW_MIN_HEIGHT = 52;
const LOGO_SIZE = 36;
const LOGO_RADIUS = 11;
const LOGO_ICON = 18;
const LIST_PAD_BOTTOM = 34;
// Design .q-sheet-head: 11 under the grabber zone, a 36pt row with a 32pt × disc, 14 above the card.
const HEAD = { top: 11, minHeight: 36, close: 32, closeIcon: 17, gap: 14 } as const;

export interface SourcesSheetProps {
  visible: boolean;
  sources: readonly DbMessageSource[];
  onClose: () => void;
}

interface SourceRowProps {
  source: DbMessageSource;
  isFirst: boolean;
}

function SourceRow({ source, isFirst }: SourceRowProps): React.ReactElement {
  const colors = useThemeColors();
  const open = useCallback((): void => {
    WebBrowser.openBrowserAsync(source.url).catch((err: unknown) => {
      console.warn("SourcesSheet: could not open the page", err);
    });
  }, [source.url]);
  const share = useCallback((): void => {
    Share.share({ message: source.url, url: source.url }).catch(
      (err: unknown) => {
        console.warn("SourcesSheet: share failed", err);
      },
    );
  }, [source.url]);
  return (
    <Pressable
      onPress={open}
      onLongPress={share}
      scale={1}
      accessibilityLabel={`${source.title}, ${domainOf(source.url)}`}
      testID="source-row"
    >
      <View
        className="flex-row items-center"
        style={{
          minHeight: ROW_MIN_HEIGHT,
          paddingLeft: 16,
          paddingRight: 14,
          paddingVertical: 8,
          gap: 12,
          borderTopWidth: isFirst ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: colors.separator,
        }}
      >
        <View
          className="items-center justify-center bg-surface-raised-tile"
          style={{
            width: LOGO_SIZE,
            height: LOGO_SIZE,
            borderRadius: LOGO_RADIUS,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          <Globe size={LOGO_ICON} color={colors.labelSecondary} strokeWidth={1.9} />
        </View>
        <View className="flex-1" style={{ gap: 1 }}>
          <Text className="font-sans text-body text-label" numberOfLines={2}>
            {source.title}
          </Text>
          <Text
            className="font-sans text-footnote text-label-secondary"
            numberOfLines={1}
          >
            {domainOf(source.url)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function SourcesSheetImpl({
  visible,
  sources,
  onClose,
}: SourcesSheetProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    // The frame keeps the thread sharp under the scrim, so the chips stay legible behind the list they open.
    <Sheet visible={visible} onClose={onClose} snapPoints={[SOURCES_SHEET_SNAP]} isScrimBlurred={false}>
      {/* The frame's sheet head: a filled × disc, the title, and a matching blank so the title stays centred. */}
      <View
        className="flex-row items-center justify-between"
        style={{ minHeight: HEAD.minHeight, marginTop: HEAD.top, marginBottom: HEAD.gap, paddingHorizontal: componentLayout.listSection.insetX }}
      >
        <Pressable onPress={onClose} accessibilityLabel="Close" testID="sources-close">
          <View className="items-center justify-center rounded-full bg-fill-tertiary" style={{ width: HEAD.close, height: HEAD.close }}>
            <X size={HEAD.closeIcon} color={colors.labelSecondary} strokeWidth={strokeWidth.heavy} />
          </View>
        </Pressable>
        <Text className="font-sans font-semibold text-headline text-foreground" numberOfLines={1}>
          Sources
        </Text>
        <View style={{ width: HEAD.close, height: HEAD.close }} />
      </View>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: componentLayout.listSection.insetX,
          paddingBottom: LIST_PAD_BOTTOM,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View
          className="overflow-hidden bg-surface-raised-card"
          style={{
            borderRadius: CARD_RADIUS,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          {sources.map((source, index) => (
            <SourceRow key={source.url} source={source} isFirst={index === 0} />
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}

export const SourcesSheet = React.memo(SourcesSheetImpl);
