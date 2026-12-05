// Shown when the chat database cannot be opened: nothing is mounted yet, so no header, and the one action retries the open.

import HardDrive from "lucide-react-native/icons/hard-drive";
import React from "react";
import { NoticeScreen } from "@/components/layout/NoticeScreen";
import { deviceNoun } from "@/lib/device/idiom";

export interface StorageErrorScreenProps {
  onRetry: () => void;
}

// design: 70-system.html#System · storage error (proposal)
export function StorageErrorScreen({
  onRetry,
}: StorageErrorScreenProps): React.ReactElement {
  return (
    <NoticeScreen
      icon={HardDrive}
      title="Couldn’t open your chats"
      message={`Your ${deviceNoun()} may be low on space. Free some up, then try again.`}
      actions={[{ label: "Try Again", onPress: onRetry }]}
    />
  );
}
