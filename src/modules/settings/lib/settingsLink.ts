// A quock:// link into Settings while Quock runs. The router answers one by going back to Settings, and when the page waits
// drawn ahead (usePreloadSettings) it finds it, goes back to nothing and drops the link: this opens it instead.

import { router, type Href } from "expo-router";
import { useEffect } from "react";

const SETTINGS_LINK = /^[a-z][a-z0-9+.-]*:\/\/\/?(settings(?:[/?#].*)?)$/i;
const SETTINGS_ROOT = /^settings\/?(?:[?#].*)?$/i;

interface SystemLink {
  path: string;
  initial: boolean;
}

// A link is answered outside React, so the open Settings says here that it is on screen.
let isSettingsOpen = false;

export function useSettingsOpenForLinks(isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen) return;
    isSettingsOpen = true;
    return (): void => {
      isSettingsOpen = false;
    };
  }, [isOpen]);
}

// Null once the link is dealt with here; otherwise the router goes on with it.
export function redirectSettingsLink({ path, initial }: SystemLink): string | null {
  const page = initial ? undefined : SETTINGS_LINK.exec(path)?.[1];
  if (page === undefined) return path;
  const href = `/${page}` as Href;
  // With Memory open, navigating to Settings would lay a second first page over it.
  if (isSettingsOpen && SETTINGS_ROOT.test(page)) router.dismissTo(href);
  else router.navigate(href);
  return null;
}
