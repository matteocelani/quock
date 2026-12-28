// Text whose size or ink moves on the UI thread.

import Animated from "react-native-reanimated";
import { Text } from "@/components/ui/Text";

export const AnimatedText = Animated.createAnimatedComponent(Text);
