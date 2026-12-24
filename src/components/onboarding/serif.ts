// The one italic serif word in the onboarding headlines ("yours", "this iPhone."), set in Georgia as the frames are.

import { type TextStyle } from "react-native";
import { isIOS } from "@/lib/device/platform";
import { typeAccent } from "@/lib/design/tokens";

export const SERIF_ITALIC: TextStyle = {
  fontFamily: isIOS() ? typeAccent.iosFamily : typeAccent.fallbackFamily,
  fontStyle: "italic",
  fontWeight: "400",
  letterSpacing: typeAccent.letterSpacing,
};
