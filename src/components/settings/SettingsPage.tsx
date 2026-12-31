// A pushed Settings page: the back orb and centred title float over a scroller. Content moving under the nav meets
// the hard scroll edge (frosted toolbar tint); content still below the fold fades into the page colour.

import { useRouter } from "expo-router";
import React, { type ReactNode, type RefObject } from "react";
import { View } from "react-native";
import Check from "lucide-react-native/icons/check";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import { useFormSheet } from "@/components/layout/FormSheet";
import { ScrollPage } from "@/components/layout/ScrollPage";
import { OrbButton } from "@/components/patterns/OrbButton";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Icon } from "@/components/ui/Icon";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useTextScale } from "@/lib/device/textScale";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const ORB = componentLayout.floatingHeader.orbHeight;

export interface SettingsPageProps {
  title: string;
  children: ReactNode;
  // Trailing end of the nav row: a 44pt balance when absent, or an action such as Save.
  trailing?: ReactNode;
  onBack?: () => void;
  // The first page of Settings: in a card it has nothing to go back to and carries Done instead.
  isRoot?: boolean;
  // Absolute layers over the whole display: alerts, action sheets, menus.
  overlays?: ReactNode;
  // Lets the scroller lift its content above the keyboard, for a page that edits text.
  hasKeyboardInsets?: boolean;
  // Opens scrolled to the end, as a frame of the page below the fold is drawn.
  isAtEnd?: boolean;
  // Opens scrolled this far, as a frame drawn mid-page is.
  initialScrollY?: number;
  // The space `overlays` are laid out in, the page's root or the window around its card: anchors are measured against it
  // (`anchorRelativeTo`).
  overlayOriginRef?: RefObject<View | null>;
  testID?: string;
}

interface DoneButtonProps {
  onPress: () => void;
}

function DoneButton({ onPress }: DoneButtonProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <GlassOrb isInteractive tintColor={colors.primary} onPress={onPress} accessibilityLabel="Done" testID="settings-done">
      <View className="items-center justify-center" style={{ width: ORB, height: ORB }}>
        <Icon icon={Check} size="orb" stroke="max" color={colors.primaryForeground} />
      </View>
    </GlassOrb>
  );
}

export function SettingsPage({
  title,
  children,
  trailing,
  onBack,
  isRoot = false,
  overlays,
  hasKeyboardInsets = false,
  isAtEnd = false,
  initialScrollY,
  overlayOriginRef,
  testID,
}: SettingsPageProps): React.ReactElement {
  const router = useRouter();
  const { isLarge: isLargeText } = useTextScale();
  const { margin } = useDevice();
  const sheet = useFormSheet();
  const list = componentLayout.listSection;
  const handleBack = (): void => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
    else router.replace("/c");
  };
  return (
    <ScrollPage
      title={title}
      navLeading={
        isRoot && sheet !== null ? undefined : (
          <OrbButton icon={ChevronLeft} iconSize="2xl" onPress={handleBack} accessibilityLabel="Back" testID="settings-back" />
        )
      }
      navTrailing={isRoot && sheet !== null ? <DoneButton onPress={sheet.onClose} /> : trailing}
      topGap={list.navGap}
      bottomGap={list.pageBottomPad}
      contentStyle={{ paddingHorizontal: margin, gap: isLargeText ? list.ax.pageGap : list.pageGap }}
      topEdge="bar"
      bottomFade={list.bottomEdge}
      hasKeyboardInsets={hasKeyboardInsets}
      overlays={overlays}
      isAtEnd={isAtEnd}
      initialScrollY={initialScrollY}
      overlayOriginRef={overlayOriginRef}
      testID={testID}
    >
      {children}
    </ScrollPage>
  );
}
