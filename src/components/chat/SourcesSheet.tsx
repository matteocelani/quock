// Every page a web-search reply read, in reading order. A row opens the page in Safari View; a long press opens the
// link menu on iOS and the share sheet on Android.

import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import { ActionSheetIOS, Share, StyleSheet, View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import X from "lucide-react-native/icons/x";
import { isIOS } from "@/lib/device/platform";
import { IconButton } from "@/components/ui/IconButton";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import { Sheet } from "@/components/layout/Sheet";
import { SheetHeader } from "@/components/layout/SheetHeader";
import { SheetPage } from "@/components/layout/SheetPage";
import { linkCopyFailedToast, linkFailedToast, linkShareFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, sheetPrimitive } from "@/lib/design/tokens";
import type { DbMessageSource } from "@/lib/db/types";
import { SOURCES_SHEET_SNAP, SOURCES_SHEET_SNAP_LARGE } from "@/modules/chat/constants";
import { domainOf } from "@/modules/chat/lib/sources";

const LINK_MENU = ["Open", "Copy Link", "Share…", "Cancel"] as const;

export interface SourcesSheetProps {
  isOpen: boolean;
  sources: readonly DbMessageSource[];
  onClose: () => void;
}

interface SourceRowProps {
  source: DbMessageSource;
}

// The link menu a long press opens, until the shared menu can hold it: the system action sheet on iOS.
function openLinkMenu(url: string, open: () => void, toast: (options: ToastOptions) => void): void {
  const share = (): void => {
    Share.share({ message: url, url }).catch((err: unknown) => {
      console.warn("SourcesSheet: share failed", err);
      toast(linkShareFailedToast(share));
    });
  };
  const copy = (): void => {
    Clipboard.setStringAsync(url).catch((err: unknown) => {
      console.warn("SourcesSheet: copy failed", err);
      toast(linkCopyFailedToast(copy));
    });
  };
  if (!isIOS()) {
    share();
    return;
  }
  ActionSheetIOS.showActionSheetWithOptions(
    { title: domainOf(url), options: [...LINK_MENU], cancelButtonIndex: LINK_MENU.length - 1 },
    (index: number): void => {
      if (LINK_MENU[index] === "Open") open();
      if (LINK_MENU[index] === "Copy Link") copy();
      if (LINK_MENU[index] === "Share…") share();
    },
  );
}

function SourceRow({ source }: SourceRowProps): React.ReactElement {
  const colors = useThemeColors();
  const toast = useToast();
  const open = useCallback((): void => {
    WebBrowser.openBrowserAsync(source.url).catch((err: unknown) => {
      console.warn("SourcesSheet: could not open the page", err);
      toast(linkFailedToast(source.url));
    });
  }, [source.url, toast]);
  const domain = domainOf(source.url);
  const logo = componentLayout.sourcesSheet;
  return (
    <Row
      preset="sheet"
      leading={
        // The site tile (.q-logo-md): a raised tile with a hairline, larger than a settings icon tile.
        <View
          className="items-center justify-center bg-surface-raised-tile"
          style={{
            width: logo.logoSize,
            height: logo.logoSize,
            borderRadius: logo.logoRadius,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          <Globe size={iconSize.lg} color={colors.labelSecondary} strokeWidth={logo.logoStroke} />
        </View>
      }
      label={source.title}
      subtitle={domain}
      titleLines={2}
      subtitleLines={1}
      onPress={open}
      onLongPress={(): void => openLinkMenu(source.url, open, toast)}
      accessibilityLabel={`${source.title}, ${domain}`}
      testID="source-row"
    />
  );
}

// design: 20-conversation.html#Conversation · sources sheet
function SourcesSheetImpl({
  isOpen,
  sources,
  onClose,
}: SourcesSheetProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    // The frame keeps the thread sharp under the scrim, so the chips stay legible behind the list they open.
    <Sheet isOpen={isOpen} onClose={onClose} snapPoints={[SOURCES_SHEET_SNAP, SOURCES_SHEET_SNAP_LARGE]} isScrimBlurred={false} hasBottomInset={false} hasGrabber>
      <SheetPage
        gap={sheetPrimitive.grabberGap}
        header={
          <SheetHeader
            title="Sources"
            isInset={false}
            left={<IconButton variant="circle" icon={X} onPress={onClose} accessibilityLabel="Close" testID="sources-close" />}
          />
        }
        // The list runs under the home indicator and fades into the sheet there, in place of a hard cut.
        contentStyle={{ paddingBottom: componentLayout.sourcesSheet.listPadBottom }}
        fadeColor={colors.surfaceRaised}
      >
        <Section isRaised>
          {sources.map((source) => (
            <SourceRow key={source.url} source={source} />
          ))}
        </Section>
      </SheetPage>
    </Sheet>
  );
}

export const SourcesSheet = React.memo(SourcesSheetImpl);
