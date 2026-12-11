// Dev only: the system glass lab. A loud backdrop scrolls under every glass so refraction and the press can be judged; the
// regression probes below it live in ../glassProbes.

import Menu from "lucide-react-native/icons/menu";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import {
  AncestorProbe,
  EnteringProbe,
  GrowProbe,
  LabTag,
  OverBlurProbe,
} from "@/components/dev/glassProbes";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Icon } from "@/components/ui/Icon";
import { isNativeGlassSupported } from "@/lib/native/NativeGlass";

const STRIPES = [
  "#FF3B30",
  "#FF9500",
  "#FFCC00",
  "#34C759",
  "#00C7BE",
  "#007AFF",
  "#5856D6",
  "#AF52DE",
  "#FF2D55",
];
const ORB = 48;

function StripeBackdrop(): React.ReactElement {
  const rows = Array.from({ length: 40 }, (_, i) => i);
  return (
    <ScrollView
      style={StyleSheet.absoluteFill}
      contentContainerStyle={{ paddingTop: 40 }}
    >
      {rows.map((i) => (
        <View
          key={i}
          style={{
            height: 70,
            backgroundColor:
              i % 3 === 2 ? "#FFFFFF" : STRIPES[i % STRIPES.length],
            justifyContent: "center",
            paddingHorizontal: 16,
          }}
        >
          <Text
            style={{
              fontSize: 28,
              fontWeight: "800",
              color: i % 3 === 2 ? "#111" : "#FFF",
            }}
          >
            Liquid glass row {i + 1}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

function OrbsCompare(): React.ReactElement {
  const [taps, setTaps] = useState(0);
  return (
    <View>
      <LabTag text={`regular · clear · tinted · taps ${taps}`} />
      <View style={{ flexDirection: "row", gap: 16 }}>
        <GlassOrb
          variant="regular"
          isInteractive
          onPress={() => setTaps((n) => n + 1)}
          accessibilityLabel="System"
          testID="glass-system-orb"
        >
          <View
            style={{
              width: ORB,
              height: ORB,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon icon={Menu} size="orb" />
          </View>
        </GlassOrb>
        <GlassOrb
          variant="clear"
          isInteractive
          onPress={() => undefined}
          accessibilityLabel="Clear"
        >
          <View
            style={{
              width: ORB,
              height: ORB,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon icon={Menu} size="orb" />
          </View>
        </GlassOrb>
        <GlassOrb
          variant="regular"
          tintColor="#0A84FF"
          isInteractive
          onPress={() => undefined}
          accessibilityLabel="Send"
        >
          <View
            style={{
              width: ORB,
              height: ORB,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon icon={ArrowUp} size="orb" color="#FFFFFF" />
          </View>
        </GlassOrb>
      </View>
    </View>
  );
}

function Lab(): React.ReactElement {
  return (
    <View style={{ flex: 1, backgroundColor: "#FFF" }}>
      <StripeBackdrop />
      <View
        pointerEvents="box-none"
        style={{ position: "absolute", top: 70, left: 20, right: 20, gap: 22 }}
      >
        <LabTag
          text={
            isNativeGlassSupported
              ? "native glass: ON"
              : "native glass: unavailable"
          }
        />
        <GrowProbe />
        <AncestorProbe />
        <EnteringProbe />
        <OverBlurProbe />
        <OrbsCompare />
      </View>
    </View>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  Lab: () => <Lab />,
};
