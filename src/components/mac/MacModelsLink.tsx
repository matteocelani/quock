// The Models view of older builds had an address. A link kept from then opens the window that took its place.

import React, { useEffect } from "react";
import { MacBackToChats } from "@/components/mac/MacBackToChats";
import { macShell } from "@/lib/mac/macShell";

export function MacModelsLink(): React.ReactElement {
  useEffect(() => macShell.openModels(), []);
  return <MacBackToChats />;
}
