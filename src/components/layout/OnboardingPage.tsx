// Welcome and Consent: a ScrollPage on its own column. On regular width it is centred on the display, narrower than the
// reading column (540, Mac 416) and with no toolbar or sidebar; on iPhone it spans the screen.

import React from "react";
import { View } from "react-native";
import { ScrollPage, type ScrollPageProps } from "@/components/layout/ScrollPage";
import { useDevice } from "@/lib/device/DeviceProvider";

export interface OnboardingPageProps extends ScrollPageProps {
  // The side padding the page draws itself: the column grows by it, so the content lands on the column.
  inset: number;
}

export function OnboardingPage({ inset, ...page }: OnboardingPageProps): React.ReactElement {
  const { regions, margin, metrics } = useDevice();
  const width = Math.min(metrics.onboardingColumnMax, regions.display.width - margin * 2) + inset * 2;
  return (
    <View className="max-w-full flex-1 self-center" style={{ width }}>
      <ScrollPage {...page} />
    </View>
  );
}
