// The menu bar's commands that need no chat: Settings, the window, the help and the links. They answer from the first
// run on.

import { useCallback, useEffect, useMemo } from "react";
import { Linking } from "react-native";
import { macMenuBar, type MacCommandId } from "@/components/mac/menuBar";
import { firstRunMenuState } from "@/components/mac/menuBarState";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { linkFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { macShell, onMacShell } from "@/lib/mac/macShell";
import type { MacMenuGroup, MacMenuItem } from "@/lib/mac/types";
import type { AppWindow } from "@/lib/stores/macWindow.store";
import { useAbout } from "@/modules/settings/hooks/useAbout";

const LINK_PREFIX = "link:";
export const CHANNELS: readonly MacMenuItem[] = [
  { id: `${LINK_PREFIX}${OLLAMA_LINKS.github}`, title: "GitHub" },
  { id: `${LINK_PREFIX}${OLLAMA_LINKS.discord}`, title: "Discord" },
  { id: `${LINK_PREFIX}${OLLAMA_LINKS.twitter}`, title: "X" },
  { id: `${LINK_PREFIX}mailto:${OLLAMA_LINKS.contactEmail}`, title: "Contact" },
];

// False for a command of the window's.
export function useMacAppCommands(): (id: string) => boolean {
  const { openSupport, openRepo, rate, share, openPrivacy, openTerms } = useAbout();
  const toast = useToast();
  return useCallback(
    (id: string): boolean => {
      if (id.startsWith(LINK_PREFIX)) {
        const url = id.slice(LINK_PREFIX.length);
        Linking.openURL(url).catch((err: unknown) => {
          console.warn("useMacAppCommands: could not open a link", err);
          toast(linkFailedToast(url));
        });
        return true;
      }
      const commands: Partial<Record<MacCommandId, () => void>> = {
        settings: macShell.openSettings,
        openMain: macShell.openMain,
        help: openSupport,
        github: openRepo,
        rate,
        shareApp: share,
        privacyPolicy: openPrivacy,
        terms: openTerms,
      };
      const command = commands[id as MacCommandId];
      command?.();
      return command !== undefined;
    },
    [openPrivacy, openRepo, openSupport, openTerms, rate, share, toast],
  );
}

// Puts up the menus and answers them. Two holders at once would answer every command twice, so a covered one lets go, and
// puts its own menus back when it is uncovered.
export function useHoldMacMenus(groups: readonly MacMenuGroup[], run: (id: string, window?: AppWindow) => void, isHolding: boolean): void {
  useEffect(() => {
    if (isHolding) macShell.setMenus(groups);
  }, [groups, isHolding]);
  useEffect(() => (isHolding ? onMacShell("onCommand", ({ id, window }) => run(id, window)) : undefined), [isHolding, run]);
}

// The menu bar before there is a chat: everything listed, and only these commands on.
export function useMacFirstRunMenuBar(): void {
  const run = useMacAppCommands();
  const groups = useMemo(() => macMenuBar(firstRunMenuState(CHANNELS)), []);
  useHoldMacMenus(groups, run, true);
}
