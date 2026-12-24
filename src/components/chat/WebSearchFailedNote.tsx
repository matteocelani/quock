// Non-fatal note on a landed bubble: the web search failed (auth/network) but the model still answered, so the user knows the reply wasn't grounded in a search.

import React from "react";
import Globe from "lucide-react-native/icons/globe";
import { InlineNote } from "@/components/patterns/InlineNote";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export function WebSearchFailedNote(): React.ReactElement {
  const colors = useThemeColors();
  return <InlineNote icon={Globe} iconSize="sm" stroke="bold" tint={colors.destructive} text="Web search was unavailable for this reply." />;
}
