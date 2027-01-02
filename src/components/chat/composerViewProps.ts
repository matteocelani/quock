// What the composer as drawn takes: kept beside ComposerView so the view stays one screen of layout.

import type React from "react";
import type { View } from "react-native";
import type { UiAttachment } from "@/modules/chat/types";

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
  // Draws the attach panel, which opens above the strip, within the height left for it.
  panel: (room: number) => React.ReactNode;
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
  onSubmit: (text?: string) => void;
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
  // The line under the card, counted in the height above and sunk under the keyboard; 0 without one.
  onDisclaimerHeightChange?: (height: number) => void;
  // The scroll-to-latest button rides the composer's keyboard lift, so it is hosted here.
  isJumpToLatestVisible?: boolean;
  onJumpToLatest?: () => void;
  // Reports the card's own height, so the jump button can sit above it.
  onCardHeightChange?: (height: number) => void;
  cardHeight?: number;
  // The card's own view, so the drop region can follow it; and the field's focus, which decides who gets a pasted image.
  cardRef?: React.Ref<View>;
  onFieldFocusChange?: (isFocused: boolean) => void;
  // Dims the solid card only: the glass above it takes its own disabled state, as glass under a faded parent draws blank.
  isDisabled?: boolean;
}
