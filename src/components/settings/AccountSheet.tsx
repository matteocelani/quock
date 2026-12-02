// Owns the sheet and the drill animation between the Settings root (profile, sections, About, Sign Out) and its About / Ollama / AI-data / Text actions / Memory panes.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, type ViewStyle } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type AnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { AboutView } from "@/components/settings/AboutView";
import { AiDataView } from "@/components/settings/AiDataView";
import { MemoryView } from "@/components/settings/MemoryView";
import { OllamaView } from "@/components/settings/OllamaView";
import { SettingsView } from "@/components/settings/SettingsView";
import { TextActionsView } from "@/components/settings/TextActionsView";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import X from "lucide-react-native/icons/x";
import { Pressable } from "@/components/ui/Pressable";
import { Sheet } from "@/components/ui/Sheet";
import { SheetHeader } from "@/components/ui/SheetHeader";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { springEasing } from "@/lib/design/motion";
import { motion, size, strokeWidth, timingsNamed } from "@/lib/design/tokens";
import { useToast } from "@/lib/hooks/useToast";
import { useAuth, useSignOut } from "@/modules/auth/hooks/useAuth";
import { useStartSignIn } from "@/modules/auth/hooks/useStartSignIn";
import {
  ACCOUNT_SHEET_SNAP_SETTINGS,
  SETTINGS_DRILL_SCALE_FROM,
  SETTINGS_DRILL_SCALE_TO,
  SHEET_FADE_IN_MS,
  SHEET_FADE_OUT_MS,
} from "@/modules/settings/constants";

interface DrillFrameProps {
  isAnimating: boolean;
  animatedStyle: AnimatedStyle<ViewStyle>;
  animatedKey: string;
  children: React.ReactNode;
}
// Animated.View only during entrance — plain View once settled so theme re-renders can't retrigger the transform (diag30 zoom bug).
function DrillFrame({
  isAnimating,
  animatedStyle,
  animatedKey,
  children,
}: DrillFrameProps): React.ReactElement {
  if (isAnimating) {
    return (
      <Animated.View key={animatedKey} style={animatedStyle}>
        {children}
      </Animated.View>
    );
  }
  return <View className="flex-1">{children}</View>;
}

// One pane's crossfade style: scale from `scaleFrom` to `scaleTo` and opacity 0→1 as its progress climbs.
function useDrillStyle(
  progress: SharedValue<number>,
  scaleFrom: number,
  scaleTo: number,
): AnimatedStyle<ViewStyle> {
  return useAnimatedStyle(() => ({
    flex: 1,
    opacity: progress.value,
    transform: [{ scale: scaleFrom + (scaleTo - scaleFrom) * progress.value }],
  }));
}

// Drive one pane toward its active/inactive target, clearing its settling flag when the timing lands.
function animatePane(
  progress: SharedValue<number>,
  isActive: boolean,
  setSettling: (settling: boolean) => void,
): void {
  progress.value = withTiming(
    isActive ? 1 : 0,
    {
      duration: isActive ? SHEET_FADE_IN_MS : SHEET_FADE_OUT_MS,
      easing: springEasing,
    },
    (finished) => {
      "worklet";
      if (finished) runOnJS(setSettling)(false);
    },
  );
}

export interface AccountSheetProps {
  visible: boolean;
  onClose: () => void;
  onChangeModel?: () => void;
}

type AccountSheetView = "settings" | "about" | "ollama" | "aiData" | "textActions" | "memory";

export function AccountSheet({
  visible,
  onClose,
  onChangeModel,
}: AccountSheetProps): React.ReactElement {
  const colors = useThemeColors();
  const [view, setView] = useState<AccountSheetView>("settings");
  // The settings pane publishes its centered overlay (clear-chats chooser) here so it renders in the Sheet's
  // full-display `overlays` slot, not inside the card. Gated on the settings view so it never paints over other panes.
  const [settingsOverlays, setSettingsOverlays] =
    useState<React.ReactNode>(null);
  // The AI-data pane publishes its revoke-confirmation dialog here for the same full-display centering.
  const [aiDataOverlays, setAiDataOverlays] = useState<React.ReactNode>(null);
  // Text-actions pane publishes its editor dialog here, same reasoning.
  const [textActionsOverlays, setTextActionsOverlays] =
    useState<React.ReactNode>(null);
  const [memoryOverlays, setMemoryOverlays] = useState<React.ReactNode>(null);
  const { user, isAuthenticated } = useAuth();
  const startSignIn = useStartSignIn();
  const { signOut } = useSignOut();
  const toast = useToast();
  // Track the prior view so we only drive the drill animation on actual view transitions, not on theme re-renders.
  const prevViewRef = useRef<AccountSheetView>(view);
  // Once settled, render the live content without an animated wrapper so theme re-renders don't retrigger the transform (diag30 zoom bug).
  const [isSettlingSettings, setIsSettlingSettings] = useState<boolean>(false);
  const [isSettlingAbout, setIsSettlingAbout] = useState<boolean>(false);
  const [isSettlingOllama, setIsSettlingOllama] = useState<boolean>(false);
  const [isSettlingAiData, setIsSettlingAiData] = useState<boolean>(false);
  const [isSettlingTextActions, setIsSettlingTextActions] =
    useState<boolean>(false);
  const [isSettlingMemory, setIsSettlingMemory] = useState<boolean>(false);
  // Shared values drive the crossfade. Each view animates its own progress to 1 while the others animate to 0.
  const settingsProgress = useSharedValue(1);
  const aboutProgress = useSharedValue(0);
  const ollamaProgress = useSharedValue(0);
  const aiDataProgress = useSharedValue(0);
  const textActionsProgress = useSharedValue(0);
  const memoryProgress = useSharedValue(0);
  useEffect(() => {
    if (prevViewRef.current === view) return;
    prevViewRef.current = view;
    setIsSettlingSettings(true);
    setIsSettlingAbout(true);
    setIsSettlingOllama(true);
    setIsSettlingAiData(true);
    setIsSettlingTextActions(true);
    setIsSettlingMemory(true);
    animatePane(settingsProgress, view === "settings", setIsSettlingSettings);
    animatePane(aboutProgress, view === "about", setIsSettlingAbout);
    animatePane(ollamaProgress, view === "ollama", setIsSettlingOllama);
    animatePane(aiDataProgress, view === "aiData", setIsSettlingAiData);
    animatePane(
      textActionsProgress,
      view === "textActions",
      setIsSettlingTextActions,
    );
    animatePane(memoryProgress, view === "memory", setIsSettlingMemory);
  }, [
    view,
    settingsProgress,
    aboutProgress,
    ollamaProgress,
    aiDataProgress,
    textActionsProgress,
    memoryProgress,
  ]);
  const settingsAnimatedStyle = useDrillStyle(
    settingsProgress,
    SETTINGS_DRILL_SCALE_FROM,
    SETTINGS_DRILL_SCALE_TO,
  );
  const aboutAnimatedStyle = useDrillStyle(
    aboutProgress,
    SETTINGS_DRILL_SCALE_FROM,
    SETTINGS_DRILL_SCALE_TO,
  );
  const ollamaAnimatedStyle = useDrillStyle(
    ollamaProgress,
    SETTINGS_DRILL_SCALE_FROM,
    SETTINGS_DRILL_SCALE_TO,
  );
  const aiDataAnimatedStyle = useDrillStyle(
    aiDataProgress,
    SETTINGS_DRILL_SCALE_FROM,
    SETTINGS_DRILL_SCALE_TO,
  );
  const textActionsAnimatedStyle = useDrillStyle(
    textActionsProgress,
    SETTINGS_DRILL_SCALE_FROM,
    SETTINGS_DRILL_SCALE_TO,
  );
  const memoryAnimatedStyle = useDrillStyle(
    memoryProgress,
    SETTINGS_DRILL_SCALE_FROM,
    SETTINGS_DRILL_SCALE_TO,
  );
  // Always re-enter on the Settings root so the user does not land back inside a drilled pane after a dismiss.
  useEffect(() => {
    if (visible) setView("settings");
  }, [visible]);
  // Sheet wrapper memoises on identity, so a fresh array is required each render.
  const snapPoints = [ACCOUNT_SHEET_SNAP_SETTINGS] as const;
  // iOS Modals can't stack so dismiss the sheet first; sign-out is reversible so skip the confirmation.
  const handleSignOut = useCallback((): void => {
    onClose();
    // No account: the same row signs in, once the sheet is gone.
    if (!isAuthenticated) {
      setTimeout(startSignIn, timingsNamed.sheetCloseTail);
      return;
    }
    signOut().catch((err: unknown) => {
      console.error("AccountSheet: signOut failed", err);
      toast({
        title: "Couldn't sign out.",
        description: "Check your connection, then try again.",
        tone: "error",
        action: {
          label: "Try Again",
          onPress: (): void => {
            signOut().catch((retryErr: unknown) => {
              console.warn("AccountSheet: signOut retry failed", retryErr);
            });
          },
        },
      });
    });
  }, [signOut, onClose, toast, isAuthenticated, startSignIn]);
  const renderBackChevron = useCallback(
    (target: AccountSheetView): React.ReactElement => (
      <Pressable
        onPress={(): void => setView(target)}
        scale={motion.scalePressFirm}
        className="w-10 h-10 items-center justify-center"
      >
        <ChevronLeft
          size={size.iconHeroBack}
          color={colors.foreground}
          strokeWidth={strokeWidth.bold}
        />
      </Pressable>
    ),
    [colors.foreground],
  );
  // The root closes the sheet with the × on the leading edge; drilled panes get the back chevron.
  const closeButton = (
    <Pressable
      onPress={onClose}
      scale={motion.scalePressFirm}
      className="w-10 h-10 items-center justify-center"
      accessibilityLabel="Close"
    >
      <X size={size.iconHeroBack} color={colors.foreground} strokeWidth={strokeWidth.bold} />
    </Pressable>
  );
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      snapPoints={[...snapPoints]}
      overlays={
        view === "settings"
          ? settingsOverlays
          : view === "aiData"
            ? aiDataOverlays
            : view === "textActions"
              ? textActionsOverlays
              : view === "memory"
                ? memoryOverlays
                : null
      }
    >
      {view === "settings" ? (
        <SheetHeader title="Settings" left={closeButton} />
      ) : null}
      {view === "about" ? (
        <SheetHeader title="About" left={renderBackChevron("settings")} />
      ) : null}
      {view === "textActions" ? (
        <SheetHeader title="Text actions" left={renderBackChevron("settings")} />
      ) : null}
      {view === "memory" ? (
        <SheetHeader title="Memory" left={renderBackChevron("settings")} />
      ) : null}
      {view === "ollama" ? (
        <SheetHeader title="Ollama" left={renderBackChevron("about")} />
      ) : null}
      {view === "aiData" ? (
        <SheetHeader title="AI Data Sharing" left={renderBackChevron("settings")} />
      ) : null}
      <View className="flex-1">
        {view === "settings" ? (
          <DrillFrame
            isAnimating={isSettlingSettings}
            animatedStyle={settingsAnimatedStyle}
            animatedKey="settings-view"
          >
            <SettingsView
              onChangeModel={onChangeModel}
              onOpenTextActions={(): void => setView("textActions")}
              onOpenMemory={(): void => setView("memory")}
              onOpenAiData={(): void => setView("aiData")}
              onOpenAbout={(): void => setView("about")}
              onSignOut={handleSignOut}
              isSignedIn={isAuthenticated}
              userName={user?.name ?? "Guest"}
              userEmail={user?.email ?? ""}
              avatarUri={user?.avatarurl}
              onRenderOverlays={setSettingsOverlays}
            />
          </DrillFrame>
        ) : view === "about" ? (
          <DrillFrame
            isAnimating={isSettlingAbout}
            animatedStyle={aboutAnimatedStyle}
            animatedKey="about-view"
          >
            <AboutView
              onOpenOllama={(): void => setView("ollama")}
            />
          </DrillFrame>
        ) : view === "ollama" ? (
          <DrillFrame
            isAnimating={isSettlingOllama}
            animatedStyle={ollamaAnimatedStyle}
            animatedKey="ollama-view"
          >
            <OllamaView />
          </DrillFrame>
        ) : view === "textActions" ? (
          <DrillFrame
            isAnimating={isSettlingTextActions}
            animatedStyle={textActionsAnimatedStyle}
            animatedKey="textactions-view"
          >
            <TextActionsView onRenderOverlays={setTextActionsOverlays} />
          </DrillFrame>
        ) : view === "memory" ? (
          <DrillFrame
            isAnimating={isSettlingMemory}
            animatedStyle={memoryAnimatedStyle}
            animatedKey="memory-view"
          >
            <MemoryView onRenderOverlays={setMemoryOverlays} />
          </DrillFrame>
        ) : (
          <DrillFrame
            isAnimating={isSettlingAiData}
            animatedStyle={aiDataAnimatedStyle}
            animatedKey="aidata-view"
          >
            <AiDataView onRenderOverlays={setAiDataOverlays} />
          </DrillFrame>
        )}
      </View>
    </Sheet>
  );
}
