// The composer as drawn: one solid card with the field on top and the + / Search / Thinking / send bar under it, the
// attachment strip and the attach panel floating above, the no-model hint, and the Home disclaimer below.

import React, { useCallback, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import Brain from "lucide-react-native/icons/brain";
import CircleDashed from "lucide-react-native/icons/circle-dashed";
import Globe from "lucide-react-native/icons/globe";
import ImagePlus from "lucide-react-native/icons/image-plus";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import X from "lucide-react-native/icons/x";
import { ComposerDisclaimer, useDisclaimerRoom } from "@/components/chat/ComposerDisclaimer";
import { ComposerFloatingStack } from "@/components/chat/ComposerFloatingStack";
import { useComposerPullDown } from "@/components/chat/keyboardDismissal";
import { useComposerLift } from "@/components/chat/useComposerLift";
import { useKeyboardOwner } from "@/components/chat/useKeyboardOwner";
import { OrbButton } from "@/components/patterns/OrbButton";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { IconButton, useIconCircleSize } from "@/components/ui/IconButton";
import { useSwap } from "@/components/ui/useSwap";
import { PillToggle } from "@/components/ui/PillToggle";
import { Pressable } from "@/components/ui/Pressable";
import { ReadingColumn } from "@/components/layout/ReadingColumn";
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useSettledKeyboard } from "@/lib/device/settledKeyboard";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout, opacity, zLayer } from "@/lib/design/tokens";
import { COMPOSER_MAX_LINES, COMPOSER_MAX_LINES_LARGE } from "@/modules/chat/constants";
import type { ComposerViewProps } from "@/components/chat/composerViewProps";

const CARD = componentLayout.composerCard;
const COMPOSER = componentLayout.composer;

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
  onDisclaimerHeightChange,
  isJumpToLatestVisible = false,
  onJumpToLatest,
  onCardHeightChange,
  cardHeight = 0,
  cardRef,
  onFieldFocusChange,
  isDisabled = false,
}: ComposerViewProps): React.ReactElement {
  const colors = useThemeColors();
  const { insets } = useDevice();
  // Cover bottom edge → top of orbs so the gradient's 0% mark lands exactly on the orb seam.
  const composerBlurHeight = insets.bottom + COMPOSER.orbRowPaddingY + COMPOSER.orbSize;
  const isKeyboardVisible = useSettledKeyboard((k) => k.isVisible);
  // Up, but below an iPad window that ends above it, the keyboard covers nothing.
  const isUnderKeyboard = useSettledKeyboard((k) => k.height > 0);
  // Lifts only for its own field: the drawer's search and its rename alert raise the keyboard over a page that stays put.
  const { isOwner: isOwningKeyboard, noteFocus } = useKeyboardOwner(!isDropTarget);
  const isSendArmed = isStopMode || isSendEnabled;
  // At accessibility sizes the field, its line and the round controls grow with the text, as the AX3 frame draws them.
  const { isLarge, fontScale } = useTextScale();
  const fieldLineHeight = Math.round(COMPOSER.inputLineHeight * fontScale);
  const maxLines = isLarge ? COMPOSER_MAX_LINES_LARGE : COMPOSER_MAX_LINES;
  const buttonSize = useIconCircleSize("md");
  // Send gives way to stop and back: the new face rises into place.
  const { first: sendStyle, second: stopStyle } = useSwap(isStopMode);
  // Constant inner pad, part of it given back = one interpolated lift landing at minBottomPad above the keyboard.
  const restingBottomPad = Math.max(insets.bottom, COMPOSER.minBottomPad);
  const { height: disclaimerHeight, measure } = useDisclaimerRoom(shouldShowDisclaimer, onDisclaimerHeightChange);
  const liftStyle = useComposerLift(isOwningKeyboard, restingBottomPad - COMPOSER.minBottomPad + disclaimerHeight);
  const handleCardLayout = useCallback(
    (e: LayoutChangeEvent): void => onCardHeightChange?.(Math.round(e.nativeEvent.layout.height)),
    [onCardHeightChange],
  );
  // + opens the bar, so the bar's top inside the card places it, wrapped or not.
  const [barTop, setBarTop] = useState<number>(0);
  const maxFieldHeight = maxLines * fieldLineHeight;
  const pull = useComposerPullDown({ isEnabled: isKeyboardVisible, barTop, isEmpty: text === "", maxFieldHeight });
  const { noteFieldHeight } = pull;
  const handleComposerLayout = useCallback(
    (e: LayoutChangeEvent): void => onHeightChange?.(Math.round(e.nativeEvent.layout.height)),
    [onHeightChange],
  );
  const handleFieldLayout = useCallback(
    (e: LayoutChangeEvent): void => {
      const height = Math.round(e.nativeEvent.layout.height);
      noteFieldHeight(height);
      onFieldGrowthChange?.(Math.max(0, height - fieldLineHeight));
    },
    [fieldLineHeight, noteFieldHeight, onFieldGrowthChange],
  );
  // The drop outline is 2pt; the card paddings already absorb the frames' 1pt resting border, so the card grows by the
  // rest, to the drop frame's 102pt.
  const borderWidth = isDropTarget ? CARD.dropBorder : StyleSheet.hairlineWidth;
  const inset = isDropTarget ? CARD.dropBorder - CARD.frameBorder : 0;
  const padTop = isLarge ? CARD.ax.padTop : CARD.padTop;
  const sendBg = isSendArmed ? colors.foreground : colors.fillTertiary;
  const sendGlyph = isSendArmed ? colors.background : colors.labelTertiary;
  return (
    <Animated.View style={[{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: zLayer.composer }, liftStyle]}>
      {/* Total blur at the screen edge, gone exactly at the orb seam; the wash is solid under the card so the thread never
          shows below it. Hidden with the keyboard up: it would sit on the keyboard surface, which has its own material. */}
      {!isUnderKeyboard ? (
        <ScrollEdgeBlur
          edge="bottom"
          height={composerBlurHeight}
          intensity={componentLayout.scrollEdgeBlur.intensity}
          fade={{ color: colors.background, height: componentLayout.scrollEdgeBlur.bottomFade, solid: restingBottomPad }}
        />
      ) : null}
      <View style={{ position: "relative", paddingBottom: restingBottomPad }} onLayout={handleComposerLayout}>
        {/* design: 10-home.html#Home · no model */}
        {isModelMissing ? (
          <View className="items-center" style={{ marginBottom: CARD.hintGap, paddingHorizontal: CARD.sidePad }}>
            <OrbButton icon={CircleDashed} label="Choose a model to start" onPress={onPickModel} accessibilityLabel="Choose a model to start" isDisabled={isDisabled} />
          </View>
        ) : null}
        <ComposerFloatingStack
          panel={panel}
          isPanelOpen={isAttachOpen}
          attachments={attachments}
          isTotalTooLarge={isTotalTooLarge}
          onRemoveAttachment={onRemoveAttachment}
          card={{ height: cardHeight, barTop, bottomPad: restingBottomPad }}
          onJumpToLatest={isJumpToLatestVisible ? onJumpToLatest : undefined}
          isDisabled={isDisabled}
        />
        {/* The strip and the card share the reading column (on iPhone the card reaches 12 from the edge). */}
        <ReadingColumn surface="composer">
        <GestureDetector gesture={pull.card}>
        <View
          ref={cardRef}
          className="bg-card"
          onLayout={handleCardLayout}
          style={{
            borderRadius: CARD.radius,
            borderWidth,
            borderColor: isDropTarget ? colors.primary : colors.separator,
            boxShadow: isDropTarget
              ? `${boxShadow.dropHalo(colors.primary, CARD.dropRing)}, ${boxShadow.composerCard}`
              : boxShadow.composerCard,
            paddingTop: padTop - inset,
            paddingRight: CARD.padRight - inset,
            paddingBottom: CARD.padBottom - inset,
            paddingLeft: CARD.padLeft - inset,
            gap: isLarge ? CARD.ax.gap : CARD.gap,
            ...(isDisabled ? { opacity: opacity.disabled } : null),
          }}
        >
          {/* design: 20-conversation.html#Conversation · editing */}
          {isEditing ? (
            <HStack gap={CARD.editStrip.gap} style={{ marginTop: -CARD.editStrip.pullTop, marginRight: -CARD.editStrip.pullRight }}>
              <Icon icon={Pencil} size="sm" stroke="heavy" tone="muted" />
              <Text variant="footnote" weight="semibold" tone="muted" className="flex-1">Editing message</Text>
              <IconButton
                variant="circle"
                icon={X}
                iconSize="md"
                stroke="max"
                onPress={onStopEdit}
                accessibilityLabel="Stop editing"
                testID="composer-stop-edit"
              />
            </HStack>
          ) : null}
          {/* design: 10-home.html#Home · drop image */}
          {isDropTarget ? (
            <HStack gap={CARD.barGap} style={{ minHeight: fieldLineHeight }}>
              <Icon icon={ImagePlus} size="orb" tone="accent" />
              <Text weight="semibold" tone="accent">Drop to attach</Text>
            </HStack>
          ) : (
            <View onLayout={handleFieldLayout}>
              {/* design: 10-home.html#Home · typing */}
              {/* design: 10-home.html#Home · typing long */}
              <TextField
                value={text}
                focusSignal={focusSignal ?? 0}
                onChangeText={onChangeText}
                onSubmit={onSubmit}
                onFocus={(): void => {
                  noteFocus(true);
                  onFieldFocusChange?.(true);
                }}
                onBlur={(): void => {
                  noteFocus(false);
                  onFieldFocusChange?.(false);
                }}
                onSelectionChange={pull.noteSelection}
                gesture={pull.field}
                placeholder="Ask anything"
                isMultiline
                maxLines={maxLines}
                lineHeight={fieldLineHeight}
                paddingY={0}
                // Always editable: the next message can be written while the assistant is still streaming; send stays stop until it ends.
                isDisabled={false}
                testID="composer-input"
                containerClassName="self-stretch"
                inputStyle={{
                  fontSize: COMPOSER.inputFontSize,
                  lineHeight: COMPOSER.inputLineHeight,
                  color: colors.foreground,
                }}
              />
            </View>
          )}
          {/* At accessibility sizes, or in a narrow iPad window, the toggles may not fit beside + and send: the row wraps. */}
          <HStack gap={CARD.barGap} isWrapping onLayout={(e): void => setBarTop(e.nativeEvent.layout.y)}>
            <IconButton
              variant="circle"
              size="md"
              icon={isAttachOpen ? X : Plus}
              iconSize="orb"
              stroke="bold"
              tone="default"
              onPress={onToggleAttach}
              accessibilityLabel={isAttachOpen ? "Close attach panel" : "Attach"}
              testID="composer-attach"
            />
            {/* Search shows for a model that supports tools, and while no model is chosen so its state is kept; Thinking
                appears next to it once switched on; each is remembered per chat. */}
            {/* design: 10-home.html#Home · search off */}
            {/* design: 10-home.html#Home · local model */}
            {hasWebSearch ? (
              // VoiceOver reads the toggle by what it does, "Web search", while the pill keeps its short word.
              <PillToggle
                icon={Globe}
                label="Search"
                accessibilityLabel="Web search"
                isOn={isSearchOn}
                onPress={onToggleSearch}
                testID="composer-web-toggle"
              />
            ) : null}
            {hasThinking && isThinkingOn ? (
              <PillToggle icon={Brain} label="Thinking" isOn onPress={onToggleThinking} testID="composer-think-toggle" />
            ) : null}
            {/* Send / Stop: a solid label-colored disc once armed (a sendable message or a running reply), the quiet fill otherwise. */}
            <View className="grow items-end">
              <Pressable
                isDisabled={!isSendArmed}
                onPress={onSend}
                accessibilityLabel={isStopMode ? "Stop generation" : "Send message"}
                testID="composer-send"
                className="items-center justify-center rounded-full"
                style={{ width: buttonSize, height: buttonSize, backgroundColor: sendBg }}
              >
                <Animated.View className="absolute items-center justify-center" style={sendStyle}>
                  <Icon icon={ArrowUp} size={isLarge ? CARD.ax.sendGlyph : CARD.sendGlyph} stroke="max" color={sendGlyph} />
                </Animated.View>
                <Animated.View className="absolute items-center justify-center" style={stopStyle}>
                  <View style={{ width: CARD.stopGlyph, height: CARD.stopGlyph, borderRadius: CARD.stopGlyphRadius, backgroundColor: colors.background }} />
                </Animated.View>
              </Pressable>
            </View>
          </HStack>
        </View>
        </GestureDetector>
        </ReadingColumn>
        {shouldShowDisclaimer ? (
          <ComposerDisclaimer isCovered={isUnderKeyboard} onHeightChange={measure} />
        ) : null}
      </View>
    </Animated.View>
  );
}
