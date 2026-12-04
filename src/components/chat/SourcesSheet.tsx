// Every page a web-search reply read, in reading order. A row opens the page in Safari View; a long press opens the
// link menu.

import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import { ActionSheetIOS, Platform, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import X from "lucide-react-native/icons/x";
import { IconButton, useIconCircleSize } from "@/components/ui/IconButton";
import { ListRow } from "@/components/ui/ListRow";
import { Sheet } from "@/components/ui/Sheet";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize } from "@/lib/design/tokens";
import type { DbMessageSource } from "@/lib/db/types";
import { SOURCES_SHEET_SNAP } from "@/modules/chat/constants";
import { domainOf } from "@/modules/chat/lib/sources";

const LOGO_SIZE = 36;
const LOGO_RADIUS = 11;
const LOGO_STROKE = 1.9;
const ROW_BODY_GAP = 1;
const LINK_MENU = ["Open", "Copy Link", "Share…", "Cancel"] as const;
const LIST_PAD_BOTTOM = 34;
// Design .q-sheet-head: 11 under the grabber zone, a 36pt row around the × circle, 14 above the card.
const HEAD = { top: 11, minHeight: 36, gap: 14 } as const;

export interface SourcesSheetProps {
  visible: boolean;
  sources: readonly DbMessageSource[];
  onClose: () => void;
}

interface SourceRowProps {
  source: DbMessageSource;
}

// The link menu a long press opens, until the shared menu can hold it: the system action sheet on iOS.
function openLinkMenu(url: string, open: () => void): void {
  const share = (): void => {
    Share.share({ message: url, url }).catch((err: unknown) => {
      console.warn("SourcesSheet: share failed", err);
    });
  };
  if (Platform.OS !== "ios") {
    share();
    return;
  }
  // TODO(redesign): the native link menu (preview, Open, Copy Link, Share) once modules/native-text or the shared Menu draws it.
  ActionSheetIOS.showActionSheetWithOptions(
    { title: domainOf(url), options: [...LINK_MENU], cancelButtonIndex: LINK_MENU.length - 1 },
    (index: number): void => {
      if (LINK_MENU[index] === "Open") open();
      if (LINK_MENU[index] === "Copy Link") {
        Clipboard.setStringAsync(url).catch((err: unknown) => {
          console.warn("SourcesSheet: copy failed", err);
        });
      }
      if (LINK_MENU[index] === "Share…") share();
    },
  );
}

function SourceRow({ source }: SourceRowProps): React.ReactElement {
  const colors = useThemeColors();
  const open = useCallback((): void => {
    WebBrowser.openBrowserAsync(source.url).catch((err: unknown) => {
      console.warn("SourcesSheet: could not open the page", err);
    });
  }, [source.url]);
  const domain = domainOf(source.url);
  return (
    <ListRow
      leading={
        // The site tile (.q-logo-md): a raised tile with a hairline, larger than a settings icon tile.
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
          <Globe size={iconSize.lg} color={colors.labelSecondary} strokeWidth={LOGO_STROKE} />
        </View>
      }
      label={source.title}
      subtitle={domain}
      titleLines={2}
      subtitleLines={1}
      bodyGap={ROW_BODY_GAP}
      onPress={open}
      onLongPress={(): void => openLinkMenu(source.url, open)}
      accessibilityLabel={`${source.title}, ${domain}`}
      testID="source-row"
    />
  );
}

// design: 20-conversation.html#Conversation · sources sheet
function SourcesSheetImpl({
  visible,
  sources,
  onClose,
}: SourcesSheetProps): React.ReactElement {
  const colors = useThemeColors();
  const circle = useIconCircleSize();
  return (
    // The frame keeps the thread sharp under the scrim, so the chips stay legible behind the list they open.
    <Sheet visible={visible} onClose={onClose} snapPoints={[SOURCES_SHEET_SNAP]} isScrimBlurred={false}>
      {/* The frame's sheet head: a filled × disc, the title, and a matching blank so the title stays centred. */}
      <View
        className="flex-row items-center justify-between"
        style={{ minHeight: HEAD.minHeight, marginTop: HEAD.top, marginBottom: HEAD.gap, paddingHorizontal: componentLayout.listSection.insetX }}
      >
        <IconButton variant="circle" icon={X} onPress={onClose} accessibilityLabel="Close" testID="sources-close" />
        <Text className="font-sans font-semibold text-headline text-foreground" numberOfLines={1}>
          Sources
        </Text>
        <View style={{ width: circle, height: circle }} />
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
            borderRadius: componentLayout.listSection.cardRadius,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          {sources.map((source, index) => (
            <View
              key={source.url}
              style={index === 0 ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }}
            >
              <SourceRow source={source} />
            </View>
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}

export const SourcesSheet = React.memo(SourcesSheetImpl);
