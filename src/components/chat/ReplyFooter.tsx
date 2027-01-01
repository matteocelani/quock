// The foot of an assistant reply: the interrupted row, the versions pager and the action row, with their handlers.

import * as Clipboard from "expo-clipboard";
import React, { useCallback, useEffect, useRef, useState } from "react";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import { useToast } from "@/lib/hooks/useToast";
import { copyFailedToast } from "@/lib/hooks/toastCatalog";
import { MacReplyFooter } from "@/components/mac/thread/MacReplyFooter";
import { Button } from "@/components/ui/Button";
import { HStack } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import { VersionPager } from "@/components/chat/VersionPager";
import { ReplyActions } from "@/components/chat/ReplyActions";
import { shareReply } from "@/components/chat/shareReply";
import {
  isPagerShown,
  stepVersionIndex,
} from "@/modules/chat/lib/messageVersions";
import { COPIED_CONFIRM_MS } from "@/modules/chat/constants";
import type { DbMessage, DbMessageSource } from "@/lib/db/types";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { MessageId } from "@/lib/types/ids";

export interface ReplyFooterProps {
  message: DbMessage;
  // Only the Mac's foot names them; elsewhere they are a row of their own.
  sources?: readonly DbMessageSource[];
  // A half answer that can be resumed: Continue replaces Retry on both rows.
  canContinue: boolean;
  shouldShowActionRow: boolean;
  isChatBusy: boolean;
  onRegenerate?: (assistantMessageId: MessageId) => void;
  onRetry?: (assistantMessageId: MessageId) => void;
  onFork?: (assistantMessageId: MessageId) => void;
  onSelectVersion?: (assistantMessageId: MessageId, index: number) => void;
  onContinue?: (assistantMessageId: MessageId) => void;
}

const NO_SOURCES: readonly DbMessageSource[] = [];

function ReplyFooterImpl({
  message,
  sources = NO_SOURCES,
  canContinue,
  shouldShowActionRow,
  isChatBusy,
  onRegenerate,
  onRetry,
  onFork,
  onSelectVersion,
  onContinue,
}: ReplyFooterProps): React.ReactElement {
  const toast = useToast();
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => (): void => {
      if (copiedTimer.current !== null) clearTimeout(copiedTimer.current);
    },
    [],
  );
  const handleCopy = useCallback((): void => {
    Clipboard.setStringAsync(message.content)
      .then(() => {
        // The icon itself says it was copied, so there is no toast.
        setIsCopied(true);
        if (copiedTimer.current !== null) clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setIsCopied(false), COPIED_CONFIRM_MS);
      })
      .catch((err: unknown) => {
        console.warn("AssistantMessage: clipboard write failed", err);
        toast(copyFailedToast((): void => handleCopyRef.current()));
      });
  }, [message.content, toast]);
  // Try Again on the toast reruns the latest handler, which the toast outlives.
  const handleCopyRef = useRef(handleCopy);
  handleCopyRef.current = handleCopy;
  const handleRegenerate = useCallback((): void => {
    onRegenerate?.(message.id);
  }, [onRegenerate, message.id]);
  const handleRetry = useCallback((): void => {
    onRetry?.(message.id);
  }, [onRetry, message.id]);
  const handleFork = useCallback((): void => {
    onFork?.(message.id);
  }, [onFork, message.id]);
  const handlePreviousVersion = useCallback((): void => {
    const target = stepVersionIndex(message.versionIndex, message.versionCount, "previous");
    if (target !== null) onSelectVersion?.(message.id, target);
  }, [onSelectVersion, message.id, message.versionIndex, message.versionCount]);
  const handleNextVersion = useCallback((): void => {
    const target = stepVersionIndex(message.versionIndex, message.versionCount, "next");
    if (target !== null) onSelectVersion?.(message.id, target);
  }, [onSelectVersion, message.id, message.versionIndex, message.versionCount]);
  const handleContinue = useCallback((): void => {
    onContinue?.(message.id);
  }, [onContinue, message.id]);
  const handleShare = useCallback((): void => shareReply(message.content, toast), [message.content, toast]);
  const handleAgain = onRegenerate !== undefined ? handleRegenerate : handleRetry;
  const canRetry = onRegenerate !== undefined || onRetry !== undefined;
  const hasVersions = onSelectVersion !== undefined && isPagerShown(message);
  if (IS_MAC_BUILD) {
    return (
      <MacReplyFooter
        message={message}
        sources={sources}
        hasActions={shouldShowActionRow}
        isChatBusy={isChatBusy}
        isCopied={isCopied}
        onCopy={handleCopy}
        onShare={handleShare}
        {...(canRetry ? { onRetry: handleAgain } : {})}
        {...(onFork !== undefined ? { onBranch: handleFork } : {})}
        {...(canContinue ? { onContinue: handleContinue } : {})}
        {...(hasVersions ? { versions: { onPrevious: handlePreviousVersion, onNext: handleNextVersion } } : {})}
      />
    );
  }
  // A fragment, so each part stays its own child of the bubble's stack and keeps the 12pt part gap.
  return (
    <>
      {/* design: 20-conversation.html#Conversation · interrupted */}
      {/* design: 20-conversation.html#Conversation · interrupted (retry) */}
      {message.status === "interrupted" ? (
        <HStack gap={10} isWrapping>
          {canContinue ? (
            <Button variant="secondary" size="sm" icon={ArrowRight} onPress={handleContinue}>
              Continue
            </Button>
          ) : onRetry !== undefined ? (
            <Button variant="secondary" size="sm" icon={RotateCw} onPress={handleRetry}>
              Retry
            </Button>
          ) : null}
          <Text variant="footnote" tone="muted">
            Interrupted
          </Text>
        </HStack>
      ) : null}
      {hasVersions ? (
        <VersionPager
          index={message.versionIndex}
          total={message.versionCount}
          onPrevious={handlePreviousVersion}
          onNext={handleNextVersion}
        />
      ) : null}
      {shouldShowActionRow ? (
        <ReplyActions
          hasCopy
          hasRetry={canRetry && !canContinue}
          hasBranch={onFork !== undefined}
          hasShare
          isBusy={isChatBusy}
          isCopied={isCopied}
          onCopy={handleCopy}
          onRetry={handleAgain}
          onBranch={handleFork}
          onShare={handleShare}
        />
      ) : null}
    </>
  );
}

export const ReplyFooter = React.memo(ReplyFooterImpl);
