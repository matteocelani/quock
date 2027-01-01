// The foot of a reply on the Mac: the interrupted line, then one line with the sources, the versions and the actions.

import React, { useMemo } from "react";
import { View } from "react-native";
import Check from "lucide-react-native/icons/check";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Copy from "lucide-react-native/icons/copy";
import GitBranch from "lucide-react-native/icons/git-branch";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Share from "lucide-react-native/icons/share";
import { MacButton } from "@/components/mac/MacButton";
import { MacIconButton } from "@/components/mac/MacIconButton";
import { MacTag } from "@/components/mac/MacTag";
import { MacActionRow } from "@/components/mac/thread/MacActionRow";
import { MacSources } from "@/components/mac/thread/MacSources";
import { useReplyMenu } from "@/components/mac/thread/MacTurn";
import { replyMenu } from "@/components/mac/thread/replyMenu";
import { HStack } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import type { DbMessage, DbMessageSource } from "@/lib/db/types";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { ReadingScaleContext } from "@/lib/device/readingScale";
import { versionPagerState } from "@/modules/chat/lib/messageVersions";

const PAGER = macThread.actions.pager;

export interface MacReplyFooterProps {
  message: DbMessage;
  sources: readonly DbMessageSource[];
  // The reply has landed, so its actions make sense.
  hasActions: boolean;
  isChatBusy: boolean;
  isCopied: boolean;
  onCopy: () => void;
  onShare: () => void;
  onRetry?: () => void;
  onBranch?: () => void;
  // A half answer that can go on.
  onContinue?: () => void;
  // Present when the reply keeps more than one version.
  versions?: { onPrevious: () => void; onNext: () => void };
}

function Pager({ message, onPrevious, onNext }: { message: DbMessage; onPrevious: () => void; onNext: () => void }): React.ReactElement {
  const { canGoPrevious, canGoNext, label } = versionPagerState(message.versionIndex, message.versionCount);
  return (
    <HStack style={{ marginHorizontal: PAGER.side }} testID="version-pager">
      <MacIconButton
        icon={ChevronLeft}
        glyph={PAGER.glyph}
        label="Previous version"
        isDisabled={!canGoPrevious}
        onPress={onPrevious}
        testID="version-pager-previous"
      />
      <Text variant="callout" tone="muted" style={{ fontVariant: ["tabular-nums"], marginHorizontal: PAGER.labelSide }} accessibilityLabel={`Version ${label}`}>
        {label}
      </Text>
      <MacIconButton
        icon={ChevronRight}
        glyph={PAGER.glyph}
        label="Next version"
        isDisabled={!canGoNext}
        onPress={onNext}
        testID="version-pager-next"
      />
    </HStack>
  );
}

// design: 20-conversation.mac.html#Mac · Conversation · interrupted
function Interrupted({ message, onRetry, onContinue }: Pick<MacReplyFooterProps, "message" | "onRetry" | "onContinue">): React.ReactElement {
  const action = onContinue !== undefined ? { label: "Continue", onPress: onContinue } : onRetry !== undefined ? { label: "Retry", onPress: onRetry } : null;
  return (
    <HStack style={{ gap: macThread.interrupted.gap }} testID="reply-interrupted">
      <MacTag label="Interrupted" />
      {/* A reply the person stopped needs no reason. */}
      {message.errorCode === "ollamaStopped" || message.errorCode === "network" ? (
        <Text variant="callout" tone="muted">
          Ollama stopped before the end.
        </Text>
      ) : null}
      {action !== null ? (
        <View style={{ marginLeft: macThread.interrupted.buttonBefore }}>
          <MacButton {...action} testID="reply-interrupted-action" />
        </View>
      ) : null}
    </HStack>
  );
}

// design: 20-conversation.mac.html#Mac · Conversation · versions and branch
export function MacReplyFooter({
  message,
  sources,
  hasActions,
  isChatBusy,
  isCopied,
  onCopy,
  onShare,
  onRetry,
  onBranch,
  onContinue,
  versions,
}: MacReplyFooterProps): React.ReactElement {
  const retry = onContinue === undefined ? onRetry : undefined;
  const menu = useMemo(
    () =>
      hasActions
        ? replyMenu(
            {
              copy: onCopy,
              share: onShare,
              ...(retry !== undefined ? { retry } : {}),
              ...(onBranch !== undefined ? { branch: onBranch } : {}),
            },
            isChatBusy,
          )
        : null,
    [hasActions, isChatBusy, onBranch, onCopy, onShare, retry],
  );
  useReplyMenu(menu);
  const isInterrupted = message.status === "interrupted";
  return (
    <ReadingScaleContext.Provider value={1}>
      {isInterrupted ? (
        <Interrupted
          message={message}
          {...(onRetry !== undefined ? { onRetry } : {})}
          {...(onContinue !== undefined ? { onContinue } : {})}
        />
      ) : null}
      {hasActions || versions !== undefined || sources.length > 0 ? (
        <MacActionRow
          side="reply"
          {...(sources.length > 0 ? { leading: <MacSources sources={sources} /> } : {})}
          testID="reply-actions"
        >
          {versions !== undefined ? <Pager message={message} {...versions} /> : null}
          {hasActions ? (
            <>
              <MacIconButton
                icon={isCopied ? Check : Copy}
                label={isCopied ? "Copied" : "Copy"}
                tooltip="Copy"
                isOn={isCopied}
                onPress={onCopy}
                testID="assistant-action-copy"
              />
              {retry !== undefined ? (
                <MacIconButton icon={RotateCw} label="Retry" isDisabled={isChatBusy} onPress={retry} testID="assistant-action-retry" />
              ) : null}
              {onBranch !== undefined ? (
                <MacIconButton
                  icon={GitBranch}
                  label="Branch into a new chat"
                  isDisabled={isChatBusy}
                  onPress={onBranch}
                  testID="assistant-action-branch"
                />
              ) : null}
              <MacIconButton icon={Share} label="Share" isDisabled={isChatBusy} onPress={onShare} testID="assistant-action-share" />
            </>
          ) : null}
        </MacActionRow>
      ) : null}
    </ReadingScaleContext.Provider>
  );
}
