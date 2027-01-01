// The Mac's Models view. Only the Mac build leads here; anywhere else the address goes back to the chats.

import { Redirect } from "expo-router";
import React from "react";
import { MacModelsRoute } from "@/components/mac/MacModelsRoute";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";

export default function ModelsRoute(): React.ReactElement {
  return IS_MAC_BUILD ? <MacModelsRoute /> : <Redirect href="/c" />;
}
