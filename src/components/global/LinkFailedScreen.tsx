// An unknown quock:// link: the shared notice under the chat header instead of Expo Router's "Unmatched Route" page.
// The route sits outside the chat section, so each header control first opens a new chat, then does its own part.

import { useRouter } from "expo-router";
import Link2Off from "lucide-react-native/icons/link-2-off";
import React, { useCallback } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NoticeScreen } from "@/components/global/NoticeScreen";
import { FloatingHeaderView } from "@/components/layout/FloatingHeader";
import { componentLayout } from "@/lib/design/tokens";
import { useUIStore } from "@/lib/stores/ui.store";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useChatModel } from "@/modules/models/hooks/useChatModel";

const noop = (): void => undefined;

// design: 70-system.html#System · link can't be opened
export function LinkFailedScreen(): React.ReactElement {
  const router = useRouter();
  const openChatHistory = useUIStore((s) => s.openChatHistory);
  const openModelPicker = useUIStore((s) => s.openModelPicker);
  const { model } = useChatModel(null);
  const insets = useSafeAreaInsets();
  const headerBottom = insets.top + componentLayout.floatingHeader.topGap + componentLayout.floatingHeader.orbHeight;
  const handleNewChat = useCallback((): void => {
    router.replace("/c");
  }, [router]);
  const handleOpenChats = useCallback((): void => {
    router.replace("/c");
    openChatHistory();
  }, [openChatHistory, router]);
  const handleOpenModelPicker = useCallback((): void => {
    router.replace("/c");
    openModelPicker();
  }, [openModelPicker, router]);
  return (
    <View className="flex-1 bg-background">
      <NoticeScreen
        icon={Link2Off}
        title="This link can’t be opened"
        body="It may be incomplete, or made for a newer version of Quock."
        actionLabel="New Chat"
        onAction={handleNewChat}
        topInset={headerBottom}
      />
      <FloatingHeaderView
        modelName={model ? formatModelName(model.name) : null}
        isOnDevice={model?.isOnDevice === true}
        isNewChat={false}
        isChatPending={false}
        hasNoChat
        onOpenChats={handleOpenChats}
        onOpenModelPicker={handleOpenModelPicker}
        onMore={noop}
        onNewChat={handleNewChat}
      />
    </View>
  );
}
