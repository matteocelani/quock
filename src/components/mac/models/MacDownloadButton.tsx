import X from "lucide-react-native/icons/x";
import React from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { MacPressable } from "@/components/mac/MacPressable";
import { useMacHover } from "@/components/mac/useMacHover";
import { Icon } from "@/components/ui/Icon";
import { macDownloads } from "@/lib/design/tokens/components/macModels";
import { MacControl } from "@/lib/mac/MacControl";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export type MacDownloadControl = "pause" | "resume" | "stop";

const LABELS: Readonly<Record<MacDownloadControl, string>> = { pause: "Pause", resume: "Resume", stop: "Stop download" };
// Solid, as a player draws them; Lucide's are outlines.
const SOLID: Readonly<Record<Exclude<MacDownloadControl, "stop">, string>> = {
  pause: "M2.5 1.5H5V10.5H2.5ZM7 1.5H9.5V10.5H7Z",
  resume: "M3 1.2L10.6 6L3 10.8Z",
};

export interface MacDownloadButtonProps {
  control: MacDownloadControl;
  // Which download, for VoiceOver.
  model: string;
  isDisabled?: boolean;
  onPress: () => void;
}

export function MacDownloadButton({
  control,
  model,
  isDisabled = false,
  onPress,
}: MacDownloadButtonProps): React.ReactElement {
  const colors = useThemeColors();
  const [isHovered, onHoverChange] = useMacHover();
  const { size, radius, glyph, stop } = macDownloads.button;
  return (
    <MacControl tooltip={LABELS[control]} onHoverChange={onHoverChange} isDisabled={isDisabled}>
      <MacPressable
        onPress={onPress}
        isDisabled={isDisabled}
        isIconAction
        accessibilityLabel={`${LABELS[control]}, ${model}`}
        accessibilityState={{ disabled: isDisabled }}
        testID={`mac-download-${control}-${model}`}
      >
        <View
          className="items-center justify-center"
          style={{
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: isHovered && !isDisabled ? colors.macHover : "transparent",
          }}
        >
          {control === "stop" ? (
            <Icon icon={X} size={stop} stroke="heavy" tone="muted" />
          ) : (
            <Svg width={glyph} height={glyph} viewBox="0 0 12 12">
              <Path d={SOLID[control]} fill={colors.labelSecondary} />
            </Svg>
          )}
        </View>
      </MacPressable>
    </MacControl>
  );
}
