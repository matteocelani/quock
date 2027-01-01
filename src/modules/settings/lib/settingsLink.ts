// A quock:// link into Settings while Quock runs. The router answers one by going back to Settings, and when the page waits
// drawn ahead (usePreloadSettings) it finds it, goes back to nothing and drops the link: this opens it instead.

import { router, type Href } from "expo-router";

const SETTINGS_LINK = /^[a-z][a-z0-9+.-]*:\/\/\/?(settings(?:[/?#].*)?)$/i;

interface SystemLink {
  path: string;
  initial: boolean;
}

// Null once the link is dealt with here; otherwise the router goes on with it.
export function redirectSettingsLink({ path, initial }: SystemLink): string | null {
  const page = initial ? undefined : SETTINGS_LINK.exec(path)?.[1];
  if (page === undefined) return path;
  router.navigate(`/${page}` as Href);
  return null;
}
