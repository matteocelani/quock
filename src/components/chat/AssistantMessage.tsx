// Assistant chat row; picks its surface off `message.status` so the bubble stays in one slot across the lifecycle.

import clsx from "clsx";
import * as Clipboard from "expo-clipboard";
import React, { useCallback } from "react";
import { Share, Text, View } from "react-native";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import Copy from "lucide-react-native/icons/copy";
import Globe from "lucide-react-native/icons/globe";
import Highlighter from "lucide-react-native/icons/highlighter";
import Share2 from "lucide-react-native/icons/share-2";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import GitBranch from "lucide-react-native/icons/git-branch";
import { type LucideIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
import { Markdown } from "@/components/ui/Markdown";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { iconSize, size, strokeWidth } from "@/lib/design/tokens";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { StreamingCursor } from "@/components/chat/StreamingCursor";
import { ThinkingBlock } from "@/components/chat/ThinkingBlock";
import { ThinkingIndicator } from "@/components/chat/ThinkingIndicator";
import { useIsReasoning } from "@/modules/chat/hooks/useIsReasoning";
import { useIsStreamSilent } from "@/modules/chat/hooks/useIsStreamSilent";
import { useRevealedContent } from "@/modules/chat/hooks/useRevealedContent";
import type { DbMessage, MessageErrorCode } from "@/lib/db/types";
import { useToast } from "@/lib/hooks/useToast";
import {
  useStreamingStore,
  type ToolActivity,
} from "@/modules/chat/stores/streaming.store";
import { useUIStore } from "@/lib/stores/ui.store";
import type { AnchorRect } from "@/lib/types/geometry";
import type { MessageId } from "@/lib/types/ids";

export interface AssistantMessageProps {
  message: DbMessage;
  isStreaming: boolean;
  anchorSpace: React.RefObject<View | null>;
  onRegenerate?: (assistantMessageId: MessageId) => void;
  onRetry?: (assistantMessageId: MessageId) => void;
  onFork?: (assistantMessageId: MessageId) => void;
  // Passed only to the last row: a continuation appends, so it is meaningful only where the conversation ends.
  onContinue?: (assistantMessageId: MessageId) => void;
}

// Copy keyed off the persisted error code, worded so the user can tell whose side the failure is on (Ollama / their connection / the Quock app) and route a report accordingly.
const ERROR_COPY: Record<MessageErrorCode, string> = {
  network: "Couldn't reach Ollama. Check your connection.",
  cloud: "Ollama couldn't process this request.",
  subscription: "Ollama usage limit reached.",
  unknown: "Quock hit an unexpected error.",
};

interface ActionButtonProps {
  icon: LucideIcon;
  onPress: () => void;
  accessibilityLabel: string;
  testID?: string;
}

function ActionButton({
  icon: IconComponent,
  onPress,
  accessibilityLabel,
  testID,
}: ActionButtonProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      className="items-center justify-center opacity-70"
      // The design's 36x32 icon box; hitSlop lifts it to the 44pt target.
      style={{ width: size.actionIconBoxWidth, height: size.actionIconBoxHeight }}
      hitSlop={size.actionIconHitSlop}
    >
      <IconComponent
        size={iconSize.sm}
        color={colors.label}
        strokeWidth={strokeWidth.bold}
      />
    </Pressable>
  );
}

interface SearchingIndicatorProps {
  activity: ToolActivity;
}
// Mid-stream tool status: a live line that stacks beneath any reasoning/answer while a web tool runs (it never replaces them).
function SearchingIndicator({
  activity,
}: SearchingIndicatorProps): React.ReactElement {
  const colors = useThemeColors();
  const verb = activity.name === "web_fetch" ? "Fetching" : "Searching for";
  return (
    <View className="flex-row items-center gap-2">
      <Globe
        size={iconSize.sm}
        color={colors.mutedForeground}
        strokeWidth={strokeWidth.regular}
      />
      <Text
        className="flex-1 font-sans text-footnote text-muted-foreground"
        numberOfLines={1}
      >
        {verb} {activity.query}…
      </Text>
    </View>
  );
}

// Non-fatal note on a landed bubble: the web search failed (auth/network) but the model still answered, so the user knows the reply wasn't grounded in a search.
function WebSearchFailedNote(): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="mt-2 flex-row items-center self-start rounded-full bg-destructive-soft px-3 py-1.5">
      <Globe
        size={iconSize.xs}
        color={colors.destructive}
        strokeWidth={strokeWidth.regular}
      />
      <Text className="ml-1.5 font-sans text-caption-1 text-destructive">
        Web search unavailable
      </Text>
    </View>
  );
}

function AssistantMessageImpl({
  message,
  isStreaming,
  anchorSpace,
  onRegenerate,
  onRetry,
  onFork,
  onContinue,
}: AssistantMessageProps): React.ReactElement {
  const colors = useThemeColors();
  const toast = useToast();
  // Mid-stream web-tool status for this chat (cleared between rounds); shown only on the streaming row.
  const toolActivity = useStreamingStore((s) =>
    s.toolActivity.get(message.chatId),
  );
  const openSelectText = useUIStore((s) => s.openSelectText);
  const openExcerptMenu = useUIStore((s) => s.openExcerptMenu);
  // Scoped so only THIS message re-renders when its own unit is highlighted (others get a stable undefined).
  const activeHighlightKey = useUIStore((s) =>
    s.excerptMenuKey.startsWith(`${message.id}:`)
      ? s.excerptMenuKey
      : undefined,
  );
  const handleCopy = useCallback((): void => {
    Clipboard.setStringAsync(message.content)
      .then(() => {
        toast({ title: "Copied to clipboard", tone: "success" });
      })
      .catch((err: unknown) => {
        console.warn("AssistantMessage: clipboard write failed", err);
        toast({ title: "Copy failed", tone: "error" });
      });
  }, [message.content, toast]);
  const handleRegenerate = useCallback((): void => {
    onRegenerate?.(message.id);
  }, [onRegenerate, message.id]);
  const handleRetry = useCallback((): void => {
    onRetry?.(message.id);
  }, [onRetry, message.id]);
  const handleFork = useCallback((): void => {
    onFork?.(message.id);
  }, [onFork, message.id]);
  const handleContinue = useCallback((): void => {
    onContinue?.(message.id);
  }, [onContinue, message.id]);
  const handleShare = useCallback((): void => {
    Share.share({ message: message.content }).catch((err: unknown) => {
      console.warn("AssistantMessage: share failed", err);
    });
  }, [message.content]);
  const handleSelectText = useCallback((): void => {
    openSelectText(message.id);
  }, [openSelectText, message.id]);
  const handleLongPressExcerpt = useCallback(
    (unitKey: string, anchor: AnchorRect): void => {
      openExcerptMenu(unitKey, anchor);
    },
    [openExcerptMenu],
  );
  const isPending = message.status === "pending";
  const isReasoning = useIsReasoning(message.chatId);
  // Reasoning is the exact signal; silence covers everything it cannot see — the wait before a tool call, the
  // round-trip, the pause before the model commits. Together they leave no dead air unexplained.
  const isSilent = useIsStreamSilent(
    isStreaming,
    message.content.length + (message.thinking?.length ?? 0),
  );
  const isWorking = isStreaming && (isReasoning || isSilent);
  // Only the painted source is paced; every gate below still reads the real content, so the cursor and the working
  // indicator never flicker because the screen is a few characters behind.
  const revealedContent = useRevealedContent(message.content, isStreaming);
  const isError = message.status === "error";
  const isInterrupted = message.status === "interrupted";
  // Has the model produced any reasoning yet (think: true models stream `<think>` tokens before the answer).
  const hasThinking = message.thinking !== null && message.thinking.length > 0;
  const hasContent = message.content.length > 0;
  // A web tool is running right now — only on the live streaming row, never on older bubbles that share the chat's transient activity.
  const isSearching = isStreaming && toolActivity !== undefined;
  const showCursor = !isPending && isStreaming && !hasContent;
  // Only before anything exists, or under a continuation's saved text, which would otherwise sit still and look ignored.
  // Once a fresh reply has reasoning text, the block owns the signal and shimmers its own header.
  const showThinkingIndicator =
    isPending && !isSearching && (hasContent || !hasThinking);
  // One word per button: a half answer offers Continue in its chip, and starting over moves to Regenerate below it.
  const canContinue = isInterrupted && hasContent && onContinue !== undefined;
  // Non-fatal note: the search failed but the model still answered (hard failures take the error branch instead).
  const showWebSearchFailed =
    message.webSearchFailed && !isError && !isInterrupted;
  // Action row visible only once the response is fully landed — hide during pending / streaming / error / interrupted so the icons never offer regenerate over an in-flight answer.
  // A continuable half answer is the exception: its text is final until Continue, and the row keeps restart one tap away.
  const showActionRow =
    (message.status === "complete" || canContinue) && hasContent;
  return (
    <View>
      <MessageBubble role="assistant" isStreaming={isStreaming}>
        {hasThinking ? (
          <ThinkingBlock
            key={message.id}
            thinking={message.thinking ?? ""}
            isStreaming={isStreaming}
            hasContent={hasContent}
            isWorking={isWorking}
          />
        ) : null}
        {hasContent || showCursor ? (
          <View className="flex-row items-end flex-wrap">
            {/* Excerpt actions only on a landed reply: mid-stream the list follows the tail, so a menu anchored to a moving unit would drift off it. */}
            <Markdown
              source={revealedContent}
              className="flex-1"
              anchorSpace={anchorSpace}
              {...(showActionRow
                ? { onLongPressExcerpt: handleLongPressExcerpt }
                : {})}
              highlightPrefix={String(message.id)}
              activeHighlightKey={activeHighlightKey}
            />
            {showCursor ? <StreamingCursor /> : null}
          </View>
        ) : null}
        {isStreaming && toolActivity ? (
          <View className={clsx((hasThinking || hasContent) && "mt-2")}>
            <SearchingIndicator activity={toolActivity} />
          </View>
        ) : null}
        {showThinkingIndicator ? <ThinkingIndicator /> : null}
        {showWebSearchFailed ? <WebSearchFailedNote /> : null}
        {isError ? (
          <View className="mt-2 flex-row items-center self-start rounded-full bg-destructive-soft pl-3.5 pr-1.5 py-1.5">
            <Text className="font-sans text-footnote text-destructive mr-2">
              {ERROR_COPY[message.errorCode ?? "unknown"]}
            </Text>
            {onRetry !== undefined ? (
              <Button variant="secondary" size="sm" onPress={handleRetry}>
                {/* Explicit color: lucide defaults to currentColor, which react-native-svg resolves to black in both themes. */}
                <RotateCw size={iconSize.xs} color={colors.label} />
                <Text className="ml-1 font-sans font-medium text-footnote text-label">
                  Retry
                </Text>
              </Button>
            ) : null}
          </View>
        ) : null}
        {isInterrupted ? (
          <View className="mt-2 flex-row items-center self-start">
            <Text className="font-sans italic text-footnote text-muted-foreground mr-2">
              Interrupted
            </Text>
            {canContinue ? (
              <Button variant="secondary" size="sm" onPress={handleContinue}>
                <ArrowRight size={iconSize.xs} color={colors.label} />
                <Text className="ml-1 font-sans font-medium text-footnote text-label">
                  Continue
                </Text>
              </Button>
            ) : onRetry !== undefined ? (
              <Button variant="secondary" size="sm" onPress={handleRetry}>
                <RotateCw size={iconSize.xs} color={colors.label} />
                <Text className="ml-1 font-sans font-medium text-footnote text-label">
                  Retry
                </Text>
              </Button>
            ) : null}
          </View>
        ) : null}
      </MessageBubble>
      {showActionRow ? (
        <View className="px-4 -mt-3 mb-2 flex-row items-center">
          <ActionButton
            icon={Copy}
            onPress={handleCopy}
            accessibilityLabel="Copy message"
            testID="assistant-action-copy"
          />
          <ActionButton
            icon={Highlighter}
            onPress={handleSelectText}
            accessibilityLabel="Select text"
            testID="assistant-action-select"
          />
          {onRegenerate !== undefined ? (
            <ActionButton
              icon={RotateCw}
              onPress={handleRegenerate}
              accessibilityLabel="Regenerate response"
              testID="assistant-action-regenerate"
            />
          ) : null}
          {onFork !== undefined ? (
            <ActionButton
              icon={GitBranch}
              onPress={handleFork}
              accessibilityLabel="Fork conversation from here"
              testID="assistant-action-fork"
            />
          ) : null}
          <ActionButton
            icon={Share2}
            onPress={handleShare}
            accessibilityLabel="Share message"
            testID="assistant-action-share"
          />
        </View>
      ) : null}
    </View>
  );
}

function areEqual(
  prev: AssistantMessageProps,
  next: AssistantMessageProps,
): boolean {
  // Repo updates allocate a new message object on every content/status change, so reference identity suffices.
  return (
    prev.message === next.message &&
    prev.isStreaming === next.isStreaming &&
    prev.onRegenerate === next.onRegenerate &&
    prev.onRetry === next.onRetry &&
    prev.onFork === next.onFork &&
    prev.onContinue === next.onContinue
  );
}

export const AssistantMessage = React.memo(AssistantMessageImpl, areEqual);
