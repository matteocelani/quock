// What floats above the composer card: the + panel, which unfolds out of + and folds back into it, the attachment
// strip, the no-model hint over them, and the scroll-to-latest orb.

import React, { useMemo, useState } from "react";
import { View } from "react-native";
import ArrowDown from "lucide-react-native/icons/arrow-down";
import CircleDashed from "lucide-react-native/icons/circle-dashed";
import { AttachmentStrip } from "@/components/chat/AttachmentStrip";
import { attachPanelRoom, useKeyboardGivesWay } from "@/components/chat/attachPanelRoom";
import { headerCapsuleAnchor } from "@/components/layout/FloatingHeader";
import { ReadingColumn } from "@/components/layout/ReadingColumn";
import { Unfold } from "@/components/layout/Unfold";
import { OrbButton } from "@/components/patterns/OrbButton";
import { useIconCircleSize } from "@/components/ui/IconButton";
import { componentLayout, zLayer } from "@/lib/design/tokens";
import { useDevice, useLayoutMetrics } from "@/lib/device/DeviceProvider";
import { useSettledKeyboard } from "@/lib/device/settledKeyboard";
import type { UiAttachment } from "@/modules/chat/types";

const CARD = componentLayout.composerCard;
const PANEL = componentLayout.attachPanel;

// The card under the stack: its height, where its bar (which + opens) starts inside it, and the pad below it
// with Home's disclaimer, which the keyboard covers.
export interface ComposerFloatingCard {
  height: number;
  barTop: number;
  bottomPad: number;
  disclaimer: number;
}

export interface ComposerFloatingStackProps {
  // Draws the attach panel, above the strip while it is open, within the height left for it.
  panel: (room: number) => React.ReactNode;
  isPanelOpen: boolean;
  onClosePanel: () => void;
  // Present while there is no model to send to: a hint over the card opens the picker.
  onPickModel?: () => void;
  attachments: UiAttachment[];
  isTotalTooLarge: boolean;
  onRemoveAttachment: (id: string) => void;
  card: ComposerFloatingCard;
  // Absent while there is nothing to jump to.
  onJumpToLatest?: () => void;
  isDisabled?: boolean;
}

export function ComposerFloatingStack({
  panel,
  isPanelOpen,
  onClosePanel,
  onPickModel,
  attachments,
  isTotalTooLarge,
  onRemoveAttachment,
  card,
  onJumpToLatest,
  isDisabled = false,
}: ComposerFloatingStackProps): React.ReactElement {
  const [stripHeight, setStripHeight] = useState<number>(0);
  const [hintHeight, setHintHeight] = useState<number>(0);
  const buttonSize = useIconCircleSize("md");
  const { attachPanelMax } = useLayoutMetrics();
  // Between the stack and the card: the strip and its gap, when there is one.
  const stripRise = attachments.length > 0 ? stripHeight + CARD.floatGap : 0;
  const { window, insets } = useDevice();
  const keyboardHeight = useSettledKeyboard((k) => k.height);
  const isKeyboardUp = keyboardHeight > 0;
  const hintRise = onPickModel !== undefined ? hintHeight + CARD.hintGap : 0;
  const { height: panelRoom, isKeyboardInTheWay } = attachPanelRoom({
    windowHeight: window.height,
    headerBottom: headerCapsuleAnchor(insets.top).bottom,
    // One gap under the panel, one over it.
    stack: hintRise + PANEL.gap + stripRise + card.height + PANEL.gap,
    resting: card.bottomPad + card.disclaimer,
    keyboard: isKeyboardUp ? keyboardHeight + componentLayout.composer.minBottomPad : 0,
  });
  useKeyboardGivesWay({ isOpen: isPanelOpen, isInTheWay: isKeyboardInTheWay, isKeyboardUp, onClose: onClosePanel });
  // Measured from the panel's own foot, which its bottom margin keeps a gap above the strip or card.
  const plusAnchor = useMemo(
    () => ({
      x: CARD.padLeft + buttonSize / 2,
      y: PANEL.gap + stripRise + card.barTop + buttonSize / 2,
      diameter: buttonSize,
    }),
    [buttonSize, card.barTop, stripRise],
  );
  const drawnPanel = panel(panelRoom);
  return (
    <>
      {/* design: 10-home.html#Home · no model */}
      {onPickModel !== undefined ? (
        <View
          className="items-center"
          style={{ marginBottom: CARD.hintGap, paddingHorizontal: CARD.sidePad }}
          onLayout={(e): void => setHintHeight(Math.round(e.nativeEvent.layout.height))}
        >
          <OrbButton icon={CircleDashed} label="Choose a model to start" onPress={onPickModel} accessibilityLabel="Choose a model to start" isDisabled={isDisabled} />
        </View>
      ) : null}
      <ReadingColumn surface="composer">
        <Unfold
          isOpen={isPanelOpen && drawnPanel !== null}
          anchor={plusAnchor}
          style={{ marginBottom: PANEL.gap, maxWidth: attachPanelMax }}
        >
          {drawnPanel}
        </Unfold>
      </ReadingColumn>
      {attachments.length > 0 ? (
        <View
          style={{ marginBottom: CARD.floatGap }}
          onLayout={(e): void =>
            setStripHeight(Math.round(e.nativeEvent.layout.height))
          }
        >
          <ReadingColumn surface="composer">
            <AttachmentStrip
              attachments={attachments}
              isTotalTooLarge={isTotalTooLarge}
              onRemove={onRemoveAttachment}
            />
          </ReadingColumn>
        </View>
      ) : null}
      {onJumpToLatest && !isPanelOpen ? (
        // Out of flow, centred above the topmost floating card (the strip when present); hidden while the + panel is open.
        <View
          pointerEvents="box-none"
          className="absolute left-0 right-0 items-center"
          style={{
            bottom: card.bottomPad + card.height + stripRise + CARD.jumpGap,
            zIndex: zLayer.composerOrb,
            elevation: zLayer.composerOrb,
          }}
        >
          <OrbButton
            icon={ArrowDown}
            iconSize="xl"
            onPress={onJumpToLatest}
            accessibilityLabel="Scroll to latest"
            isDisabled={isDisabled}
          />
        </View>
      ) : null}
    </>
  );
}
