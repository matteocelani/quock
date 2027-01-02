// Leaves a route the Mac has no page for: back to the chat under it, or to a new one when a link to it started Quock. Not
// `Redirect`: a link pushes its route over the chats, and a replace there would leave a second chat section alive under it.

import { useRouter } from "expo-router";
import { useEffect } from "react";

export function MacBackToChats(): null {
  const router = useRouter();
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.dismissTo("/c");
  }, [router]);
  return null;
}
