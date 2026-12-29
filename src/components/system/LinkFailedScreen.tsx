// An unknown quock:// link: the shared notice under the chat header instead of Expo Router's "Unmatched Route" page.
// The route sits outside the chat section, so each header control first opens a new chat, then does its own part.

import { useRouter } from "expo-router";
import Link2Off from "lucide-react-native/icons/link-2-off";
import React, { useCallback } from "react";
import { NoticeScreen } from "@/components/layout/NoticeScreen";
import { FloatingHeaderView } from "@/components/layout/FloatingHeader";
import { isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useShellStore } from "@/lib/stores/shell.store";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useChatModel } from "@/modules/models/hooks/useChatModel";

const noop = (): void => undefined;

// design: 70-system.html#System · link can't be opened
export function LinkFailedScreen(): React.ReactElement {
  const router = useRouter();
  const openChatHistory = useShellStore((s) => s.openSidebar);
  const openPicker = useOverlayStore((s) => s.openModelPicker);
  const { model } = useChatModel(null);
  const handleNewChat = useCallback((): void => {
    router.replace("/c");
  }, [router]);
  const handleOpenChats = useCallback((): void => {
    router.replace("/c");
    openChatHistory();
  }, [openChatHistory, router]);
  const handleOpenModelPicker = useCallback((): void => {
    router.replace("/c");
    openPicker("current");
  }, [openPicker, router]);
  return (
    <NoticeScreen
      icon={Link2Off}
      title="This link can’t be opened"
      message="It may be incomplete, or made for a newer version of Quock."
      actions={[{ label: "New Chat", onPress: handleNewChat }]}
      header={
        <FloatingHeaderView
          modelName={model ? formatModelName(model.name) : null}
          isOnDevice={model?.isOnDevice === true}
          isAppleIntelligence={model !== null && isAppleIntelligenceModel(model.name)}
          isNewChat={false}
          isChatPending={false}
          hasNoChat
          onOpenChats={handleOpenChats}
          onOpenModelPicker={handleOpenModelPicker}
          onMore={noop}
          onNewChat={handleNewChat}
        />
      }
    />
  );
}
