// What floats above the composer card: the + panel, which unfolds out of + and folds back into it, the attachment
// strip, and the scroll-to-latest orb over both.

import React, { useMemo, useState } from "react";
import { View } from "react-native";
import ArrowDown from "lucide-react-native/icons/arrow-down";
import { AttachmentStrip } from "@/components/chat/AttachmentStrip";
import { ReadingColumn } from "@/components/layout/ReadingColumn";
import { Unfold } from "@/components/layout/Unfold";
import { OrbButton } from "@/components/patterns/OrbButton";
import { useIconCircleSize } from "@/components/ui/IconButton";
import { componentLayout, zLayer } from "@/lib/design/tokens";
import type { UiAttachment } from "@/modules/chat/types";

const CARD = componentLayout.composerCard;
const PANEL = componentLayout.attachPanel;

export interface ComposerFloatingStackProps {
  // The attach panel, drawn above the strip while it is open.
  panel: React.ReactNode;
  isPanelOpen: boolean;
  attachments: UiAttachment[];
  isTotalTooLarge: boolean;
  onRemoveAttachment: (id: string) => void;
  // The card's own height, which the orb floats over.
  cardHeight: number;
  // How far below the card's top + has its centre: the panel grows out of it.
  plusCentreY: number;
  // The composer's own bottom pad, under the card.
  bottomPad: number;
  isJumpToLatestVisible: boolean;
  onJumpToLatest?: () => void;
}

export function ComposerFloatingStack({
  panel,
  isPanelOpen,
  attachments,
  isTotalTooLarge,
  onRemoveAttachment,
  cardHeight,
  plusCentreY,
  bottomPad,
  isJumpToLatestVisible,
  onJumpToLatest,
}: ComposerFloatingStackProps): React.ReactElement {
  const [stripHeight, setStripHeight] = useState<number>(0);
  const buttonSize = useIconCircleSize("md");
  // Between the stack and the card: the strip and its gap, when there is one.
  const stripRise = attachments.length > 0 ? stripHeight + CARD.floatGap : 0;
  // Measured from the panel's own foot, which its bottom margin keeps a gap above the strip or card.
  const plusAnchor = useMemo(
    () => ({
      x: CARD.padLeft + buttonSize / 2,
      y: PANEL.gap + stripRise + plusCentreY,
      diameter: buttonSize,
    }),
    [buttonSize, plusCentreY, stripRise],
  );
  return (
    <>
      <ReadingColumn surface="composer">
        <Unfold
          isOpen={isPanelOpen && panel !== null}
          anchor={plusAnchor}
          style={{ marginBottom: PANEL.gap }}
        >
          {panel}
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
      {isJumpToLatestVisible && onJumpToLatest && !isPanelOpen ? (
        // Out of flow, centred above the topmost floating card (the strip when present); hidden while the + panel is open.
        <View
          pointerEvents="box-none"
          className="absolute left-0 right-0 items-center"
          style={{
            bottom: bottomPad + cardHeight + stripRise + CARD.jumpGap,
            zIndex: zLayer.composerOrb,
            elevation: zLayer.composerOrb,
          }}
        >
          <OrbButton
            icon={ArrowDown}
            iconSize="xl"
            onPress={onJumpToLatest}
            accessibilityLabel="Scroll to latest"
          />
        </View>
      ) : null}
    </>
  );
}
