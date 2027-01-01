import ArrowDown from "lucide-react-native/icons/arrow-down";
import React from "react";
import { View } from "react-native";
import { MacPressable } from "@/components/mac/MacPressable";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Icon } from "@/components/ui/Icon";
import { macComposer } from "@/lib/design/tokens/components/mac";
import { MacControl } from "@/lib/mac/MacControl";

const JUMP = macComposer.jump;

// design: 20-conversation.mac.html#Mac · Conversation · streaming
export function MacJumpButton({ onPress }: { onPress: () => void }): React.ReactElement {
  return (
    <View pointerEvents="box-none" className="absolute left-0 right-0 items-center" style={{ top: -(JUMP.size + JUMP.gap) }}>
      <MacControl tooltip="Jump to latest">
        <MacPressable onPress={onPress} isIconAction accessibilityLabel="Jump to latest" testID="jump-to-latest">
          <GlassOrb variant="regular" borderRadius={JUMP.size / 2}>
            <View className="items-center justify-center" style={{ width: JUMP.size, height: JUMP.size }}>
              <Icon icon={ArrowDown} size={JUMP.glyph} />
            </View>
          </GlassOrb>
        </MacPressable>
      </MacControl>
    </View>
  );
}
