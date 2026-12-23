// Dev only: the regression probes of the system glass lab. Each pins a case that once drew the material blank (an
// ancestor fading in, a layout entrance, glass over another material, an empty first layout).

import { BlurView } from "expo-blur";
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";

const ANCESTOR_DIP_MS = 900;
const ANCESTOR_ENTER_MS = 600;
const ENTERING_DELAY_MS = 800;
const ENTERING_FADE_MS = 300;
const GROW_DELAY_MS = 600;
const GROW_WIDTH = 220;
const GROW_HEIGHT = 60;
const ANCESTOR_DIP_OPACITY = 0.3;
const ANCESTOR_GROW_FROM_SCALE = 0.8;
// The probes' own diagnostic shapes, not copies of a shipped surface's radius.
const ANCESTOR_CELL_RADIUS = 16;
const ENTERING_BOX_RADIUS = 28;
const OVER_BLUR_CELL_RADIUS = 20;
const GROW_RADIUS = 22;

interface LabTagProps {
  text: string;
}

export function LabTag({ text }: LabTagProps): React.ReactElement {
  return (
    <View className="mb-1.5 self-start rounded-md bg-fill-secondary px-1.5 py-0.5">
      <Text variant="caption2" weight="semibold">
        {text}
      </Text>
    </View>
  );
}

// Diagnoses how the system material behaves under an ancestor that fades or scales, as MenuLayer and ToastViewport do.
export function AncestorProbe(): React.ReactElement {
  const fade = useSharedValue(0);
  const grow = useSharedValue(0);
  const dip = useSharedValue(1);
  useEffect(() => {
    dip.value = withRepeat(
      withSequence(
        withTiming(ANCESTOR_DIP_OPACITY, { duration: ANCESTOR_DIP_MS }),
        withTiming(1, { duration: ANCESTOR_DIP_MS }),
      ),
      -1,
    );
    fade.value = withTiming(1, { duration: ANCESTOR_ENTER_MS });
    grow.value = withTiming(1, { duration: ANCESTOR_ENTER_MS });
  }, [fade, grow, dip]);
  const dipStyle = useAnimatedStyle(() => ({ opacity: dip.value }));
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const growStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ANCESTOR_GROW_FROM_SCALE + (1 - ANCESTOR_GROW_FROM_SCALE) * grow.value }],
  }));
  const cell = (label: string): React.ReactElement => (
    <GlassOrb variant="regular" borderRadius={ANCESTOR_CELL_RADIUS}>
      <View className="h-15 w-25 items-center justify-center">
        <Text variant="footnote" weight="semibold">
          {label}
        </Text>
      </View>
    </GlassOrb>
  );
  return (
    <View>
      <LabTag text="Ancestor · fade-in · scale-in · dip 1→0.3→1" />
      <HStack gap={10}>
        <Animated.View style={fadeStyle}>{cell("fade")}</Animated.View>
        <Animated.View style={growStyle}>{cell("scale")}</Animated.View>
        <Animated.View style={dipStyle}>{cell("dip")}</Animated.View>
      </HStack>
    </View>
  );
}

// Diagnoses the + panel: a layout-animation entrance, and a ScrollView as the glass's child.
export function EnteringProbe(): React.ReactElement {
  const [isShown, setIsShown] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setIsShown(true), ENTERING_DELAY_MS);
    return () => clearTimeout(id);
  }, []);
  const box = (label: string, isScroll: boolean): React.ReactElement => (
    <GlassOrb variant="regular" borderRadius={ENTERING_BOX_RADIUS}>
      {isScroll ? (
        <ScrollView scrollEnabled={false} contentContainerClassName="p-4.5">
          <Text variant="footnote" weight="semibold">
            {label}
          </Text>
        </ScrollView>
      ) : (
        <View className="p-4.5">
          <Text variant="footnote" weight="semibold">
            {label}
          </Text>
        </View>
      )}
    </GlassOrb>
  );
  return (
    <View>
      <LabTag text="Entering FadeIn · scroll child · both · at launch" />
      <HStack gap={10} className="h-15">
        {isShown ? (
          <Animated.View entering={FadeIn.duration(ENTERING_FADE_MS)}>
            {box("entering", false)}
          </Animated.View>
        ) : null}
        {box("scroll", true)}
        {isShown ? (
          <Animated.View entering={FadeIn.duration(ENTERING_FADE_MS)}>
            {box("both", true)}
          </Animated.View>
        ) : null}
        <Animated.View entering={FadeIn.duration(ENTERING_FADE_MS)}>
          {box("at launch", false)}
        </Animated.View>
      </HStack>
    </View>
  );
}

// Diagnoses glass over another material: the composer's panel sits on ScrollEdgeBlur's BlurView.
export function OverBlurProbe(): React.ReactElement {
  const cell = (label: string): React.ReactElement => (
    <GlassOrb variant="regular" borderRadius={OVER_BLUR_CELL_RADIUS}>
      <View className="h-13 w-36 items-center justify-center">
        <Text variant="footnote" weight="semibold">
          {label}
        </Text>
      </View>
    </GlassOrb>
  );
  return (
    <View>
      <LabTag text="over BlurView · over solid wash" />
      <HStack gap={10}>
        <View className="p-3">
          <BlurView
            intensity={componentLayout.scrollEdgeBlur.intensity}
            tint="light"
            style={StyleSheet.absoluteFill}
          />
          {cell("on blur")}
        </View>
        <View className="bg-background p-3">{cell("on wash")}</View>
      </HStack>
    </View>
  );
}

// Diagnoses glass whose first layout is empty: at launch a panel can mount at 0×0 before its column is measured.
export function GrowProbe(): React.ReactElement {
  const [size, setSize] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setSize(1), GROW_DELAY_MS);
    return () => clearTimeout(id);
  }, []);
  return (
    <View>
      <LabTag text={`Grows from 0×0 after ${GROW_DELAY_MS}ms`} />
      <GlassOrb variant="regular" borderRadius={GROW_RADIUS}>
        <View
          className="items-center justify-center"
          style={{ width: size * GROW_WIDTH, height: size * GROW_HEIGHT }}
        >
          {size > 0 ? (
            <Text variant="footnote" weight="semibold">
              grown
            </Text>
          ) : null}
        </View>
      </GlassOrb>
    </View>
  );
}
