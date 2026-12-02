// Dev only: mounts one named frame with mock data inside the real providers, so a screen can be compared with its design frame.

import React from "react";
import { Text, View } from "react-native";
import { PREVIEW } from "@/components/dev/current";

type PreviewMap = Record<string, () => React.ReactElement>;
interface PreviewModule {
  previews?: PreviewMap;
}
// Each area file in ./previews exports `previews`, keyed by the frame's exact name.
const context = require.context("./previews", false, /\.tsx$/);

export function PreviewHost(): React.ReactElement {
  const [area, ...rest] = PREVIEW.split("/");
  const name = rest.join("/");
  const key = context.keys().find((k) => k.endsWith(`/${area}.tsx`));
  const mod = key ? (context(key) as PreviewModule) : undefined;
  const render = mod?.previews?.[name];
  if (!render) {
    const known = mod?.previews ? Object.keys(mod.previews).join(", ") : "no such area";
    return (
      <View className="flex-1 items-center justify-center bg-background px-6">
        <Text className="text-foreground">{`No preview "${PREVIEW}". Known: ${known}`}</Text>
      </View>
    );
  }
  return render();
}
