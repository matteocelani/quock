// The one italic serif word in the onboarding headlines ("yours", "this iPhone."), set in Georgia as the frames are.

import { Platform, type TextStyle } from "react-native";
import { typeAccent } from "@/lib/design/tokens";

export const SERIF_ITALIC: TextStyle = {
  fontFamily: Platform.select({
    ios: typeAccent.iosFamily,
    default: typeAccent.fallbackFamily,
  }),
  fontStyle: "italic",
  fontWeight: "400",
  letterSpacing: typeAccent.letterSpacing,
};
