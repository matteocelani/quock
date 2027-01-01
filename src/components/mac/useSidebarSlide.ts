// The page and the chats list follow the system's sidebar as it slides in and out. AppKit moves only its own panel, so
// the same curve runs here, from the moment the panel left.

import { useEffect, useRef, useState } from "react";
import type { ViewStyle } from "react-native";
import { Easing, useAnimatedStyle, useSharedValue, withTiming, type AnimatedStyle, type SharedValue } from "react-native-reanimated";
import { macWindow } from "@/lib/design/tokens/components/mac";
import { useDevice } from "@/lib/device/DeviceProvider";
import { onMacShell } from "@/lib/mac/macShell";

const { slideMs, slideRate } = macWindow;

interface Track {
  from: SharedValue<number>;
  to: SharedValue<number>;
}

// What is left of the way after a share of the slide: a spring with no bounce, as the system's own.
function wayLeft(share: number): number {
  "worklet";
  const x = (slideRate * slideMs * share) / 1000;
  return share >= 1 ? 0 : (1 + x) * Math.exp(-x);
}

function placeOn({ from, to }: Track, share: number): number {
  "worklet";
  return to.value + (from.value - to.value) * wayLeft(share);
}

export interface SidebarSlide {
  pageStyle: AnimatedStyle<ViewStyle>;
  panelStyle: AnimatedStyle<ViewStyle>;
  // Stays true until a panel that is leaving has gone.
  isPanelShown: boolean;
}

export function useSidebarSlide(): SidebarSlide {
  const { pane, sidebar } = useDevice();
  const offscreen = -(sidebar.width + sidebar.inset);
  const page: Track = { from: useSharedValue(pane.x), to: useSharedValue(pane.x) };
  const panelAt = sidebar.isHidden ? offscreen : 0;
  const panel: Track = { from: useSharedValue(panelAt), to: useSharedValue(panelAt) };
  const share = useSharedValue<number>(1);
  const [isLeaving, setIsLeaving] = useState<boolean>(false);
  const wasVisible = useRef<boolean>(!sidebar.isHidden);
  const tracks = useRef({ page, panel });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onMacShell("onSidebar", ({ width, inset, isVisible, isOverlay, startedAt }) => {
      const moving = tracks.current;
      const ends = { page: isVisible && !isOverlay ? width + inset * 2 : 0, panel: isVisible ? 0 : -(width + inset) };
      // Dragging its edge or the window's moves the page with the pointer.
      const isSliding = isVisible !== wasVisible.current;
      wasVisible.current = isVisible;
      const at = share.value;
      for (const name of ["page", "panel"] as const) {
        const track = moving[name];
        track.from.value = isSliding ? placeOn(track, at) : ends[name];
        track.to.value = ends[name];
      }
      if (!isSliding) return;
      const late = Math.min(Math.max(Date.now() - (startedAt ?? Date.now()), 0), slideMs);
      share.value = late / slideMs;
      share.value = withTiming(1, { duration: slideMs - late, easing: Easing.linear });
      clearTimeout(timer);
      setIsLeaving(!isVisible);
      if (!isVisible) timer = setTimeout(() => setIsLeaving(false), slideMs);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [share]);
  // Read from the window once it is there, and after a resize nobody reported.
  useEffect(() => {
    if (share.value < 1) return;
    const moving = tracks.current;
    for (const [track, at] of [[moving.page, pane.x], [moving.panel, panelAt]] as const) {
      track.from.value = at;
      track.to.value = at;
    }
    wasVisible.current = !sidebar.isHidden;
  }, [pane.x, panelAt, share, sidebar.isHidden]);
  const pageStyle = useAnimatedStyle(() => ({ left: placeOn(page, share.value) }));
  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: placeOn(panel, share.value) }] }));
  return { pageStyle, panelStyle, isPanelShown: !sidebar.isHidden || isLeaving };
}
