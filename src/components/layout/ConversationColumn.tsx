// Centres the conversation in a reading column on regular width; on a phone it renders its children untouched.

import React from "react";
import { View } from "react-native";
import { regularLayout } from "@/lib/design/tokens";
import { useLayout } from "@/lib/hooks/useLayout";

export interface ConversationColumnProps {
  children: React.ReactNode;
}

export function ConversationColumn({ children }: ConversationColumnProps): React.ReactElement {
  const { isRegular } = useLayout();
  if (!isRegular) return <>{children}</>;
  return (
    <View
      style={{
        flex: 1,
        width: "100%",
        maxWidth: regularLayout.readingColumnMaxWidth,
        alignSelf: "center",
      }}
    >
      {children}
    </View>
  );
}
