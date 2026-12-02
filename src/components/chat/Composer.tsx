// Bottom input bar — attach + multi-line field + send-morphs-into-stop while streaming.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  KeyboardAvoidingView,
  useKeyboardState,
} from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import Brain from "lucide-react-native/icons/brain";
import Globe from "lucide-react-native/icons/globe";
import Plus from "lucide-react-native/icons/plus";
import CircleDashed from "lucide-react-native/icons/circle-dashed";
import Pencil from "lucide-react-native/icons/pencil";
import X from "lucide-react-native/icons/x";
import Square from "lucide-react-native/icons/square";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Pressable } from "@/components/ui/Pressable";
import { PillToggle } from "@/components/ui/PillToggle";
import { ScrollEdgeBlur } from "@/components/ui/ScrollEdgeBlur";
import { TextField } from "@/components/ui/TextField";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import {
  useHasThinkingCapability,
  useHasToolsCapability,
  useHasVisionCapability,
} from "@/modules/models/hooks/useModelCapabilities";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { usePrepareOnDeviceModel } from "@/modules/models/hooks/usePrepareOnDeviceModel";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { useUIStore } from "@/lib/stores/ui.store";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { pressSpring, springEasing } from "@/lib/design/motion";
import {
  componentLayout,
  iconSize,
  strokeWidth,
  zLayer,
} from "@/lib/design/tokens";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { AttachmentChip } from "@/components/chat/AttachmentChip";
import { AttachPanel } from "@/components/chat/AttachSheet";
import { invalidReasonText, TOTAL_TOO_LARGE_TEXT } from "@/modules/chat/lib/attachmentLabel";
import {
  ATTACHMENT_MAX_TOTAL_BYTES,
  COMPOSER_MAX_LINES,
  COMPOSER_SEND_MORPH_DURATION_MS,
} from "@/modules/chat/constants";
import type { UiAttachment } from "@/modules/chat/types";

export interface ComposerProps {
  chatId: ChatId;
  attachments: UiAttachment[];
  // Remove by STABLE id (not index): idempotent against RN Pressable double-fire and immune to stale-index
  // wrong-item removal during re-renders. UiAttachment.id already exists as the React list key below.
  onRemoveAttachment: (id: string) => void;
  onAttach: (file: UiAttachment) => void;
  // Sends an edited user message: the thread is rewritten from that turn.
  onEditSend: (messageId: MessageId, content: string) => void;
  // The one-line disclaimer sits under the composer on Home only.
  shouldShowDisclaimer?: boolean;
  // Clears all in-flight attachments once they've been handed to the send pipeline.
  onClearAttachments: () => void;
  // Reports the composer's measured resting height so the list can pad/scroll exactly clear of it — the bar grows with attachment + active-mode chip rows, and a stale inset leaves the last message (and the scroll-to-bottom button) trapped behind it.
  onHeightChange?: (height: number) => void;
  // The scroll-to-latest button is hosted here (not in the list) so it rides the composer's keyboard lift; the list reports visibility and owns the scroll action.
  isJumpToLatestVisible?: boolean;
  onJumpToLatest?: () => void;
}

export function Composer({
  chatId,
  attachments,
  onAttach,
  onEditSend,
  shouldShowDisclaimer = false,
  onRemoveAttachment,
  onClearAttachments,
  onHeightChange,
  isJumpToLatestVisible,
  onJumpToLatest,
}: ComposerProps): React.ReactElement {
  const colors = useThemeColors();
  const [text, setText] = useState<string>("");
  // Edit mode: the message comes back into the field; stopping or sending puts the draft that was there back.
  const editing = useEditMessageStore((st) => st.editing);
  const stopEdit = useEditMessageStore((st) => st.stopEdit);
  const editingId = editing !== null && editing.chatId === chatId ? editing.messageId : null;
  const isEditing = editingId !== null;
  const editingContent = editing?.content ?? "";
  const textRef = useRef<string>("");
  textRef.current = text;
  const draftRef = useRef<string>("");
  const wasEditingRef = useRef<boolean>(false);
  const [focusSignal, setFocusSignal] = useState<number>(0);
  useEffect(() => {
    if (editingId !== null) {
      if (!wasEditingRef.current) draftRef.current = textRef.current;
      wasEditingRef.current = true;
      setText(editingContent);
      setFocusSignal((n) => n + 1);
    } else if (wasEditingRef.current) {
      wasEditingRef.current = false;
      setText(draftRef.current);
    }
  }, [editingId, editingContent]);
  // An edit belongs to its chat: leaving the chat drops it.
  useEffect(() => stopEdit, [chatId, stopEdit]);
  const insets = useSafeAreaInsets();
  // Cover bottom edge → top of orbs so the gradient's 0% mark lands exactly on the orb seam. insets.bottom adapts per device; the orb sums come from the design system.
  const composerBlurHeight =
    insets.bottom +
    componentLayout.composer.orbRowPaddingY +
    componentLayout.composer.orbSize;
  // Selector, not the whole store: subscribing to the full keyboard state re-rendered the Composer (BlurView +
  // MaskedView + gradient) on every keyboard animation frame, adding churn to the lift. We only need the boolean.
  const isKeyboardVisible = useKeyboardState((s) => s.isVisible);
  const haptics = useHaptics();
  const isStreaming = useIsStreaming(chatId);
  const { send, abort } = useSendMessage(chatId);
  const { model } = useChatModel(chatId);
  usePrepareOnDeviceModel(model?.name);
  const hasVision = useHasVisionCapability(model?.name);
  const hasWebSearch = useHasToolsCapability(model?.name);
  const hasThinking = useHasThinkingCapability(model?.name);
  const card = componentLayout.composerCard;
  const strip = componentLayout.attachStrip;
  const [cardHeight, setCardHeight] = useState<number>(0);
  const handleCardLayout = useCallback((e: LayoutChangeEvent): void => {
    setCardHeight(Math.round(e.nativeEvent.layout.height));
  }, []);
  // Search and Thinking are pill toggles, each persisted per chat (DB-backed via useChatComposerModes) so a chat keeps its own setting across switches and restarts. Capability gates what shows; the persisted preference is kept, just inert under a model without the capability.
  const { webSearchEnabled, setWebSearchEnabled, thinkEnabled, setThinkEnabled } = useChatComposerModes(chatId);
  const effectiveWebSearch = webSearchEnabled && hasWebSearch;
  const isAttachOpen = useUIStore((s) => s.attachOpen);
  const openAttach = useUIStore((s) => s.openAttach);
  const closeAttach = useUIStore((s) => s.closeAttach);
  const openModelPicker = useUIStore((s) => s.openModelPicker);
  const hasText = text.trim().length > 0;
  // Re-validate against the live model so switching to a non-vision model flips already-attached images to invalid.
  const validatedAttachments = useMemo<UiAttachment[]>(() => {
    return attachments.map((a) => {
      if (a.status === "invalid") return a;
      const isImage = a.mimeType?.startsWith("image/") === true;
      if (isImage && !hasVision) {
        return { ...a, status: "invalid", invalidReason: "vision_required" };
      }
      return a;
    });
  }, [attachments, hasVision]);
  const hasInvalidAttachment = useMemo<boolean>(
    () => validatedAttachments.some((a) => a.status === "invalid"),
    [validatedAttachments],
  );
  // Total payload across the ready chips: a single oversized file is caught per-chip, but a pile of in-budget ones can still overflow the request and stall the stream.
  const isAttachmentTotalTooLarge = useMemo<boolean>(() => {
    const total = validatedAttachments
      .filter((a) => a.status === "ready")
      .reduce((sum, a) => sum + a.sizeBytes, 0);
    return total > ATTACHMENT_MAX_TOTAL_BYTES;
  }, [validatedAttachments]);
  // Stop mode is a running reply with nothing being edited; an edit sent mid-reply replaces it.
  const isStopMode = isStreaming && !isEditing;
  const sendDisabled =
    (!hasText && !isStopMode) ||
    (!model && !isStopMode) ||
    ((hasInvalidAttachment || isAttachmentTotalTooLarge) && !isStopMode && !isEditing);
  // Cross-fade + spring scale on the send/stop morph; the spring lets the new icon "settle" into shape.
  const morphProgress = useSharedValue(isStopMode ? 1 : 0);
  const morphScale = useSharedValue(1);
  useEffect(() => {
    morphProgress.value = withTiming(isStopMode ? 1 : 0, {
      duration: COMPOSER_SEND_MORPH_DURATION_MS,
      easing: springEasing,
    });
    // Tiny pop on each toggle — settle back to 1 via the same press spring profile used elsewhere.
    morphScale.value = withSpring(0.88, pressSpring, () => {
      "worklet";
      morphScale.value = withSpring(1, pressSpring);
    });
  }, [isStopMode, morphProgress, morphScale]);
  const sendStyle = useAnimatedStyle(() => ({
    opacity: 1 - morphProgress.value,
    transform: [{ scale: morphScale.value }],
  }));
  const stopStyle = useAnimatedStyle(() => ({
    opacity: morphProgress.value,
    transform: [{ scale: morphScale.value }],
  }));
  // Synchronous double-send gate: `isStreaming` only flips true deep inside the async send (after the DB
  // writes), leaving a window where a second tap would append a duplicate message. This blocks that window.
  const sendingRef = React.useRef(false);
  const handleSend = useCallback((): void => {
    if (isStopMode) {
      abort();
      return;
    }
    if (editingId !== null) {
      if (!model || !hasText) return;
      haptics.light();
      onEditSend(editingId, text.trim());
      stopEdit();
      return;
    }
    if (
      sendingRef.current ||
      !model ||
      !hasText ||
      hasInvalidAttachment ||
      isAttachmentTotalTooLarge
    )
      return;
    const trimmed = text.trim();
    // Only ship valid chips over the wire.
    const outgoingAttachments = validatedAttachments.filter(
      (a) => a.status === "ready",
    );
    haptics.light();
    sendingRef.current = true;
    // Think is decided in useSendMessage from the chat's persisted preference (omitted when off → the model decides); the composer only carries the web-search flag.
    void send({
      text: trimmed,
      attachments: outgoingAttachments,
      webSearch: effectiveWebSearch,
      // Clear the draft only once the turn is persisted — a pre-persist failure (no model, DB error) keeps the text recoverable instead of silently losing it.
      onPersisted: () => {
        setText("");
        onClearAttachments();
      },
    })
      .catch((err: unknown) => {
        // Every send failure (incl. a subscription gate) lands as status:'error' with neutral copy — no purchase/
        // upgrade path is surfaced (App Store 3.1.1). warn, not error, so the diagnostic doesn't trigger LogBox.
        console.warn("Composer: send failed", err);
      })
      .finally(() => {
        sendingRef.current = false;
      });
    // Web search is sticky: it stays on across messages (persisted per chat) so iterative searching needs no re-tap. Toggle it via the inline globe.
  }, [
    abort,
    isAttachmentTotalTooLarge,
    effectiveWebSearch,
    hasInvalidAttachment,
    hasText,
    haptics,
    editingId,
    isStopMode,
    model,
    onClearAttachments,
    onEditSend,
    stopEdit,
    send,
    text,
    validatedAttachments,
  ]);
  // Constant inner pad + negative KAV offset = one interpolated lift landing at minBottomPad above the keyboard. Switching the pad on isKeyboardVisible instead desyncs from KAV's ramp and reads as a bump.
  const restingBottomPad = Math.max(
    insets.bottom,
    componentLayout.composer.minBottomPad,
  );
  // Single source for the arrow orb so its one placement below doesn't duplicate the GlassOrb JSX.
  const jumpToLatestOrb =
    isJumpToLatestVisible && onJumpToLatest ? (
      <GlassOrb
        variant="regular"
        interactive
        onPress={onJumpToLatest}
        borderRadius={999}
        accessibilityLabel="Scroll to latest"
      >
        <View className="w-9.5 h-9.5 items-center justify-center">
          <ChevronDown
            size={iconSize.lg}
            color={colors.foreground}
            strokeWidth={strokeWidth.regular}
          />
        </View>
      </GlassOrb>
    ) : null;
  // Report the bar's rendered height up so the list inset tracks chip/attachment rows; rounded to avoid sub-pixel re-render churn.
  const handleComposerLayout = useCallback(
    (e: LayoutChangeEvent): void => {
      onHeightChange?.(Math.round(e.nativeEvent.layout.height));
    },
    [onHeightChange],
  );
  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: zLayer.composer,
      }}
      keyboardVerticalOffset={
        -(restingBottomPad - componentLayout.composer.minBottomPad)
      }
    >
      {/* Total blur at the screen edge, gone exactly at the orb seam. Hidden with the keyboard up: it would sit on the
          keyboard surface, which has its own material. */}
      {!isKeyboardVisible ? (
        <ScrollEdgeBlur
          edge="bottom"
          height={composerBlurHeight}
          intensity={componentLayout.scrollEdgeBlur.intensity}
        />
      ) : null}
      {/* Background-less surface: the orbs + TextField float over MessageList directly (Apple HIG iOS 26 topmost-layer pattern). Each control owns its own surface (GlassOrb shadow on the orbs, bg-card on the TextField) so they read cleanly without a strip behind them. */}
      <View
        style={{ position: "relative", paddingBottom: restingBottomPad }}
        onLayout={handleComposerLayout}
      >
        {!model ? (
          // Nothing to send to yet: a quiet hint says why send is off and opens the picker.
          <View className="items-center" style={{ marginBottom: card.barGap }}>
            <GlassOrb variant="regular" interactive onPress={openModelPicker} borderRadius={999} accessibilityLabel="Choose a model to start">
              <View className="flex-row items-center" style={{ height: 34, paddingLeft: 12, paddingRight: 14, gap: 6 }}>
                <CircleDashed size={iconSize.md} color={colors.labelSecondary} strokeWidth={strokeWidth.heavy} />
                <Text className="font-sans text-footnote text-label-secondary">Choose a model to start</Text>
              </View>
            </GlassOrb>
          </View>
        ) : null}
        <AttachPanel
          visible={isAttachOpen}
          onClose={closeAttach}
          onAttach={onAttach}
          currentCount={attachments.length}
          chatId={chatId}
        />
        {validatedAttachments.length > 0 ? (
          // The strip floats above the composer at its width, on its own surface; each bad item carries its own reason.
          <View
            className="bg-card self-center"
            style={{
              marginHorizontal: card.sidePad,
              marginBottom: strip.gap,
              width: `100%`,
              maxWidth: strip.maxWidth,
              padding: strip.pad,
              gap: strip.gap,
              borderRadius: strip.radius,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.separator,
            }}
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: strip.gap, alignItems: "flex-start" }}>
              {validatedAttachments.map((a) => (
                <AttachmentChip
                  key={a.id}
                  filename={a.filename}
                  isImage={a.mimeType?.startsWith("image/") === true}
                  uri={a.uri}
                  sizeBytes={a.sizeBytes}
                  invalid={a.status === "invalid"}
                  {...(a.invalidReason !== undefined ? { reason: invalidReasonText(a.invalidReason, a.filename) } : {})}
                  onRemove={() => onRemoveAttachment(a.id)}
                />
              ))}
            </ScrollView>
            {isAttachmentTotalTooLarge ? (
              <View className="flex-row items-center" style={{ gap: 6 }}>
                <CircleAlert size={iconSize.sm} color={colors.destructive} strokeWidth={strokeWidth.bold} />
                <Text className="flex-1 font-sans text-caption-1 text-foreground">{TOTAL_TOO_LARGE_TEXT}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {/* Orb-row vertical padding is exact pt from the token (py-2.5 renders 8.75 under the 14px rem) so the blur height and jump-arrow anchor math stay true. */}
        <View
          className="bg-card"
          onLayout={handleCardLayout}
          style={{
            marginHorizontal: card.sidePad,
            borderRadius: card.radius,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
            paddingTop: card.padTop,
            paddingRight: card.padRight,
            paddingBottom: card.padBottom,
            paddingLeft: card.padLeft,
            gap: card.gap,
          }}
        >
          {isEditing ? (
            <View className="flex-row items-center" style={{ gap: 6, marginTop: -6, marginRight: -4 }}>
              <Pencil size={iconSize.sm} color={colors.labelSecondary} strokeWidth={strokeWidth.heavy} />
              <Text className="flex-1 font-sans font-semibold text-footnote text-label-secondary">Editing message</Text>
              <Pressable
                onPress={stopEdit}
                accessibilityLabel="Stop editing"
                testID="composer-stop-edit"
                className="items-center justify-center rounded-full bg-fill-tertiary"
                style={{ width: 28, height: 28 }}
                hitSlop={8}
              >
                <X size={iconSize.md} color={colors.foreground} strokeWidth={strokeWidth.heavy} />
              </Pressable>
            </View>
          ) : null}
          <TextField
            value={text}
            focusSignal={focusSignal}
            onChangeText={setText}
            placeholder="Ask anything"
            multiline
            maxLines={COMPOSER_MAX_LINES}
            lineHeight={componentLayout.composer.inputLineHeight}
            // Always editable: the user can compose their next message while the assistant is still streaming. The send button stays in STOP mode mid-stream, so this only enables typing — not sending (a send queue comes later).
            editable
            testID="composer-input"
            containerClassName="flex-1"
            // Line-height locked to the shared token (iOS body 17/22) so the maxLines computation stays accurate.
            inputStyle={{
              fontSize: componentLayout.composer.inputFontSize,
              lineHeight: componentLayout.composer.inputLineHeight,
              letterSpacing: componentLayout.composer.inputAccentLetterSpacing,
              color: colors.foreground,
            }}
          />
          <View className="flex-row items-center" style={{ gap: card.barGap }}>
            <Pressable
              onPress={isAttachOpen ? closeAttach : openAttach}
              accessibilityLabel={isAttachOpen ? "Close attach panel" : "Attach"}
              testID="composer-attach"
              className="items-center justify-center rounded-full bg-fill-tertiary"
              style={{ width: card.buttonSize, height: card.buttonSize }}
            >
              {/* The plus turns into a cross in place while the panel is open. */}
              {isAttachOpen ? (
                <X size={iconSize["2xl"]} color={colors.foreground} strokeWidth={strokeWidth.medium} />
              ) : (
                <Plus size={iconSize["2xl"]} color={colors.foreground} strokeWidth={strokeWidth.medium} />
              )}
            </Pressable>
            {/* Search shows only for a model that supports tools, and Thinking only for one that reasons; each is remembered per chat. */}
            {hasWebSearch ? (
              <PillToggle
                icon={Globe}
                label="Search"
                isOn={webSearchEnabled}
                onPress={(): void => {
                  setWebSearchEnabled(!webSearchEnabled);
                  haptics.light();
                }}
                testID="composer-web-toggle"
              />
            ) : null}
            {hasThinking ? (
              <PillToggle
                icon={Brain}
                label="Thinking"
                isOn={thinkEnabled}
                onPress={(): void => {
                  setThinkEnabled(!thinkEnabled);
                  haptics.light();
                }}
                testID="composer-think-toggle"
              />
            ) : null}
            <View className="flex-1" />
            {/* Send / Stop: a solid label-colored disc once armed (text or a running reply), the quiet fill otherwise. */}
            <Pressable
              disabled={sendDisabled}
              onPress={handleSend}
              accessibilityLabel={isStopMode ? "Stop generation" : "Send message"}
              testID="composer-send"
              className={isStopMode || hasText ? "items-center justify-center rounded-full bg-foreground" : "items-center justify-center rounded-full bg-fill-tertiary"}
              style={{ width: card.buttonSize, height: card.buttonSize }}
            >
              <Animated.View className="absolute items-center justify-center" style={sendStyle}>
                <ArrowUp
                  size={iconSize.xl}
                  color={hasText ? colors.background : colors.labelTertiary}
                  strokeWidth={strokeWidth.heavy}
                />
              </Animated.View>
              <Animated.View className="absolute items-center justify-center" style={stopStyle}>
                <Square size={iconSize.md} color={colors.background} fill={colors.background} strokeWidth={strokeWidth.heavy} />
              </Animated.View>
            </Pressable>
          </View>
        </View>
        {shouldShowDisclaimer && !isKeyboardVisible ? (
          <Text className="mt-2 text-center font-sans text-footnote text-label-secondary">
            Quock can make mistakes. Check important info.
          </Text>
        ) : null}
        {jumpToLatestOrb !== null ? (
          // One arrow for every state, out of flow so warning texts / chip band grow without moving it. Inline style
          // carries the computed bottom (restingBottomPad + orbRowPaddingY*2 + orbSize) that lands it above the send orb.
          <View
            pointerEvents="box-none"
            className="pr-3"
            style={{
              position: "absolute",
              right: 0,
              bottom: restingBottomPad + cardHeight + card.jumpGap,
              zIndex: zLayer.composer + 1,
              elevation: zLayer.composer + 1,
            }}
          >
            {jumpToLatestOrb}
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
