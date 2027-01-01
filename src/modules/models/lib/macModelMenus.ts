// The right-click menus of the Models window, in the order of the design. One that cannot run is dimmed, not removed.

import type { MacMenuItem } from "@/lib/mac/types";
import type { PullAction } from "@/modules/models/lib/pullStatus";

export type ModelCommand = "use" | "setDefault" | "details" | "copyName" | "unload" | "update" | "delete";
export type PullCommand = "pause" | "resume" | "copyName" | "stop";

function item(id: ModelCommand | PullCommand, title: string, isEnabled = true): MacMenuItem {
  return { id, title, ...(isEnabled ? {} : { isDisabled: true }) };
}

function section(...children: readonly MacMenuItem[]): MacMenuItem {
  return { isSection: true, children };
}

export interface InstalledModelState {
  isDefault: boolean;
  isLoaded: boolean;
  isReplying: boolean;
  isDownloading: boolean;
}

export function installedModelMenu({ isDefault, isLoaded, isReplying, isDownloading }: InstalledModelState): MacMenuItem[] {
  return [
    section(
      item("use", "Use in New Chat"),
      item("setDefault", "Set as Default", !isDefault),
      item("details", "Show Details"),
      item("copyName", "Copy Name"),
    ),
    section(
      ...(isLoaded ? [item("unload", "Unload from Memory", !isReplying)] : []),
      item("update", "Update", !isDownloading),
    ),
    section({ ...item("delete", "Delete…"), isDestructive: true }),
  ];
}

// The system's own model: nothing to copy, unload, update or delete.
export function appleIntelligenceMenu(isDefault: boolean, isReady: boolean): MacMenuItem[] {
  return [item("use", "Use in New Chat", isReady), item("setDefault", "Set as Default", isReady && !isDefault)];
}

export function cloudModelMenu(isDefault: boolean): MacMenuItem[] {
  return [
    item("use", "Use in New Chat"),
    item("setDefault", "Set as Default", !isDefault),
    item("copyName", "Copy Name"),
  ];
}

export function pullMenu(action: PullAction | null, isActionDisabled: boolean): MacMenuItem[] {
  return [
    ...(action === "pause" ? [item("pause", "Pause")] : []),
    ...(action === "resume" || action === "tryAgain" ? [item("resume", "Resume", !isActionDisabled)] : []),
    item("copyName", "Copy Name"),
    item("stop", "Stop Download"),
  ];
}

// What a menu offers now, for VoiceOver's actions on the row it belongs to.
export function enabledItems(items: readonly MacMenuItem[]): { id: string; title: string }[] {
  return items.flatMap((entry) => {
    if (entry.children !== undefined) return enabledItems(entry.children);
    const { id, title, isDisabled } = entry;
    return id === undefined || title === undefined || isDisabled === true ? [] : [{ id, title }];
  });
}
