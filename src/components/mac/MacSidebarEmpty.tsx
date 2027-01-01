// What stands in the sidebar with no row to show: an invitation, or a search that found nothing.

import Search from "lucide-react-native/icons/search";
import React from "react";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macSidebar } from "@/lib/design/tokens/components/mac";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const STYLE = {
  paddingHorizontal: macSidebar.emptyPad,
  paddingBottom: macSidebar.emptyLift,
  gap: macSidebar.emptyGap,
} as const;

export function MacSidebarEmpty({ term }: { term: string }): React.ReactElement {
  const colors = useThemeColors();
  return (
    <Stack align="center" className="flex-1 justify-center" style={STYLE}>
      {/* design: 40-sidebar.mac.html#Mac · Sidebar · no results */}
      {term.length > 0 ? (
        <>
          <Icon icon={Search} size={macSidebar.emptyGlyph} color={colors.labelTertiary} />
          <Text variant="headline" className="text-center">{`No Results for “${term}”`}</Text>
        </>
      ) : (
        // design: 40-sidebar.mac.html#Mac · Sidebar · empty
        <Text tone="muted" className="text-center">
          Chats you start show up here.
        </Text>
      )}
    </Stack>
  );
}
