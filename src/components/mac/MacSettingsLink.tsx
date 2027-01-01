// The phone's Settings are pages with an address. On the Mac a link to one opens the Settings window, on the page's pane.

import { useNavigation } from "expo-router";
import React, { useLayoutEffect } from "react";
import { MacBackToChats } from "@/components/mac/MacBackToChats";
import { openMacSettings } from "@/lib/mac/openMacSettings";
import type { MacSettingsPane } from "@/lib/stores/macPrefs.store";

const PANE_OF_PAGE: ReadonlyMap<string, MacSettingsPane> = new Map([
  ["ollama", "ollama"],
  ["account", "ollama"],
  ["memory", "memory"],
  ["text-actions", "textActions"],
  ["ai-data", "privacy"],
]);

// What the router holds of a page whose navigator never mounts: a state when the link starts the app, else parameters.
interface SettingsRoute {
  name: string;
  state?: { routes: readonly { name: string }[] };
  params?: { screen?: string };
}

export function MacSettingsLink(): React.ReactElement {
  const navigation = useNavigation();
  // Before the effect that goes back to the chats. Not the pathname: started by a link, it never names the page.
  useLayoutEffect(() => {
    const routes: readonly SettingsRoute[] = navigation.getState()?.routes ?? [];
    const route = routes.find(({ name }) => name === "settings");
    const page = route?.state?.routes[0]?.name ?? route?.params?.screen ?? "";
    openMacSettings(PANE_OF_PAGE.get(page.split("/")[0] ?? ""));
  }, [navigation]);
  return <MacBackToChats />;
}
