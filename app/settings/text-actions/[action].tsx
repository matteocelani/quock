// Editor of one text action; an unknown action goes back to the list.

import { Redirect, useLocalSearchParams } from "expo-router";
import React from "react";
import { TextActionEditPage } from "@/components/settings/TextActionEditPage";
import { parseTextAction } from "@/modules/settings/lib/textActions";

export default function TextActionRoute(): React.ReactElement {
  const { action } = useLocalSearchParams<{ action?: string }>();
  const parsed = parseTextAction(action);
  if (parsed === null) return <Redirect href="/settings/text-actions" />;
  return <TextActionEditPage action={parsed} />;
}
