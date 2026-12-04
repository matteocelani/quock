// An unknown quock:// link: the shared notice instead of Expo Router's "Unmatched Route" page. One tap starts a new chat.

import React from "react";
import { LinkFailedScreen } from "@/components/system/LinkFailedScreen";

export default function NotFound(): React.ReactElement {
  return <LinkFailedScreen />;
}
