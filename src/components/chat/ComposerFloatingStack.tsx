// What floats above the composer card: the + panel, which unfolds out of + and folds back into it, the attachment
// strip, and the scroll-to-latest orb over both.

import React, { useMemo, useState } from "react";
import { View } from "react-native";
import ArrowDown from "lucide-react-native/icons/arrow-down";
import { AttachmentStrip } from "@/components/chat/AttachmentStrip";
import { AttachPanelRoomProvider, attachPanelRoom } from "@/components/chat/attachPanelRoom";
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

// The card under the stack: its height, where its bar (which + opens) starts inside it, and the pad below it.
export interface ComposerFloatingCard {
  height: number;
  barTop: number;
  bottomPad: number;
}

export interface ComposerFloatingStackProps {
  // The attach panel, drawn above the strip while it is open.
  panel: React.ReactNode;
  isPanelOpen: boolean;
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
  attachments,
  isTotalTooLarge,
  onRemoveAttachment,
  card,
  onJumpToLatest,
  isDisabled = false,
}: ComposerFloatingStackProps): React.ReactElement {
  const [stripHeight, setStripHeight] = useState<number>(0);
  const buttonSize = useIconCircleSize("md");
  const { attachPanelMax } = useLayoutMetrics();
  // Between the stack and the card: the strip and its gap, when there is one.
  const stripRise = attachments.length > 0 ? stripHeight + CARD.floatGap : 0;
  const { window, insets } = useDevice();
  const keyboardHeight = useSettledKeyboard((k) => k.height);
  const underCard = keyboardHeight > 0 ? keyboardHeight + componentLayout.composer.minBottomPad : card.bottomPad;
  const panelRoom = attachPanelRoom({
    windowHeight: window.height,
    headerBottom: headerCapsuleAnchor(insets.top).bottom,
    below: underCard + card.height + stripRise + PANEL.gap,
    gap: PANEL.gap,
  });
  // Measured from the panel's own foot, which its bottom margin keeps a gap above the strip or card.
  const plusAnchor = useMemo(
    () => ({
      x: CARD.padLeft + buttonSize / 2,
      y: PANEL.gap + stripRise + card.barTop + buttonSize / 2,
      diameter: buttonSize,
    }),
    [buttonSize, card.barTop, stripRise],
  );
  return (
    <>
      <ReadingColumn surface="composer">
        <Unfold
          isOpen={isPanelOpen && panel !== null}
          anchor={plusAnchor}
          style={{ marginBottom: PANEL.gap, maxWidth: attachPanelMax }}
        >
          <AttachPanelRoomProvider value={panelRoom}>{panel}</AttachPanelRoomProvider>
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
