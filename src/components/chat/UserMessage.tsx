// User-authored row: optional attachment tiles above a right-aligned bubble, with copy and edit actions below. Edit hands the text to the composer; the bubble wears a ring while it is being edited.

import Check from "lucide-react-native/icons/check";
import Copy from "lucide-react-native/icons/copy";
import Pencil from "lucide-react-native/icons/pencil";
import * as Clipboard from "expo-clipboard";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, View, type NativeSyntheticEvent, type TextLayoutEventData } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { DbAttachment, DbMessage } from "@/lib/db/types";
import { AttachmentChip } from "@/components/chat/AttachmentChip";
import { pdfTrimOf } from "@/modules/chat/lib/pdfTrim";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { HStack } from "@/components/ui/HStack";
import { Link } from "@/components/ui/Link";
import { Text, type TextProps } from "@/components/ui/Text";
import { MacSentAttachments } from "@/components/mac/thread/MacSentAttachments";
import { MacUserActions } from "@/components/mac/thread/MacUserActions";
import { usePhotoUri } from "@/modules/chat/hooks/usePhotoUri";
import { useChatBusyStore } from "@/modules/chat/stores/chatBusy.store";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import { messageCopyFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { surfaceSpring } from "@/lib/design/motion";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { grow, useReadingScale } from "@/lib/device/readingScale";
import { useTextScale } from "@/lib/device/textScale";
import { componentLayout, timingsNamed } from "@/lib/design/tokens";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { MessageAction } from "@/components/chat/ReplyActions";
import type { MessageId } from "@/lib/types/ids";
import { USER_MESSAGE_COLLAPSED_LINES, USER_MESSAGE_FOLD_MIN_CHARS, USER_MESSAGE_ENTER_FADE_MS, USER_MESSAGE_ENTER_TRANSLATE_Y, USER_MESSAGE_FRESH_WINDOW_MS } from "@/modules/chat/constants";

export interface UserMessageProps {
  message: DbMessage;
  attachments?: DbAttachment[];
  onEdit?: (userMessageId: MessageId, newContent: string) => void;
  // A web tool ran for this turn's reply; without it the row's own mark (set by the migration on older turns) stands.
  hasReadWeb?: boolean;
}

const BUBBLE_TEXT: TextProps = IS_MAC_BUILD ? { variant: "reply", style: { lineHeight: macThread.bubbleLineHeight } } : {};

interface PersistedAttachmentChipProps {
  attachment: DbAttachment;
  onOpen: (uri: string) => void;
}

// Sub-component so each chip finds its own photo.
function PersistedAttachmentChip({
  attachment,
  onOpen,
}: PersistedAttachmentChipProps): React.ReactElement {
  const isImage = attachment.mimeType?.startsWith("image/") === true;
  const { uri, withUri } = usePhotoUri(attachment);
  const props: React.ComponentProps<typeof AttachmentChip> = {
    filename: attachment.filename,
    isImage,
    sizeBytes: attachment.sizeBytes,
  };
  if (uri !== undefined) {
    props.uri = uri;
    props.onOpen = (): void => withUri(onOpen);
  }
  // A scan read only up to the page cap keeps its tag for good, and so does a document the text budget cut.
  props.trim = pdfTrimOf(attachment.textContent);
  props.isTextTrimmed = attachment.isTextTrimmed;
  return <AttachmentChip {...props} />;
}

// design: 20-conversation.html#Conversation · long message
function UserMessageImpl({
  message,
  attachments,
  onEdit,
  hasReadWeb = message.hasReadWeb,
}: UserMessageProps): React.ReactElement {
  const { isLarge } = useTextScale();
  const turnGap = grow(componentLayout.thread.turnGap, useReadingScale(), macThread.turnGrowth);
  // Search is on by default, so the line names a search only when one ran.
  const hasSearched = message.sentWithWebSearch && hasReadWeb;
  const info = [hasSearched ? "Web search" : null, message.sentWithThink ? "Thinking" : null].filter(Boolean).join(" · ");
  // Pages the app rendered from a PDF are hidden here: you attached one document, you see one document. They still
  // travel to the model, which is where they earn their keep.
  const picked = useMemo(
    () => attachments?.filter((a) => a.derivedFrom === null) ?? [],
    [attachments],
  );
  const hasAttachments = picked.length > 0;
  // A tapped photo opens in the viewer the chat screen holds.
  const openPhoto = useOverlayStore((st) => st.openPhoto);
  const isEditing = useEditMessageStore((st) => st.editing?.messageId === message.id);
  const startEdit = useEditMessageStore((st) => st.startEdit);
  // Edit rewrites the turns a running reply is still writing, so its icon rests at the unavailable tier until it lands.
  const isChatBusy = useStreamingStore((s) => s.streamingChatIds.has(message.chatId));
  // A turn still starting, or stopped and being taken back, may delete the very rows an edit would work on.
  const isTurnStarting = useChatBusyStore((s) => s.start.has(message.chatId));
  // A long message folds to its first lines, judged by the lines it really takes; the fold is per row, never persisted.
  const canFold =
    message.content.length > USER_MESSAGE_FOLD_MIN_CHARS || message.content.split("\n").length > USER_MESSAGE_COLLAPSED_LINES;
  const [lineCount, setLineCount] = useState<number>(0);
  const handleMeasure = useCallback((e: NativeSyntheticEvent<TextLayoutEventData>): void => {
    setLineCount(e.nativeEvent.lines.length);
  }, []);
  const isLong = canFold && lineCount > USER_MESSAGE_COLLAPSED_LINES;
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const isFolded = isLong && !isExpanded;
  // Gate the entrance to the just-sent turn so recycled cells don't re-fire when scrolling.
  const isFresh = Date.now() - message.createdAt < USER_MESSAGE_FRESH_WINDOW_MS;
  const didAnimateRef = useRef<boolean>(!isFresh);
  // Reduce Motion: the sent turn fades in where it lands, without rising.
  const isReduced = useReducedMotion();
  const translateY = useSharedValue<number>(
    didAnimateRef.current || isReduced ? 0 : USER_MESSAGE_ENTER_TRANSLATE_Y,
  );
  const opacity = useSharedValue<number>(didAnimateRef.current ? 1 : 0);
  useEffect(() => {
    if (didAnimateRef.current) return;
    didAnimateRef.current = true;
    translateY.value = withSpring(0, surfaceSpring);
    opacity.value = withTiming(1, { duration: USER_MESSAGE_ENTER_FADE_MS, reduceMotion: ReduceMotion.Never });
  }, [opacity, translateY]);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));
  const handleStartEdit = useCallback((): void => {
    startEdit({ chatId: message.chatId, messageId: message.id, content: message.content });
  }, [message.chatId, message.content, message.id, startEdit]);
  const toast = useToast();
  // Bubble text isn't selectable, so a one-tap copy saves the edit-then-copy detour.
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
    };
  }, []);
  const handleCopy = useCallback(async function copy(): Promise<void> {
    try {
      await Clipboard.setStringAsync(message.content);
      setIsCopied(true);
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setIsCopied(false);
        copyTimerRef.current = null;
      }, timingsNamed.copyFeedback);
    } catch (err: unknown) {
      console.warn("UserMessage: clipboard write failed", err);
      toast(messageCopyFailedToast((): void => void copy()));
    }
  }, [message.content, toast]);
  const bubbleMenu = useMemo(
    () => ({ content: message.content, ...(onEdit !== undefined && !isTurnStarting ? { onEdit: handleStartEdit } : {}) }),
    [message.content, onEdit, isTurnStarting, handleStartEdit],
  );
  return (
    <Animated.View style={[{ paddingBottom: turnGap }, animatedStyle]}>
      {/* design: 20-conversation.html#Conversation · attachments sent */}
      {hasAttachments && IS_MAC_BUILD ? (
        <MacSentAttachments
          attachments={picked}
          onOpen={(uri, filename, siblings): void => openPhoto({ uri, filename, sentAt: message.createdAt, siblings })}
        />
      ) : hasAttachments ? (
        /* One scrolling band instead of a wrap, which turned six attachments into a ragged staircase. Its gutter is the
           bubble's own `px-4`, and it is keyed by message so a recycled row cannot inherit another's scroll offset. */
        <ScrollView
          key={String(message.id)}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="grow justify-end px-4 gap-2"
          contentContainerStyle={{ paddingBottom: componentLayout.thread.attachmentsGap }}
        >
          {picked.map((a) => (
            <PersistedAttachmentChip
              key={String(a.id)}
              attachment={a}
              onOpen={(uri: string): void => openPhoto({ uri, filename: a.filename, sentAt: message.createdAt })}
            />
          ))}
        </ScrollView>
      ) : null}
      <MessageBubble role="user" isEditing={isEditing} menu={bubbleMenu}>
        <View>
          {canFold ? (
            // An unseen copy at the bubble's width counts the lines, so the cut lands only where text is really hidden.
            <Text
              {...BUBBLE_TEXT}
              className="absolute left-0 right-0 top-0 opacity-0"
              onTextLayout={handleMeasure}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
            >
              {message.content}
            </Text>
          ) : null}
          <Text
            {...BUBBLE_TEXT}
            numberOfLines={isFolded ? USER_MESSAGE_COLLAPSED_LINES : undefined}
          >
            {message.content}
          </Text>
        </View>
        {isLong ? (
          <View style={{ marginTop: componentLayout.thread.showMoreGap }}>
            <Link variant="subhead" onPress={() => setIsExpanded((v) => !v)}>
              {isExpanded ? "Show less" : "Show more"}
            </Link>
          </View>
        ) : null}
      </MessageBubble>
      {IS_MAC_BUILD ? (
        <View className="px-4">
          <MacUserActions
            info={info}
            isCopied={isCopied}
            onCopy={(): void => void handleCopy()}
            {...(onEdit !== undefined ? { onEdit: handleStartEdit } : {})}
            isEditDisabled={isChatBusy || isTurnStarting}
          />
        </View>
      ) : (
      <View
        className="px-4 flex-row flex-wrap justify-end items-center"
        style={{ marginTop: componentLayout.thread.userActionsGap }}
      >
        {info !== "" ? (
          // Information is plain text, never an icon: an icon in this row always means tap.
          <Text
            variant="caption1"
            tone="muted"
            style={{ marginRight: componentLayout.messageActions.labelGap }}
          >
            {info}
          </Text>
        ) : null}
        {/* The trailing glyph meets the bubble's edge, as the reply's first glyph meets its text. */}
        <HStack
          gap={isLarge ? componentLayout.messageActions.ax.gap : componentLayout.messageActions.gap}
          style={{ marginRight: componentLayout.messageActions.pull }}
        >
          <MessageAction
            icon={isCopied ? Check : Copy}
            label={isCopied ? "Copied" : "Copy message"}
            isOn={isCopied}
            onPress={(): void => {
              void handleCopy();
            }}
            testID="user-message-copy"
          />
          {onEdit !== undefined ? (
            <MessageAction
              icon={Pencil}
              label="Edit message"
              isDisabled={isChatBusy || isTurnStarting}
              onPress={handleStartEdit}
              testID="user-message-edit"
            />
          ) : null}
        </HStack>
      </View>
      )}
    </Animated.View>
  );
}

function areEqual(prev: UserMessageProps, next: UserMessageProps): boolean {
  // Repository layer produces stable references between renders so identity checks on message + attachments + onEdit are sufficient; hasReadWeb comes from the reply below.
  return (
    prev.message === next.message &&
    prev.attachments === next.attachments &&
    prev.onEdit === next.onEdit &&
    prev.hasReadWeb === next.hasReadWeb
  );
}

export const UserMessage = React.memo(UserMessageImpl, areEqual);
