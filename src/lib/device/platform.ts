// Which OS the app runs on. Views and modules ask here instead of reading react-native's Platform themselves.
// Functions, not constants, so a test that swaps Platform.OS sees the change.

import { Platform } from "react-native";

export function isIOS(): boolean {
  return Platform.OS === "ios";
}

export function isAndroid(): boolean {
  return Platform.OS === "android";
}
