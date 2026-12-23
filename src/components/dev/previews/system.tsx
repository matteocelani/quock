// Dev only: the System frames (70-system.html) that are not sign-in or chat states. What iOS draws itself (the lock
// screen and its notifications) is a stand-in drawn here.

import { useQueryClient } from "@tanstack/react-query";
import BatteryFull from "lucide-react-native/icons/battery-full";
import Lock from "lucide-react-native/icons/lock";
import Reply from "lucide-react-native/icons/reply";
import Signal from "lucide-react-native/icons/signal";
import Wifi from "lucide-react-native/icons/wifi";
import React, { useState } from "react";
import { StatusBar, StyleSheet, Text, View } from "react-native";
import QuockSvg from "@/assets/icons/Quock.svg";
import { ChatFrame, CLOUD, SCRAPER_ANSWER, Scrim } from "@/components/dev/previews/overlays";
import { WithToast } from "@/components/dev/previews/toasts";
import { LinkFailedScreen } from "@/components/system/LinkFailedScreen";
import { StorageErrorScreen } from "@/components/system/StorageErrorScreen";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { cameraDeniedToast, notificationsDeniedToast, notifyAskToast } from "@/lib/hooks/systemToasts";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const noop = (): void => undefined;

const DEEP_DIVE = `Expand on this in depth — detail, reasoning, examples, caveats:\n\n“Threads share one process’s memory, so a single queue of URLs is easy to hand around. Guard it with a lock and you’re set.”`;
// The excerpt frame draws only the last reply and the new turn, low in the thread: the question above is scrolled off.
const EXCERPT_OFFSET = 49;

const TOAST_CAMERA = cameraDeniedToast();
const TOAST_NOTIFY_OFF = notificationsDeniedToast();
const TOAST_ASK = notifyAskToast("Cherry blossoms in Kyoto", noop);

const NOTIFICATION_RING = "0 0 0 0.5px #e6e6e6, 0 8px 24px rgba(0, 0, 0, 0.1)";

interface BannerProps {
  title: string;
  when: string;
  body: string;
  top: number;
  inset?: number;
  opacity?: number;
}

function Banner({ title, when, body, top, inset = 10, opacity = 1 }: BannerProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <GlassOrb
      variant="regular"
      borderRadius={24}
      style={{ position: "absolute", top, left: inset, right: inset, opacity, boxShadow: NOTIFICATION_RING }}
    >
      <View className="flex-row items-start" style={{ paddingTop: 12, paddingRight: 16, paddingBottom: 12, paddingLeft: 12, gap: 12 }}>
        <View
          className="items-center justify-center bg-card"
          style={{ width: 38, height: 38, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator, boxShadow: "0 2px 6px rgba(0, 0, 0, 0.08)" }}
        >
          <QuockSvg width={24} height={24} color={colors.foreground} />
        </View>
        <View className="flex-1" style={{ gap: 1 }}>
          <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
            <Text className="flex-1 font-sans text-subhead font-semibold text-foreground">{title}</Text>
            <Text className="font-sans text-footnote text-label-secondary">{when}</Text>
          </View>
          <Text className="font-sans text-subhead text-foreground">{body}</Text>
        </View>
      </View>
    </GlassOrb>
  );
}

interface StackPlateProps {
  top: number;
  inset: number;
  opacity: number;
}

// The older notifications of the same chat, peeking under the newest one. Plain plates, not glass: they are dimmed,
// and the system glass may not draw under a see-through ancestor.
function StackPlate({ top, inset, opacity }: StackPlateProps): React.ReactElement {
  return (
    <View
      className="bg-card"
      style={{ position: "absolute", top, left: inset, right: inset, height: 76, borderRadius: 24, opacity, boxShadow: NOTIFICATION_RING }}
    />
  );
}

const KYOTO_LINE = "Peak bloom usually lands in the first week of April, a few days later than in Tokyo.";
const KYOTO_MORE = `${KYOTO_LINE} For 2027 the forecasts point to April 2–6, so Maruyama Park and the Philosopher’s Path will be at their best…`;
const TURIN_LINE = "Here’s a slow two-day plan, starting Saturday with a long lunch in San Salvario.";

interface LockScreenStandInProps {
  isExpanded: boolean;
}

// The lock screen iOS draws for a finished reply; the app's part is only the title and body it posts.
function LockScreenStandIn({ isExpanded }: LockScreenStandInProps): React.ReactElement {
  const colors = useThemeColors();
  const glow = (left: number, top: number, color: string): React.ReactElement => (
    <View
      style={{ position: "absolute", left, top, width: 120, height: 120, borderRadius: 999, backgroundColor: color, boxShadow: `0 0 160px 110px ${color}` }}
    />
  );
  return (
    <View className="flex-1" style={{ overflow: "hidden", backgroundColor: colors.gray6 }}>
      <StatusBar hidden />
      {glow(40, 120, "rgba(0, 136, 255, 0.16)")}
      {glow(250, 560, "rgba(255, 141, 40, 0.16)")}
      <View
        className="flex-row items-center justify-between"
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: 54, paddingTop: 18, paddingRight: 32, paddingLeft: 40 }}
      >
        <Text className="font-sans text-subhead font-semibold text-foreground">Carrier</Text>
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <Signal size={17} color={colors.foreground} strokeWidth={2.4} />
          <Wifi size={17} color={colors.foreground} strokeWidth={2.4} />
          <BatteryFull size={24} color={colors.foreground} strokeWidth={1.8} />
        </View>
      </View>
      <View className="items-center" style={{ position: "absolute", top: 64, left: 0, right: 0 }}>
        <Lock size={16} color={colors.foreground} strokeWidth={2.4} />
        <Text className="font-sans text-headline font-semibold text-foreground" style={{ marginTop: 10 }}>
          Tuesday, December 1
        </Text>
        <Text className="font-sans text-foreground" style={{ fontSize: 96, lineHeight: 104, fontWeight: "600", letterSpacing: -3 }}>
          9:41
        </Text>
      </View>
      {isExpanded ? (
        <>
          <Banner title="Turin weekend plan" when="12m ago" body={TURIN_LINE} top={590} />
          <Scrim />
          <Banner title="Cherry blossoms in Kyoto" when="now" body={KYOTO_MORE} top={238} />
          <GlassOrb
            variant="regular"
            borderRadius={22}
            style={{ position: "absolute", top: 404, left: 10, width: 250, boxShadow: NOTIFICATION_RING }}
          >
            <View className="flex-row items-center justify-between" style={{ minHeight: 48, paddingHorizontal: 16 }}>
              <Text className="font-sans text-body text-foreground">Reply</Text>
              <Reply size={19} color={colors.foreground} strokeWidth={2} />
            </View>
          </GlassOrb>
        </>
      ) : (
        <>
          <StackPlate top={600} inset={30} opacity={0.35} />
          <StackPlate top={591} inset={20} opacity={0.6} />
          <Banner title="Cherry blossoms in Kyoto" when="now" body={KYOTO_LINE} top={556} />
          <Banner title="Turin weekend plan" when="12m ago" body={TURIN_LINE} top={690} />
        </>
      )}
    </View>
  );
}

// The real not-found screen; the cloud list is seeded so the pill shows the default model without the network.
function LinkFailedFrame(): React.ReactElement {
  const queryClient = useQueryClient();
  useState(() => {
    queryClient.setQueryData(queryKeys.cloudModels(), CLOUD);
    return null;
  });
  return <LinkFailedScreen />;
}

export const previews: Record<string, () => React.ReactElement> = {
  "System · storage error (proposal)": () => <StorageErrorScreen onRetry={noop} />,
  "System · link can't be opened": () => <LinkFailedFrame />,
  "System · camera denied": () => <WithToast base="Home · empty" options={TOAST_CAMERA} />,
  "System · notifications denied": () => <WithToast base="Settings · top" options={TOAST_NOTIFY_OFF} />,
  "System · notify ask": () => <WithToast base="Home · empty" options={TOAST_ASK} />,
  "System · answer notification": () => <LockScreenStandIn isExpanded={false} />,
  "System · answer notification, Reply": () => <LockScreenStandIn isExpanded />,
  "System · excerpt turn sent": () => (
    <ChatFrame
      name="excerpt"
      isStreaming
      threadOffset={EXCERPT_OFFSET}
      turns={[
        { role: "assistant", content: SCRAPER_ANSWER },
        { role: "user", content: DEEP_DIVE, hasSentWithWebSearch: true },
        { role: "assistant", content: "", status: "pending" },
      ]}
    />
  ),
};
