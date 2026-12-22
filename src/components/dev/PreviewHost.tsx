/// <reference types="expo/types" />
// Dev only: mounts one named frame with mock data inside the real providers, so a screen can be compared with its design frame.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { LogBox, Text, View } from "react-native";
import { PREVIEW } from "@/components/dev/current";
import { DEVICES, type DeviceFrame } from "@/lib/device/devices";
import { SimulatedDeviceProvider, useDevice } from "@/lib/device/DeviceProvider";
import { useShellStore } from "@/lib/stores/shell.store";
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
  // Dismissed through the store's own action, so each toast's pending timer is cleared with it.
  const toasts = useToastStore.getState();
  toasts.items.forEach((item) => toasts.dismiss(item.id));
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

interface SplitPreview {
  deviceName: string | null;
  frame: string;
}
// `@<device row>/<area>/<frame>` draws the frame as that DEVICES row, e.g. `@iPad Pro 13" landscape/home/Home · empty`.
function splitDevice(preview: string): SplitPreview {
  if (!preview.startsWith("@")) return { deviceName: null, frame: preview };
  const slash = preview.indexOf("/");
  return { deviceName: preview.slice(1, slash), frame: preview.slice(slash + 1) };
}

export function PreviewHost(): React.ReactElement {
  resetVolatileStores(useWindowStores());
  const { deviceName, frame } = splitDevice(PREVIEW);
  const device = deviceName === null ? null : DEVICES.find((d) => d.name === deviceName);
  if (device === undefined) {
    return <PreviewMessage text={`No device "${deviceName ?? ""}". Known: ${DEVICES.map((d) => d.name).join(", ")}`} />;
  }
  const [area, ...rest] = frame.split("/");
  const name = rest.join("/");
  const key = context.keys().find((k) => k.endsWith(`/${area}.tsx`));
  const mod = key ? (context(key) as PreviewModule) : undefined;
  const render = mod?.previews?.[name];
  if (!render) {
    const known = mod?.previews ? Object.keys(mod.previews).join(", ") : "no such area";
    return <PreviewMessage text={`No preview "${frame}". Known: ${known}`} />;
  }
  const content = <PreviewQueries key={PREVIEW}>{render()}</PreviewQueries>;
  return device === null ? content : <DeviceStage device={device}>{content}</DeviceStage>;
}

interface PreviewMessageProps {
  text: string;
}
function PreviewMessage({ text }: PreviewMessageProps): React.ReactElement {
  return (
    <View className="flex-1 items-center justify-center bg-background px-6">
      <Text className="text-foreground">{text}</Text>
    </View>
  );
}

interface DeviceStageProps {
  device: DeviceFrame;
  children: React.ReactNode;
}
// The device's window drawn at its own size, scaled down to fit the simulator's screen and centred on it.
function DeviceStage({ device, children }: DeviceStageProps): React.ReactElement {
  const screen = useDevice().window;
  const isSidebarHidden = useShellStore((s) => s.isSidebarHidden);
  const input = React.useMemo(() => ({ ...device.input, isSidebarHidden }), [device, isSidebarHidden]);
  const { width, height } = device.input.window;
  const scale = Math.min(screen.width / width, screen.height / height);
  return (
    <View className="flex-1 items-center justify-center overflow-hidden bg-fill-secondary">
      <View className="overflow-hidden" style={{ width, height, transform: [{ scale }] }}>
        <SimulatedDeviceProvider input={input}>{children}</SimulatedDeviceProvider>
      </View>
    </View>
  );
}

interface PreviewQueriesProps {
  children: React.ReactElement;
}
// A fresh cache per preview that never refetches: seeded data must stay what the frame draws, never the real database.
function PreviewQueries({ children }: PreviewQueriesProps): React.ReactElement {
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
