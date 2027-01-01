// An unknown quock:// link: the shared notice instead of Expo Router's "Unmatched Route" page. One tap starts a new chat.

import React from "react";
import { MacLinkFailed } from "@/components/mac/MacLinkFailed";
import { LinkFailedScreen } from "@/components/system/LinkFailedScreen";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";

export default function NotFound(): React.ReactElement {
  return IS_MAC_BUILD ? <MacLinkFailed /> : <LinkFailedScreen />;
}
