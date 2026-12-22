// A control part dragged by one finger (the switch knob, the segmented selection), on React Native's own touch events
// so the control's Pressable keeps its taps. A drag starts past a few points; a press that became a drag is not a tap.

import { useCallback, useRef } from "react";
import type { GestureResponderEvent } from "react-native";
import { componentLayout } from "@/lib/design/tokens";
import { flickSpeed, trimTrail, type TrailPoint } from "@/lib/geometry/flick";

const LENS = componentLayout.controlLens;

export interface LensDragEnd {
  // How far the finger went along the control, points.
  dx: number;
  // Points per millisecond as it left; zero for a slow release.
  speed: number;
}

export interface LensDragOptions {
  isEnabled: boolean;
  // The finger landed, at this page point.
  onHold: (pageX: number) => void;
  // Past the slop, every move: how far the finger has gone since it landed. False when the part does not follow
  // this press (it landed elsewhere), so the press stays a tap.
  onDrag: (dx: number) => boolean;
  // Let go after a drag. A press that never dragged ends in `onLetGo` alone, and its tap stays the Pressable's.
  onDrop: (end: LensDragEnd) => void;
  // Let go, however: lifted, dropped or taken by a scroll.
  onLetGo: () => void;
}

export interface LensDragHandle {
  onTouchStart: (e: GestureResponderEvent) => void;
  onTouchMove: (e: GestureResponderEvent) => void;
  onTouchEnd: (e: GestureResponderEvent) => void;
  onTouchCancel: () => void;
  // The last press became a drag, so its tap must not also toggle.
  wasDragged: () => boolean;
}

interface Hold {
  id: string;
  x: number;
  trail: TrailPoint[];
}

export function useLensDrag({
  isEnabled,
  onHold,
  onDrag,
  onDrop,
  onLetGo,
}: LensDragOptions): LensDragHandle {
  const hold = useRef<Hold | null>(null);
  // Kept just past the release, which the Pressable's tap may follow; then cleared, so a later activation with no
  // touch (VoiceOver, a keyboard) still works.
  const isDragged = useRef(false);
  // Read live: a control disabled mid-drag lets the drag go without deciding anything.
  const isEnabledRef = useRef(isEnabled);
  isEnabledRef.current = isEnabled;
  const onTouchStart = useCallback(
    (e: GestureResponderEvent): void => {
      // A second finger down keeps the first one's hold.
      if (!isEnabled || hold.current !== null) return;
      const { identifier, pageX, timestamp } = e.nativeEvent;
      hold.current = {
        id: String(identifier),
        x: pageX,
        trail: [{ x: pageX, t: timestamp }],
      };
      isDragged.current = false;
      onHold(pageX);
    },
    [isEnabled, onHold],
  );
  const onTouchMove = useCallback(
    (e: GestureResponderEvent): void => {
      const from = hold.current;
      if (from === null) return;
      const finger = e.nativeEvent.touches.find(
        (t) => String(t.identifier) === from.id,
      );
      if (finger === undefined) return;
      hold.current = {
        ...from,
        trail: trimTrail(
          [...from.trail, { x: finger.pageX, t: e.nativeEvent.timestamp }],
          e.nativeEvent.timestamp,
        ),
      };
      const dx = finger.pageX - from.x;
      if (!isDragged.current && Math.abs(dx) < LENS.dragSlop) return;
      if (!isEnabledRef.current) return;
      if (onDrag(dx)) isDragged.current = true;
    },
    [onDrag],
  );
  const release = useCallback((): void => {
    hold.current = null;
    onLetGo();
    setTimeout(() => {
      if (hold.current === null) isDragged.current = false;
    }, 0);
  }, [onLetGo]);
  const onTouchEnd = useCallback(
    (e: GestureResponderEvent): void => {
      const from = hold.current;
      const finger =
        from === null
          ? undefined
          : e.nativeEvent.changedTouches.find(
              (t) => String(t.identifier) === from.id,
            );
      // Another finger lifting leaves the hold as it is.
      if (from === null || finger === undefined) return;
      if (isDragged.current && isEnabledRef.current)
        onDrop({
          dx: finger.pageX - from.x,
          speed: flickSpeed(
            // The release itself ends the trail: a finger that paused before lifting left slowly.
            trimTrail(
              [...from.trail, { x: finger.pageX, t: e.nativeEvent.timestamp }],
              e.nativeEvent.timestamp,
            ),
          ),
        });
      release();
    },
    [onDrop, release],
  );
  // A cancel may name only one of the fingers (Android), and a scroll that takes the touch drops the drag.
  const onTouchCancel = useCallback((): void => {
    if (hold.current !== null) release();
  }, [release]);
  const wasDragged = useCallback((): boolean => isDragged.current, []);
  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel, wasDragged };
}
