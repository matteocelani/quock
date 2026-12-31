// The glyph for "on this device", drawn as the copy names it (`deviceNoun`): a tablet on iPad, a laptop on Mac, a phone elsewhere.

import type { LucideIcon } from "lucide-react-native";
import Laptop from "lucide-react-native/icons/laptop";
import Smartphone from "lucide-react-native/icons/smartphone";
import Tablet from "lucide-react-native/icons/tablet";
import { currentIdiom } from "@/lib/device/idiom";
import type { Idiom } from "@/lib/device/types";

export function deviceIcon(idiom: Idiom = currentIdiom()): LucideIcon {
  return idiom === "mac" ? Laptop : idiom === "pad" ? Tablet : Smartphone;
}
