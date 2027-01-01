// Typed wrapper over the MacShell module (modules/mac-shell): toolbar, menu bar, sidebar and windows of the Mac app.
// Null everywhere else, so iOS, Android and Jest run as if it were not there.

import { requireOptionalNativeModule } from "expo";
import type { MacMenuGroup, MacMenuItem, MacToolbar } from "@/lib/mac/types";

export interface MacSidebar {
  width: number;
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
  onSidebar: MacSidebar;
  onSegment: { index: number };
  onPane: { id: string };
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
  openMain: () => void;
  accentColors: () => Promise<MacAccent>;
  addListener: <K extends keyof MacShellEvents>(
    event: K,
    listener: (body: MacShellEvents[K]) => void,
  ) => Subscription;
}

const native = requireOptionalNativeModule<NativeMacShell>("MacShell");

export const macShell = {
  setMenus: (groups: readonly MacMenuGroup[]): void => native?.setMenus(JSON.stringify(groups)),
  setToolbar: (toolbar: MacToolbar): void => native?.setToolbar(JSON.stringify(toolbar)),
  setSidebarVisible: (isVisible: boolean): void => native?.setSidebarVisible(isVisible),
  getSidebar: (): Promise<MacSidebar | null> => native?.getSidebar() ?? Promise.resolve(null),
  setSettingsPanes: (panes: readonly MacMenuItem[], selected: string): void =>
    native?.setSettingsPanes(JSON.stringify(panes), selected),
  setSettingsHeight: (height: number): void => native?.setSettingsHeight(height),
  openSettings: (): void => native?.openSettings(),
  openMain: (): void => native?.openMain(),
  accentColors: (): Promise<MacAccent | null> => native?.accentColors() ?? Promise.resolve(null),
} as const;

export function onMacShell<K extends keyof MacShellEvents>(
  event: K,
  listener: (body: MacShellEvents[K]) => void,
): () => void {
  const subscription = native?.addListener(event, listener);
  return () => subscription?.remove();
}
