// Dev only: the Home frames, each rendering the production components with mock data.

import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import Plus from "lucide-react-native/icons/plus";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AttachPanelView } from "@/components/chat/AttachSheet";
import { ComposerView } from "@/components/chat/ComposerView";
import { EmptyState } from "@/components/chat/EmptyState";
import { PhotoViewer } from "@/components/chat/PhotoViewer";
import { FloatingHeaderView } from "@/components/layout/FloatingHeader";
import { PREVIEW_PROFILE } from "@/components/dev/previews/previewProfile";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import { DEFAULT_BOTTOM_INSET } from "@/modules/chat/constants";
import { homeHeroRoom } from "@/modules/chat/lib/homeHeroRoom";
import type { UiAttachment } from "@/modules/chat/types";
import { WithArt } from "@/components/dev/previews/home-art";

const noop = (): void => undefined;
const GREETING = "Good morning, Alex";

interface SceneConfig {
  model?: { name: string; isOnDevice: boolean } | null;
  greeting?: string;
  text?: string;
  hasSearch?: boolean;
  isSearchOn?: boolean;
  hasThinking?: boolean;
  isThinkingOn?: boolean;
  attachments?: UiAttachment[];
  isTotalTooLarge?: boolean;
  isPanelOpen?: boolean;
  isPanelFull?: boolean;
  isPanelThinkingAvailable?: boolean;
  isDropTarget?: boolean;
  isEditing?: boolean;
  // Focuses the field so the keyboard comes up, as the keyboard frames draw it.
  isFocused?: boolean;
  // Replaces the hero (the conversation frames show a thread instead).
  thread?: React.ReactNode;
  overlay?: React.ReactNode;
}

// Home as ChatHome lays it out: the hero in the room the composer and keyboard leave, the composer over it.
function HomeScene({
  model = { name: "glm-5.3", isOnDevice: false },
  greeting = GREETING,
  text = "",
  hasSearch = true,
  isSearchOn = true,
  hasThinking = true,
  isThinkingOn = false,
  attachments = [],
  isTotalTooLarge = false,
  isPanelOpen = false,
  isPanelFull = false,
  isPanelThinkingAvailable = true,
  isDropTarget = false,
  isEditing = false,
  isFocused = false,
  thread,
  overlay,
}: SceneConfig): React.ReactElement {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<string>(text);
  // Opened after the first frame, as a tap opens it: the + panel's system glass, mounted with the screen's first frame, draws blank.
  const [isOpen, setIsOpen] = useState<boolean>(false);
  // The panel unfolds out of +, which sits a known distance above the card's foot.
  const [cardHeight, setCardHeight] = useState<number>(0);
  useEffect(() => {
    if (isPanelOpen) setIsOpen(true);
  }, [isPanelOpen]);
  const [isSearch, setIsSearch] = useState<boolean>(isSearchOn);
  const [isThinking, setIsThinking] = useState<boolean>(isThinkingOn);
  const [composerHeight, setComposerHeight] = useState<number>(DEFAULT_BOTTOM_INSET);
  const [fieldGrowth, setFieldGrowth] = useState<number>(0);
  const isKeyboardVisible = useKeyboardState((s) => s.isVisible);
  const keyboardHeight = useKeyboardState((s) => s.height);
  const room = homeHeroRoom({
    top: insets.top + componentLayout.floatingHeader.orbHeight,
    composerHeight,
    fieldGrowth,
    keyboardHeight: isKeyboardVisible ? keyboardHeight : 0,
    safeBottom: insets.bottom,
    isCrowded: isOpen && attachments.length > 0,
  });
  const isLocal = model?.isOnDevice === true;
  return (
    <View className="flex-1 bg-background">
      {thread ?? <EmptyState isCompact={isKeyboardVisible || isOpen} room={room} heroOverride={{ title: greeting, subtitle: "What can I help with?" }} />}
      <FloatingHeaderView
        modelName={model === null ? null : model.name}
        isOnDevice={isLocal}
        isNewChat={thread === undefined}
        isChatPending={false}
        profile={PREVIEW_PROFILE}
        onOpenChats={noop}
        onOpenModelPicker={noop}
        onMore={noop}
        onNewChat={noop}
      />
      <ComposerView
        text={draft}
        onChangeText={setDraft}
        isEditing={isEditing}
        onStopEdit={noop}
        attachments={attachments}
        isTotalTooLarge={isTotalTooLarge}
        onRemoveAttachment={noop}
        isAttachOpen={isOpen}
        onToggleAttach={(): void => setIsOpen((v) => !v)}
        cardHeight={cardHeight}
        onCardHeightChange={setCardHeight}
        panel={
          isOpen ? (
            <AttachPanelView
              isFull={isPanelFull}
              hasThinking={isPanelThinkingAvailable}
              isThinkingOn={isThinking}
              thinkingSubtitle={isPanelThinkingAvailable ? "Reason step by step before replying" : `Not available with ${model?.name ?? "this model"}`}
              onCamera={noop}
              onPhotos={noop}
              onFiles={noop}
              onToggleThinking={setIsThinking}
            />
          ) : null
        }
        hasWebSearch={hasSearch && !isLocal}
        isSearchOn={isSearch}
        onToggleSearch={(): void => setIsSearch((v) => !v)}
        hasThinking={hasThinking}
        isThinkingOn={isThinking}
        onToggleThinking={(): void => setIsThinking((v) => !v)}
        isStopMode={false}
        isSendEnabled={draft.trim().length > 0 && model !== null && !isTotalTooLarge && !attachments.some((a) => a.status === "invalid")}
        onSend={noop}
        onSubmit={noop}
        isModelMissing={model === null}
        onPickModel={noop}
        shouldShowDisclaimer={thread === undefined}
        isDropTarget={isDropTarget}
        onHeightChange={setComposerHeight}
        onFieldGrowthChange={setFieldGrowth}
        {...(isFocused ? { focusSignal: 1 } : {})}
      />
      {overlay}
    </View>
  );
}

const DRAG_SHADOW = "0 18px 40px rgba(0, 0, 0, 0.28), 0 0 0 0.5px rgba(0, 0, 0, 0.08)";
const BADGE_SHADOW = "0 2px 6px rgba(0, 0, 0, 0.2)";

// iOS draws a dragged photo and its green copy badge itself; this stand-in draws them where the frame does.
function DraggedPhoto(): React.ReactElement {
  const c = useThemeColors();
  const blob = (left: number, top: number, width: number, height: number, color: string): React.ReactElement => (
    <View style={{ position: "absolute", left, top, width, height, borderRadius: 999, backgroundColor: color }} />
  );
  return (
    <>
      <View
        pointerEvents="none"
        style={{ position: "absolute", left: 196, bottom: 112, width: 128, height: 96, borderRadius: 16, overflow: "hidden", backgroundColor: c.cyan, boxShadow: DRAG_SHADOW, zIndex: 70 }}
      >
        {blob(22, 14, 20, 20, c.yellow)}
        {blob(-40, 46, 140, 90, c.mint)}
        {blob(36, 56, 150, 90, c.green)}
      </View>
      <View
        pointerEvents="none"
        className="items-center justify-center"
        style={{ position: "absolute", left: 310, bottom: 192, width: 26, height: 26, borderRadius: 999, backgroundColor: c.green, boxShadow: BADGE_SHADOW, zIndex: 71 }}
      >
        <Plus size={16} color={c.primaryForeground} strokeWidth={3} />
      </View>
    </>
  );
}

const photo = (id: string, name: string, uri: string, over: Partial<UiAttachment> = {}): UiAttachment => ({
  id,
  filename: name,
  uri,
  mimeType: "image/jpeg",
  sizeBytes: 3_000_000,
  status: "ready",
  ...over,
});

const file = (id: string, name: string, sizeBytes: number, over: Partial<UiAttachment> = {}): UiAttachment => ({
  id,
  filename: name,
  uri: `file:///${name}`,
  mimeType: "application/pdf",
  sizeBytes,
  status: "ready",
  ...over,
});

const LONG_NOTE =
  "Help me rewrite this note to the team so it sounds warmer but stays clear. Here it is: starting Monday the weekly sync moves from Tuesday to Thursday at 10:00, because half of us are on calls with the Lisbon office on Tuesdays. The agenda doc stays the same, so please add your updates by Wednesday evening. If the new slot doesn’t work for you, tell me this week and we’ll find another one. Keep it under 120 words.";

export const previews: Record<string, () => React.ReactElement> = {
  "Home · empty": () => <HomeScene />,
  "Home · evening": () => <HomeScene greeting="Good evening, Alex" />,
  "Home · keyboard": () => <HomeScene isFocused />,
  "Home · typing": () => <HomeScene isFocused text="Plan a slow weekend in Turin for two: one great dinner, a museum that isn’t the Egyptian one, and a Sunday walk." />,
  "Home · typing long": () => <HomeScene isFocused text={LONG_NOTE} />,
  "Home · attach panel": () => <HomeScene isPanelOpen isThinkingOn />,
  "Home · search off": () => <HomeScene isSearchOn={false} />,
  "Home · attachments": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          text="Does the budget cover these receipts?"
          attachments={[
            photo("1", "lake.jpg", a.lake),
            photo("2", "receipt.jpg", a.receipt, { status: "preparing", progress: 0.64 }),
            file("3", "Budget 2026.pdf", 1_258_291),
          ]}
        />
      )}
    />
  ),
  "Home · attachment invalid": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          model={{ name: "gpt-oss:120b", isOnDevice: false }}
          text="What do these slides say about Q3?"
          attachments={[
            photo("1", "whiteboard.jpg", a.whiteboard, { status: "invalid", invalidReason: "vision_required" }),
            file("2", "Q3 review.pdf", 39_845_888, { status: "invalid", invalidReason: "too_large" }),
          ]}
        />
      )}
    />
  ),
  "Home · attachments too large": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          text="Does the survey match these two photos?"
          isTotalTooLarge
          attachments={[
            photo("1", "lake.jpg", a.lake, { sizeBytes: 4_800_000 }),
            photo("2", "espresso.jpg", a.espresso, { sizeBytes: 5_100_000 }),
            file("3", "Site survey.pdf", 13_002_342),
          ]}
        />
      )}
    />
  ),
  "Home · unsupported file": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          text="Is there room for a desk by the window?"
          attachments={[
            photo("1", "living room.jpg", a.livingRoom),
            file("2", "Floor plan.dwg", 2_516_582, { mimeType: "application/octet-stream", status: "invalid", invalidReason: "unsupported_type" }),
          ]}
        />
      )}
    />
  ),
  "Home · attach limits": () => (
    <WithArt
      render={(a) => (
        <HomeScene
          model={{ name: "ministral-3:14b", isOnDevice: false }}
          text="Which of these receipts are over €50?"
          hasThinking={false}
          isPanelOpen
          isPanelFull
          isPanelThinkingAvailable={false}
          attachments={[
            photo("1", "1", a.receipt),
            photo("2", "2", a.receipt),
            photo("3", "3", a.espresso),
            photo("4", "4", a.receipt),
            photo("5", "5", a.lake),
            photo("6", "6", a.receipt),
            photo("7", "7", a.espresso),
            photo("8", "8", a.lake),
          ]}
        />
      )}
    />
  ),
  "Home · drop image": () => <HomeScene isDropTarget overlay={<DraggedPhoto />} />,
  "Home · photo viewer": () => (
    <WithArt render={(a) => <PhotoViewer isOpen uri={a.lake} filename="lake.jpg" stamp="Today, 9:41 AM" onClose={noop} />} />
  ),
  "Home · local model": () => <HomeScene model={{ name: "qwen3.5:0.8b", isOnDevice: true }} />,
  "Home · no model": () => <HomeScene model={null} />,
};
