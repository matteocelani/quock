// The Apple Intelligence card in each of its four states, at its place under the picker's search field. The sheet
// around it belongs to the picker preview; here the page is blank so the card can be measured against its frame.

import React from "react";
import { View } from "react-native";
import { AppleIntelligenceCard } from "@/components/models/AppleIntelligenceCard";
import type { AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";

interface FrameProps {
  state: AppleIntelligenceState;
  isSelected: boolean;
}
function Frame({ state, isSelected }: FrameProps): React.ReactElement {
  return (
    <View className="flex-1 bg-background" style={{ paddingTop: 260, paddingHorizontal: 16 }}>
      <AppleIntelligenceCard
        state={state}
        isSelected={isSelected}
        onUse={(): void => undefined}
        onOpenSettings={(): void => undefined}
      />
    </View>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  "Model · Apple Intelligence selected": () => <Frame state="available" isSelected />,
  "Model · Apple Intelligence off": () => <Frame state="off" isSelected={false} />,
  "Model · Apple Intelligence not available": () => <Frame state="notEligible" isSelected={false} />,
  "Model · Apple Intelligence getting ready": () => <Frame state="preparing" isSelected={false} />,
};
