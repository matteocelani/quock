// An unknown quock:// link on the Mac: the chats as they were, and an alert that says why it is not what was asked for.

import React, { useEffect } from "react";
import { MacBackToChats } from "@/components/mac/MacBackToChats";
import { macAlert } from "@/lib/mac/macAlert";

export function MacLinkFailed(): React.ReactElement {
  useEffect(() => macAlert("This link can’t be opened", "It may be incomplete, or made for a newer version of Quock."), []);
  return <MacBackToChats />;
}
