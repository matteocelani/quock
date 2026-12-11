// Dev only: the regression probes of the system glass lab. Each pins a case that once drew the material blank (an
// ancestor fading in, a layout entrance, glass over another material, an empty first layout).

import { BlurView } from "expo-blur";
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { GlassOrb } from "@/components/ui/GlassOrb";

const ANCESTOR_DIP_MS = 900;
const ANCESTOR_ENTER_MS = 600;
const ENTERING_DELAY_MS = 800;
const ENTERING_FADE_MS = 300;
const GROW_DELAY_MS = 600;

export function LabTag({ text }: { text: string }): React.ReactElement {
  return (
    <View
      style={{
        backgroundColor: "rgba(0,0,0,0.55)",
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
        alignSelf: "flex-start",
        marginBottom: 6,
      }}
    >
      <Text style={{ color: "#FFF", fontSize: 11, fontWeight: "600" }}>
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
        withTiming(0.3, { duration: ANCESTOR_DIP_MS }),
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
    transform: [{ scale: 0.8 + 0.2 * grow.value }],
  }));
  const cell = (label: string): React.ReactElement => (
    <GlassOrb variant="regular" borderRadius={16}>
      <View
        style={{
          width: 96,
          height: 56,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: "600" }}>{label}</Text>
      </View>
    </GlassOrb>
  );
  return (
    <View>
      <LabTag text="Ancestor · fade-in · scale-in · dip 1→0.3→1" />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Animated.View style={fadeStyle}>{cell("fade")}</Animated.View>
        <Animated.View style={growStyle}>{cell("scale")}</Animated.View>
        <Animated.View style={dipStyle}>{cell("dip")}</Animated.View>
      </View>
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
    <GlassOrb variant="regular" borderRadius={28}>
      {isScroll ? (
        <ScrollView
          scrollEnabled={false}
          contentContainerStyle={{ padding: 18 }}
        >
          <Text style={{ fontSize: 13, fontWeight: "600" }}>{label}</Text>
        </ScrollView>
      ) : (
        <View style={{ padding: 18 }}>
          <Text style={{ fontSize: 13, fontWeight: "600" }}>{label}</Text>
        </View>
      )}
    </GlassOrb>
  );
  return (
    <View>
      <LabTag text="Entering FadeIn · scroll child · both · at launch" />
      <View style={{ flexDirection: "row", gap: 10, height: 60 }}>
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
      </View>
    </View>
  );
}

// Diagnoses glass over another material: the composer's panel sits on ScrollEdgeBlur's BlurView.
export function OverBlurProbe(): React.ReactElement {
  const cell = (label: string): React.ReactElement => (
    <GlassOrb variant="regular" borderRadius={20}>
      <View
        style={{
          width: 120,
          height: 50,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: "600" }}>{label}</Text>
      </View>
    </GlassOrb>
  );
  return (
    <View>
      <LabTag text="over BlurView · over solid wash" />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ padding: 12 }}>
          <BlurView
            intensity={60}
            tint="light"
            style={StyleSheet.absoluteFill}
          />
          {cell("on blur")}
        </View>
        <View style={{ padding: 12, backgroundColor: "#F2F2F7" }}>
          {cell("on wash")}
        </View>
      </View>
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
      <LabTag text="Grows from 0×0 after 600ms" />
      <GlassOrb variant="regular" borderRadius={22}>
        <View
          style={{
            width: size * 220,
            height: size * 60,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {size > 0 ? (
            <Text style={{ fontSize: 13, fontWeight: "600" }}>grown</Text>
          ) : null}
        </View>
      </GlassOrb>
    </View>
  );
}
