import CircleAlert from "lucide-react-native/icons/circle-alert";
import React from "react";
import { MacProgressRing } from "@/components/mac/MacProgress";
import type { MacSidebarRowProps } from "@/components/mac/MacSidebarRow";
import { Icon } from "@/components/ui/Icon";
import { macProgress } from "@/lib/design/tokens/components/mac";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useListOllamaPulls } from "@/modules/models/hooks/useCreateOllamaModel";

// One ring for everything that downloads, as far along as all of it together.
export function useDownloadMark(): Pick<MacSidebarRowProps, "state" | "trailing"> {
  const colors = useThemeColors();
  const pulls = useListOllamaPulls();
  const moving = pulls.filter((pull) => pull.status === "running" || pull.status === "starting");
  if (moving.length > 0) {
    const fraction = moving.reduce((sum, pull) => sum + (pull.tally.fraction ?? 0), 0) / moving.length;
    return { state: "downloading", trailing: <MacProgressRing fraction={fraction} accessibilityLabel="Downloading" /> };
  }
  // One that failed waits in Models for a decision, long after its toast.
  if (!pulls.some((pull) => pull.status === "failed")) return {};
  return {
    state: "a download stopped",
    trailing: <Icon icon={CircleAlert} size={macProgress.ring} color={colors.labelSecondary} />,
  };
}
