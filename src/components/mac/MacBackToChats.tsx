// Leaves a route the Mac has no page for. Not `Redirect`: a link pushes its route over the chats, and a replace there would
// leave a second chat section alive under the new one.

import { useRouter } from "expo-router";
import { useEffect } from "react";

export function MacBackToChats(): null {
  const router = useRouter();
  useEffect(() => router.dismissTo("/c"), [router]);
  return null;
}
