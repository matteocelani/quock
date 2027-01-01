// Typed wrapper over the MacShell module (modules/mac-shell): toolbar, menu bar, sidebar and windows of the Mac app.
// Null everywhere else, so iOS, Android and Jest run as if it were not there.

import { requireOptionalNativeModule } from "expo";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { MacMenuGroup, MacMenuItem, MacToolbar } from "@/lib/mac/types";

export interface MacSidebar {
  width: number;
  // How far the panel floats inside the window; 0 before macOS 26, where it meets the edges.
  inset: number;
  isVisible: boolean;
  isOverlay: boolean;
}

export interface MacAccent {
  light: string;
  dark: string;
}

interface Subscription {
  remove: () => void;
}

interface MacShellEvents {
  onCommand: { id: string };
  // `startedAt` (epoch ms) is when the panel began to move; a build older than it sends none.
  onSidebar: MacSidebar & { startedAt?: number };
  onSegment: { index: number };
  onPane: { id: string };
  onWindow: { front: "main" | "settings" | "none"; open: readonly ("main" | "settings")[] };
  // Quock went in front of the other apps, or behind them.
  onFront: { isFront: boolean };
  onAccent: { colors: MacAccent };
}

interface NativeMacShell {
  setMenus: (json: string) => void;
  setToolbar: (json: string) => void;
  setSidebarVisible: (isVisible: boolean) => void;
  getSidebar: () => Promise<MacSidebar | null>;
  setSettingsPanes: (json: string, selected: string) => void;
  setSettingsHeight: (height: number) => void;
  openSettings: () => void;
  closeSettings: () => void;
  openMain: () => void;
  exportFile: (url: string) => void;
  accentColors: () => Promise<MacAccent>;
  // Added after the first builds: an older native build has none.
  physicalMemory?: () => number;
  isFront?: () => boolean;
  share?: (text: string | null, url: string | null) => void;
  addListener: <K extends keyof MacShellEvents>(
    event: K,
    listener: (body: MacShellEvents[K]) => void,
  ) => Subscription;
}

// An iPhone build carries the module too, and what it says of windows is only true on the Mac.
const native = IS_MAC_BUILD ? requireOptionalNativeModule<NativeMacShell>("MacShell") : null;

export const macShell = {
  setMenus: (groups: readonly MacMenuGroup[]): void => native?.setMenus(JSON.stringify(groups)),
  setToolbar: (toolbar: MacToolbar): void => native?.setToolbar(JSON.stringify(toolbar)),
  setSidebarVisible: (isVisible: boolean): void => native?.setSidebarVisible(isVisible),
  getSidebar: (): Promise<MacSidebar | null> => native?.getSidebar() ?? Promise.resolve(null),
  setSettingsPanes: (panes: readonly MacMenuItem[], selected: string): void =>
    native?.setSettingsPanes(JSON.stringify(panes), selected),
  setSettingsHeight: (height: number): void => native?.setSettingsHeight(height),
  openSettings: (): void => native?.openSettings(),
  closeSettings: (): void => native?.closeSettings(),
  openMain: (): void => native?.openMain(),
  // The system's save panel, holding a file already written.
  exportFile: (url: string): void => native?.exportFile(url),
  // The share menu at the last click. False where the native side has none.
  share: (text: string | null, url: string | null): boolean => {
    native?.share?.(text, url);
    return native?.share !== undefined;
  },
  accentColors: (): Promise<MacAccent | null> => native?.accentColors() ?? Promise.resolve(null),
  // Bytes of memory in this Mac, or null where the native side does not say.
  physicalMemory: (): number | null => native?.physicalMemory?.() ?? null,
  isFront: (): boolean => native?.isFront?.() ?? true,
} as const;

export function onMacShell<K extends keyof MacShellEvents>(
  event: K,
  listener: (body: MacShellEvents[K]) => void,
): () => void {
  const subscription = native?.addListener(event, listener);
  return () => subscription?.remove();
}
