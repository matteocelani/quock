/// <reference types="expo/types" />
// Dev only: mounts one named frame with mock data inside the real providers, so a screen can be compared with its design frame.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { LogBox, Text, View } from "react-native";
import { PREVIEW } from "@/components/dev/current";
import { resetPreviewFlags } from "@/lib/dev/previewFlags";
import { useToastStore } from "@/lib/stores/toast.store";
import type { WindowStores } from "@/lib/contexts/WindowStoresContext";
import { useWindowStores } from "@/lib/contexts/WindowStoresContext";

let lastReset = "";
// Runs in render, before any preview effect, so a toast or sheet left by the previous preview never leaks into this one.
function resetVolatileStores({ shell, overlay }: WindowStores): void {
  // The dev warning banner would sit over the composer in every screenshot.
  LogBox.ignoreAllLogs(true);
  if (lastReset === PREVIEW) return;
  lastReset = PREVIEW;
  useToastStore.setState({ items: [] });
  // A previous preview's stand-ins would otherwise reach this one: its unmount cleanup runs after this render.
  resetPreviewFlags();
  shell.setState(shell.getInitialState(), true);
  overlay.setState(overlay.getInitialState(), true);
}

type PreviewMap = Record<string, () => React.ReactElement>;
interface PreviewModule {
  previews?: PreviewMap;
}
// Each area file in ./previews exports `previews`, keyed by the frame's exact name.
const context = require.context("./previews", false, /\.tsx$/);

export function PreviewHost(): React.ReactElement {
  resetVolatileStores(useWindowStores());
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
  return <PreviewQueries key={PREVIEW}>{render()}</PreviewQueries>;
}

// A fresh cache per preview that never refetches: seeded data must stay what the frame draws, never the real database.
function PreviewQueries({ children }: { children: React.ReactElement }): React.ReactElement {
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnMount: false, refetchOnWindowFocus: false, refetchOnReconnect: false },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
