// Shown before the model has produced anything at all. Once reasoning text exists the ThinkingBlock takes over and
// shimmers its own header instead: two labels both reading "Thinking" is one more than the screen needs.

import React from "react";
import Brain from "lucide-react-native/icons/brain";
import { MacWaitLine } from "@/components/mac/thread/MacWaitLine";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { ShimmerText } from "@/components/ui/ShimmerText";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { ChatId } from "@/lib/types/ids";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";

export interface ThinkingIndicatorProps {
  chatId: ChatId;
}

// On the Mac the same slot says what Ollama is waiting for.
export function ThinkingIndicator({ chatId }: ThinkingIndicatorProps): React.ReactElement {
  return IS_MAC_BUILD ? <MacWaitLine chatId={chatId} /> : <PlainIndicator />;
}

// design: 20-conversation.html#Conversation · pending
function PlainIndicator(): React.ReactElement {
  const colors = useThemeColors();
  return (
    <HStack align="center" style={{ gap: componentLayout.replyStatus.gap }}>
      {/* Still: with the light already travelling, a second moving thing reads as clutter rather than as life. */}
      <Icon icon={Brain} size="lg" stroke="medium" color={colors.signatureInk} />
      <ShimmerText
        text="Thinking"
        isActive
        className="font-sans text-subhead"
        baseColor={colors.labelSecondary}
      />
    </HStack>
  );
}
