import { Platform } from "react-native";
import type { Idiom } from "@/lib/device/types";

export type DeviceNoun = "iPhone" | "iPad" | "Mac" | "phone";

// The idiom never changes while the app runs, so it is read once per call rather than held in state.
export function currentIdiom(): Idiom {
  if (Platform.OS !== "ios") return "phone";
  if (Platform.isMacCatalyst === true) return "mac";
  // TODO(device): "Designed for iPad" on a Mac reports isPad; telling it apart needs a native isiOSAppOnMac read.
  return Platform.isPad ? "pad" : "phone";
}

// The Mac app alone talks to an Ollama installed beside it; everything that does asks here first.
export function isMac(): boolean {
  return currentIdiom() === "mac";
}

// How the copy names the device ("this iPhone"); an Android build says phone.
export function deviceNoun(idiom: Idiom = currentIdiom()): DeviceNoun {
  if (Platform.OS !== "ios") return "phone";
  return idiom === "mac" ? "Mac" : idiom === "pad" ? "iPad" : "iPhone";
}
