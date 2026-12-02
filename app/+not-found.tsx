// An unknown quock:// link: the shared notice instead of Expo Router's "Unmatched Route" page. One tap starts a new chat.

import { useRouter } from "expo-router";
import Link2Off from "lucide-react-native/icons/link-2-off";
import React from "react";
import { NoticeScreen } from "@/components/global/NoticeScreen";

export default function NotFound(): React.ReactElement {
  const router = useRouter();
  return (
    <NoticeScreen
      icon={Link2Off}
      title="This link can’t be opened"
      body="It may be incomplete, or made for a newer version of Quock."
      actionLabel="New Chat"
      onAction={(): void => router.replace("/c")}
    />
  );
}
