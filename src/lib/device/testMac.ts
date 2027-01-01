// Lets a Jest test run as the Mac app: call it in beforeEach, and the function it returns in afterEach.

import { Platform } from "react-native";

export function pretendMac(): () => void {
  Object.defineProperty(Platform, "isMacCatalyst", { value: true, configurable: true });
  return (): void => {
    Object.defineProperty(Platform, "isMacCatalyst", { value: false, configurable: true });
  };
}
