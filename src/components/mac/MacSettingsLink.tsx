// The phone's Settings are pages with an address. On the Mac a link to one opens the Settings window.

import React, { useEffect } from "react";
import { MacBackToChats } from "@/components/mac/MacBackToChats";
import { macShell } from "@/lib/mac/macShell";

export function MacSettingsLink(): React.ReactElement {
  useEffect(() => macShell.openSettings(), []);
  return <MacBackToChats />;
}
