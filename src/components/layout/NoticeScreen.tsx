// A whole screen that only says something (System: storage error, link can't be opened): the page, its state centred,
// and the header floating over it when the screen keeps one.

import React from "react";
import { View } from "react-native";
import { StateView, type StateContent } from "@/components/patterns/StateView";

export interface NoticeScreenProps extends StateContent {
  header?: React.ReactNode;
}

export function NoticeScreen({ header, ...state }: NoticeScreenProps): React.ReactElement {
  return (
    <View className="flex-1 bg-background">
      <StateView layout="screen" {...state} />
      {header}
    </View>
  );
}
