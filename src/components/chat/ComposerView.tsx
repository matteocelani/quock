// The composer as drawn: one solid card with the field on top and the + / Search / Thinking / send bar under it, the
// attachment strip and the attach panel floating above, the no-model hint, and the Home disclaimer below. Everything
// here comes in as props; Composer.tsx wires it to the chat.

import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { KeyboardAvoidingView, useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import Brain from "lucide-react-native/icons/brain";
import ArrowDown from "lucide-react-native/icons/arrow-down";
import CircleDashed from "lucide-react-native/icons/circle-dashed";
import Globe from "lucide-react-native/icons/globe";
import ImagePlus from "lucide-react-native/icons/image-plus";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import Square from "lucide-react-native/icons/square";
import X from "lucide-react-native/icons/x";
import { AttachmentStrip } from "@/components/chat/AttachmentStrip";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { IconButton } from "@/components/ui/IconButton";
import { IconSwap } from "@/components/ui/IconSwap";
import { PillToggle } from "@/components/ui/PillToggle";
import { Pressable } from "@/components/ui/Pressable";
import { ScrollEdgeBlur } from "@/components/ui/ScrollEdgeBlur";
import { TextField } from "@/components/ui/TextField";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { withAlpha } from "@/lib/design/color";
import { baseAnimationDurationMs, pressSpring, springEasing } from "@/lib/design/motion";
import { boxShadow, componentLayout, iconSize, strokeWidth, zLayer } from "@/lib/design/tokens";
import { COMPOSER_MAX_LINES, COMPOSER_SEND_MORPH_DURATION_MS } from "@/modules/chat/constants";
import type { UiAttachment } from "@/modules/chat/types";

const CARD = componentLayout.composerCard;
const COMPOSER = componentLayout.composer;
// The accent halo around the card while an image is dragged over it.
const DROP_HALO_ALPHA = 0.14;
const DROP_BORDER = 2;
const CARD_FRAME_BORDER = 1;

export interface ComposerViewProps {
  text: string;
  onChangeText: (next: string) => void;
  // Each increase focuses the field, e.g. when an edit drops its text into it.
  focusSignal?: number;
  isEditing: boolean;
  onStopEdit: () => void;
  // Already judged: bad items carry their status and reason, a photo still being prepared is `preparing`.
  attachments: UiAttachment[];
  isTotalTooLarge: boolean;
  onRemoveAttachment: (id: string) => void;
  isAttachOpen: boolean;
  onToggleAttach: () => void;
  // The attach panel, rendered above the strip while it is open.
  panel: React.ReactNode;
  hasWebSearch: boolean;
  isSearchOn: boolean;
  onToggleSearch: () => void;
  hasThinking: boolean;
  isThinkingOn: boolean;
  onToggleThinking: () => void;
  // A running reply with nothing being edited: send becomes stop.
  isStopMode: boolean;
  isSendEnabled: boolean;
  onSend: () => void;
  // Return in the field sends, but never stops a running reply.
  onSubmit: () => void;
  // Nothing to send to: a quiet hint says why send is off and opens the picker.
  isModelMissing: boolean;
  onPickModel: () => void;
  // The one-line disclaimer sits under the composer on Home only.
  shouldShowDisclaimer: boolean;
  // An image is being dragged over the composer: the whole card is the drop target.
  isDropTarget?: boolean;
  onHeightChange?: (height: number) => void;
  // How far the field has grown past one line, so Home can keep its hero in place while the text grows.
  onFieldGrowthChange?: (growth: number) => void;
  // The scroll-to-latest button rides the composer's keyboard lift, so it is hosted here.
  isJumpToLatestVisible?: boolean;
  onJumpToLatest?: () => void;
  // Reports the card's own height, so the jump button can sit above it.
  onCardHeightChange?: (height: number) => void;
  cardHeight?: number;
  // The card's own view, so the drop region can follow it; and the field's focus, which decides who gets a pasted image.
  cardRef?: React.Ref<View>;
  onFieldFocusChange?: (isFocused: boolean) => void;
}

// design: 00-components.html#Components · Composer
export function ComposerView({
  text,
  onChangeText,
  focusSignal,
  isEditing,
  onStopEdit,
  attachments,
  isTotalTooLarge,
  onRemoveAttachment,
  isAttachOpen,
  onToggleAttach,
  panel,
  hasWebSearch,
  isSearchOn,
  onToggleSearch,
  hasThinking,
  isThinkingOn,
  onToggleThinking,
  isStopMode,
  isSendEnabled,
  onSend,
  onSubmit,
  isModelMissing,
  onPickModel,
  shouldShowDisclaimer,
  isDropTarget = false,
  onHeightChange,
  onFieldGrowthChange,
  isJumpToLatestVisible = false,
  onJumpToLatest,
  onCardHeightChange,
  cardHeight = 0,
  cardRef,
  onFieldFocusChange,
}: ComposerViewProps): React.ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  // Cover bottom edge → top of orbs so the gradient's 0% mark lands exactly on the orb seam.
  const composerBlurHeight = insets.bottom + COMPOSER.orbRowPaddingY + COMPOSER.orbSize;
  // Selector, not the whole store: the full keyboard state re-rendered the composer on every animation frame.
  const isKeyboardVisible = useKeyboardState((s) => s.isVisible);
  // Lifts only for its own field: the drawer's search and its rename alert raise the keyboard over a page that stays put.
  const [ownsKeyboard, setOwnsKeyboard] = useState<boolean>(false);
  useEffect(() => {
    if (!isKeyboardVisible) setOwnsKeyboard(false);
  }, [isKeyboardVisible]);
  const isSendArmed = isStopMode || isSendEnabled;
  // The + turns into × in place while the panel is open.
  const attachProgress = useSharedValue<number>(isAttachOpen ? 1 : 0);
  useEffect(() => {
    attachProgress.value = withTiming(isAttachOpen ? 1 : 0, { duration: baseAnimationDurationMs, easing: springEasing });
  }, [isAttachOpen, attachProgress]);
  // Cross-fade + spring scale on the send/stop morph; the spring lets the new icon "settle" into shape.
  const morphProgress = useSharedValue(isStopMode ? 1 : 0);
  const morphScale = useSharedValue(1);
  useEffect(() => {
    morphProgress.value = withTiming(isStopMode ? 1 : 0, { duration: COMPOSER_SEND_MORPH_DURATION_MS, easing: springEasing });
    morphScale.value = withSpring(0.88, pressSpring, () => {
      "worklet";
      morphScale.value = withSpring(1, pressSpring);
    });
  }, [isStopMode, morphProgress, morphScale]);
  const sendStyle = useAnimatedStyle(() => ({ opacity: 1 - morphProgress.value, transform: [{ scale: morphScale.value }] }));
  const stopStyle = useAnimatedStyle(() => ({ opacity: morphProgress.value, transform: [{ scale: morphScale.value }] }));
  // Constant inner pad + negative KAV offset = one interpolated lift landing at minBottomPad above the keyboard.
  const restingBottomPad = Math.max(insets.bottom, COMPOSER.minBottomPad);
  const handleCardLayout = useCallback(
    (e: LayoutChangeEvent): void => onCardHeightChange?.(Math.round(e.nativeEvent.layout.height)),
    [onCardHeightChange],
  );
  const handleComposerLayout = useCallback(
    (e: LayoutChangeEvent): void => onHeightChange?.(Math.round(e.nativeEvent.layout.height)),
    [onHeightChange],
  );
  const handleFieldLayout = useCallback(
    (e: LayoutChangeEvent): void => onFieldGrowthChange?.(Math.max(0, Math.round(e.nativeEvent.layout.height) - COMPOSER.inputLineHeight)),
    [onFieldGrowthChange],
  );
  // The drop outline is 2pt; the card paddings already absorb the frames' 1pt resting border, so the card grows by the
  // rest, to the drop frame's 102pt.
  const borderWidth = isDropTarget ? DROP_BORDER : StyleSheet.hairlineWidth;
  const inset = isDropTarget ? DROP_BORDER - CARD_FRAME_BORDER : 0;
  const sendBg = isSendArmed ? colors.foreground : colors.fillTertiary;
  const sendGlyph = isSendArmed ? colors.background : colors.labelTertiary;
  return (
    <KeyboardAvoidingView
      behavior="padding"
      enabled={ownsKeyboard}
      style={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: zLayer.composer }}
      keyboardVerticalOffset={-(restingBottomPad - COMPOSER.minBottomPad)}
    >
      {/* Total blur at the screen edge, gone exactly at the orb seam. Hidden with the keyboard up: it would sit on the keyboard surface, which has its own material. */}
      {!isKeyboardVisible ? (
        <ScrollEdgeBlur
          edge="bottom"
          height={composerBlurHeight}
          intensity={componentLayout.scrollEdgeBlur.intensity}
          fade={{ color: colors.background, height: componentLayout.scrollEdgeBlur.bottomFade }}
        />
      ) : null}
      <View style={{ position: "relative", paddingBottom: restingBottomPad }} onLayout={handleComposerLayout}>
        {isModelMissing ? (
          <View className="items-center" style={{ marginBottom: CARD.hintGap }}>
            <GlassOrb variant="regular" interactive onPress={onPickModel} borderRadius={999} accessibilityLabel="Choose a model to start">
              <View className="flex-row items-center" style={{ height: 34, paddingLeft: 12, paddingRight: 14, gap: 6 }}>
                <CircleDashed size={iconSize.md} color={colors.labelSecondary} strokeWidth={strokeWidth.heavy} />
                <Text className="font-sans text-footnote font-medium text-label-secondary">Choose a model to start</Text>
              </View>
            </GlassOrb>
          </View>
        ) : null}
        {panel}
        {attachments.length > 0 ? (
          <View style={{ marginHorizontal: CARD.sidePad, marginBottom: CARD.floatGap }}>
            <AttachmentStrip attachments={attachments} isTotalTooLarge={isTotalTooLarge} onRemove={onRemoveAttachment} />
          </View>
        ) : null}
        <View
          ref={cardRef}
          className="bg-card"
          onLayout={handleCardLayout}
          style={{
            marginHorizontal: CARD.sidePad,
            borderRadius: CARD.radius,
            borderWidth,
            borderColor: isDropTarget ? colors.primary : colors.separator,
            boxShadow: isDropTarget
              ? `0 0 0 ${CARD.dropRing}px ${withAlpha(colors.primary, DROP_HALO_ALPHA)}, ${boxShadow.composerCard}`
              : boxShadow.composerCard,
            paddingTop: CARD.padTop - inset,
            paddingRight: CARD.padRight - inset,
            paddingBottom: CARD.padBottom - inset,
            paddingLeft: CARD.padLeft - inset,
            gap: CARD.gap,
          }}
        >
          {isEditing ? (
            <View className="flex-row items-center" style={{ gap: 6, marginTop: -6, marginRight: -4 }}>
              <Pencil size={iconSize.sm} color={colors.labelSecondary} strokeWidth={strokeWidth.heavy} />
              <Text className="flex-1 font-sans font-semibold text-footnote text-label-secondary">Editing message</Text>
              <IconButton
                variant="circle"
                icon={X}
                size={iconSize.md}
                strokeWidth={CARD.sendStroke}
                onPress={onStopEdit}
                accessibilityLabel="Stop editing"
                testID="composer-stop-edit"
              />
            </View>
          ) : null}
          {isDropTarget ? (
            <View className="flex-row items-center" style={{ gap: 8, minHeight: COMPOSER.inputLineHeight }}>
              <ImagePlus size={iconSize.orb} color={colors.primary} strokeWidth={strokeWidth.bold} />
              <Text className="font-sans text-body font-semibold text-primary">Drop to attach</Text>
            </View>
          ) : (
            <View onLayout={handleFieldLayout}>
              <TextField
                value={text}
                focusSignal={focusSignal ?? 0}
                onChangeText={onChangeText}
                onSubmit={onSubmit}
                onFocus={(): void => {
                  setOwnsKeyboard(true);
                  onFieldFocusChange?.(true);
                }}
                onBlur={(): void => onFieldFocusChange?.(false)}
                placeholder="Ask anything"
                multiline
                maxLines={COMPOSER_MAX_LINES}
                lineHeight={COMPOSER.inputLineHeight}
                paddingY={0}
                // Always editable: the next message can be written while the assistant is still streaming; send stays stop until it ends.
                editable
                testID="composer-input"
                containerClassName="flex-1"
                inputStyle={{
                  fontSize: COMPOSER.inputFontSize,
                  lineHeight: COMPOSER.inputLineHeight,
                  letterSpacing: COMPOSER.inputAccentLetterSpacing,
                  color: colors.foreground,
                }}
              />
            </View>
          )}
          <View className="flex-row items-center" style={{ gap: CARD.barGap }}>
            <Pressable
              onPress={onToggleAttach}
              accessibilityLabel={isAttachOpen ? "Close attach panel" : "Attach"}
              testID="composer-attach"
              className="items-center justify-center rounded-full bg-fill-tertiary"
              style={{ width: CARD.buttonSize, height: CARD.buttonSize }}
            >
              <IconSwap
                progress={attachProgress}
                size={iconSize.orb}
                first={<Plus size={iconSize.orb} color={colors.foreground} strokeWidth={strokeWidth.bold} />}
                second={<X size={iconSize.orb} color={colors.foreground} strokeWidth={strokeWidth.bold} />}
              />
            </Pressable>
            {/* Search shows only for a model that supports tools, and Thinking appears next to it once it is switched on; each is remembered per chat. */}
            {hasWebSearch ? (
              <PillToggle icon={Globe} label="Search" isOn={isSearchOn} onPress={onToggleSearch} testID="composer-web-toggle" />
            ) : null}
            {hasThinking && isThinkingOn ? (
              <PillToggle icon={Brain} label="Thinking" isOn onPress={onToggleThinking} testID="composer-think-toggle" />
            ) : null}
            <View className="flex-1" />
            {/* Send / Stop: a solid label-colored disc once armed (a sendable message or a running reply), the quiet fill otherwise. */}
            <Pressable
              disabled={!isSendArmed}
              onPress={onSend}
              accessibilityLabel={isStopMode ? "Stop generation" : "Send message"}
              testID="composer-send"
              className="items-center justify-center rounded-full"
              style={{ width: CARD.buttonSize, height: CARD.buttonSize, backgroundColor: sendBg }}
            >
              <Animated.View className="absolute items-center justify-center" style={sendStyle}>
                <ArrowUp size={iconSize.xl} color={sendGlyph} strokeWidth={CARD.sendStroke} />
              </Animated.View>
              <Animated.View className="absolute items-center justify-center" style={stopStyle}>
                <Square size={iconSize.md} color={colors.background} fill={colors.background} strokeWidth={strokeWidth.heavy} />
              </Animated.View>
            </Pressable>
          </View>
        </View>
        {shouldShowDisclaimer && !isKeyboardVisible ? (
          <Text
            className="text-center font-sans text-footnote text-label-secondary"
            style={{ marginTop: CARD.disclaimerGapTop, marginBottom: CARD.disclaimerGapBottom }}
          >
            Quock can make mistakes. Check important info.
          </Text>
        ) : null}
        {isJumpToLatestVisible && onJumpToLatest ? (
          // One arrow for every state, out of flow so warning texts / the strip grow without moving it.
          // Centred over the card, as the frame draws it.
          <View
            pointerEvents="box-none"
            className="items-center"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: restingBottomPad + cardHeight + CARD.jumpGap,
              zIndex: zLayer.composer + 1,
              elevation: zLayer.composer + 1,
            }}
          >
            <GlassOrb variant="regular" interactive onPress={onJumpToLatest} borderRadius={999} accessibilityLabel="Scroll to latest">
              <View
                className="items-center justify-center"
                style={{ width: componentLayout.floatingHeader.orbHeight, height: componentLayout.floatingHeader.orbHeight }}
              >
                <ArrowDown size={iconSize.xl} color={colors.foreground} strokeWidth={strokeWidth.bold} />
              </View>
            </GlassOrb>
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
