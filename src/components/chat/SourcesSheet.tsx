// Every page a web-search reply read, in reading order. A row opens the page in Safari View; a long press shares its link.

import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import X from "lucide-react-native/icons/x";
import { IconButton } from "@/components/ui/IconButton";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { Sheet } from "@/components/ui/Sheet";
import { SheetHeader } from "@/components/ui/SheetHeader";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, sheetPrimitive } from "@/lib/design/tokens";
import type { DbMessageSource } from "@/lib/db/types";
import { SOURCES_SHEET_SNAP } from "@/modules/chat/constants";
import { domainOf } from "@/modules/chat/lib/sources";

const LOGO_SIZE = 36;
const LOGO_RADIUS = 11;
const LOGO_ICON = 18;
const LIST_PAD_BOTTOM = 34;

export interface SourcesSheetProps {
  visible: boolean;
  sources: readonly DbMessageSource[];
  onClose: () => void;
}

interface SourceRowProps {
  source: DbMessageSource;
}

function SourceRow({ source }: SourceRowProps): React.ReactElement {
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
    <ListRow
      leading={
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
      }
      label={source.title}
      subtitle={domainOf(source.url)}
      titleLines={2}
      subtitleLines={1}
      bodyGap={1}
      onPress={open}
      onLongPress={share}
      testID="source-row"
    />
  );
}

function SourcesSheetImpl({
  visible,
  sources,
  onClose,
}: SourcesSheetProps): React.ReactElement {
  return (
    // The frame keeps the thread sharp under the scrim, so the chips stay legible behind the list they open.
    // TODO(redesign): a second, large detent (the frame's grabber promises one); Sheet holds a single height today.
    <Sheet visible={visible} onClose={onClose} snapPoints={[SOURCES_SHEET_SNAP]} isScrimBlurred={false} hasGrabber>
      <SheetHeader
        title="Sources"
        left={<IconButton variant="circle" icon={X} onPress={onClose} accessibilityLabel="Close" testID="sources-close" />}
      />
      <View style={{ height: sheetPrimitive.grabberGap }} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: componentLayout.listSection.insetX,
          paddingBottom: LIST_PAD_BOTTOM,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Section isRaised>
          {sources.map((source) => (
            <SourceRow key={source.url} source={source} />
          ))}
        </Section>
      </ScrollView>
    </Sheet>
  );
}

export const SourcesSheet = React.memo(SourcesSheetImpl);
