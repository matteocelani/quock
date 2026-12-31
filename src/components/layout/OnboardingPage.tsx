// Welcome and Consent: a ScrollPage on its own column. On regular width it is centred on the display, narrower than the
// reading column (540, Mac 416) and with no toolbar or sidebar; on iPhone it spans the screen.

import React, { useState } from "react";
import { View } from "react-native";
import { ScrollPage, type ScrollPageProps } from "@/components/layout/ScrollPage";
import { useDevice } from "@/lib/device/DeviceProvider";

export interface OnboardingPageProps extends ScrollPageProps {
  // The side padding the page draws itself: the column grows by it, so the content lands on the column.
  inset: number;
  // On regular width the body and its footer sit together in the middle of the display while they fit. Not for a body
  // that grows to fill the page, which centres itself.
  isCentred?: boolean;
}

// design: 10-ipad-13-landscape.ipad.html#Onboarding · AI consent
// design: 11-ipad-13-portrait.ipad.html#Onboarding · AI consent
// design: 10-outer.duo.html#Outer · Onboarding · AI consent
// design: 20-inner-landscape.duo.html#Inner · Onboarding · AI consent
export function OnboardingPage({
  inset,
  isCentred = false,
  onContentSizeChange,
  ...page
}: OnboardingPageProps): React.ReactElement {
  const { window, regions, margin, metrics, pose, sizeClass } = useDevice();
  // A book keeps the whole page on its trailing half; on a table the page itself splits around the fold.
  const area = pose === "book" ? regions.alert : regions.display;
  const width = Math.min(metrics.onboardingColumnMax, area.width - margin * 2) + inset * 2;
  // What the body and its pinned footer take together; null until both have measured.
  const [pageHeight, setPageHeight] = useState<number | null>(null);
  const isFitted = isCentred && sizeClass === "regular" && pose !== "tabletop" && pageHeight !== null && pageHeight <= window.height;
  return (
    <View
      className="flex-1 justify-center"
      style={{ marginLeft: area.x, marginRight: window.width - area.x - area.width }}
    >
      <View className="max-w-full self-center" style={isFitted ? { width, height: pageHeight } : { width, height: "100%" }}>
        <ScrollPage
          {...page}
          onContentSizeChange={(height): void => {
            setPageHeight(height);
            onContentSizeChange?.(height);
          }}
        />
      </View>
    </View>
  );
}
