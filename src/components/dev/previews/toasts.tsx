// Dev only: the Toasts frames (65-toasts.html). Chat frames mount the real ChatHome and header on a seeded cache (no
// network, no DB writes), from the Overlays lane.

import React, { useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { ChatHistoryView } from "@/components/chat/ChatHistoryView";
import { previews as homePreviews } from "@/components/dev/previews/home";
import { previews as onboardingPreviews } from "@/components/dev/previews/onboarding";
import { ChatFrame, HeldToast, KYOTO_USER, type Turn } from "@/components/dev/previews/overlays";
import { previews as settingsPreviews } from "@/components/dev/previews/settings";
import { ToastCapsule } from "@/components/patterns/Toast";
import { AppShell } from "@/components/layout/AppShell";
import { Stack } from "@/components/ui/Stack";
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/constants/magic-numbers";
import type { ChatSummary } from "@/lib/db/types";
import { attachLimitToast, branchFailedToast, branchReadyElsewhereToast, branchReadyToast, chatChangeFailedToast, chatDeletedToast, copyFailedToast, documentTrimmedToast, editFailedToast, modelReadyToast, notifyFailedToast, partialAttachToast, removeModelFailedToast, retryFailedToast, sendFailedToast, sessionExpiredToast, signOutFailedToast } from "@/lib/hooks/toastCatalog";
import { cameraDeniedToast, linkFailedToast, noMailAccountToast, notificationsDeniedToast } from "@/lib/hooks/systemToasts";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { useShellStoreApi } from "@/lib/stores/shell.store";
import { asChatId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT, MS_PER_DAY } from "@/modules/chat/constants";
import { continueFailedToast, describePickFailures, noTextReadNotice, ocrTextNotStoredNotice, pageCutNotice, type PickFailure } from "@/modules/chat/lib/sendNotices";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const noop = (): void => undefined;

const KYOTO_FAILED_ANSWER =
  "Usually **late March to early April**. This year's forecast puts full bloom between March 28 and April 6.\n\nShady spots like the Philosopher's Path and Maruyama Park peak a few days later than the city center, so they're a good bet if you arrive late.";
const KYOTO_FAILED: readonly Turn[] = [
  { role: "user", content: KYOTO_USER },
  { role: "assistant", content: KYOTO_FAILED_ANSWER, sources: ["jma.go.jp", "kyoto.travel", "japan-guide.com", "sakura.weathermap.jp"] },
];

// The in-context toast frames pad their thread clear of the toast (top 114, 76 tall); the app itself does not move
// the thread for a toast, so only these previews do.
const TOAST_CLEARANCE = 92;
// At the simulator's AX3 the stacked toast runs to about 400pt, so its frame's thread starts below that.
const AX3_TOAST_CLEARANCE = 326;

interface WithToastProps {
  base: string;
  options: ToastOptions;
}

// Another lane's frame with this frame's toast over it, so the page behind follows that screen as it is fixed.
export function WithToast({ base, options }: WithToastProps): React.ReactElement {
  const all = { ...homePreviews, ...settingsPreviews, ...onboardingPreviews };
  const render = all[base];
  return (
    <View className="flex-1 bg-background">
      {render !== undefined ? render() : null}
      <HeldToast options={options} />
    </View>
  );
}

const MINUTE = SECONDS_PER_MINUTE * MS_PER_SECOND;
const OPEN_CHAT = asChatId("drawer-kyoto");
const ANSWERING_CHAT = asChatId("drawer-rice");
const DRAWER_CHATS: readonly [string, number, Partial<ChatSummary>?][] = [
  ["Weekly meal plan for two", 9, { isPinned: true }],
  ["Trip itinerary: four days in Lis…", 9, { isPinned: true }],
  ["Cherry blossoms in Kyoto", 0],
  ["Best way to cook rice", 0],
  ["Explain React Native’s new ar…", 0, { isUnread: true }],
  ["Regex to validate an email ad…", 1],
  ["Summarize this article on sle…", 3],
  ["Draft a polite reminder email", 3],
  ["Plan a 10K training block", 4],
  ["Why is the sky blue at noon b…", 5],
  ["Python script to rename phot…", 12],
  ["Birthday gift ideas for Sam", 13],
  ["Learn Italian verbs: essere v…", 14],
  ["Budget for the new flat", 15],
  ["Fix the SwiftUI layout bug", 16],
  ["Sourdough starter schedule", 17],
  ["Compare glm-5.3 and deepseek", 18],
  ["Cover letter for a UX role", 19],
];

function drawerChats(): ChatSummary[] {
  const now = Date.now();
  return DRAWER_CHATS.map(([title, ageDays, extra], i) => ({
    id: i === 2 ? OPEN_CHAT : i === 3 ? ANSWERING_CHAT : asChatId(`drawer-${i}`),
    title,
    excerpt: title,
    updatedAt: now - ageDays * MS_PER_DAY - (i + 1) * MINUTE,
    sizeBytes: 0,
    isPinned: false,
    isUnread: false,
    parentChatId: null,
    ...extra,
  }));
}

// Delete Chat from the drawer: the open drawer over Home, and the Undo toast spanning the drawer (the shell store says it
// is open, which is what the viewport reads).
function DrawerToastFrame(): React.ReactElement {
  const controller = useRef<AbortController>(new AbortController());
  const shell = useShellStoreApi();
  useState(() => {
    shell.getState().openSidebar();
    return null;
  });
  useEffect(() => {
    const stream = controller.current;
    useStreamingStore.getState().startStream(ANSWERING_CHAT, stream);
    return (): void => {
      useStreamingStore.getState().endStream(ANSWERING_CHAT, stream);
      shell.getState().closeSidebar();
    };
  }, [shell]);
  const home = homePreviews["Home · empty"];
  return (
    <>
      <AppShell
        isSidebarOpen
        onSidebarOpenChange={noop}
        sidebar={
          <ChatHistoryView
            status="ready"
            chats={drawerChats()}
            messageHits={[]}
            userName="Alex Morgan"
            userAvatarUri={undefined}
            userPlan="free"
            currentChatId={OPEN_CHAT}
            onQueryChange={noop}
            onSelectChat={noop}
            onNewChat={noop}
            onPin={noop}
            onDelete={noop}
            onRename={noop}
            onShare={noop}
            onRetry={noop}
            onOpenSettings={noop}
          />
        }
      >
        {home !== undefined ? home() : <View className="flex-1 bg-background" />}
      </AppShell>
      <HeldToast options={TOAST_UNDO} />
    </>
  );
}

// The catalogue (65-toasts.html) is the source of truth; the 60/70 frames that word these otherwise are older drafts.
const TOAST_SEND_FAILED = sendFailedToast(noop);
const TOAST_UNDO = chatDeletedToast(noop);
const TOAST_SESSION = sessionExpiredToast();
const TOAST_TRIMMED = documentTrimmedToast();

// The catalogue frame, built from the same builders the app calls.
function pickFailureToast(failures: readonly PickFailure[]): ToastOptions {
  const notice = describePickFailures(failures);
  if (notice === null) throw new Error("A pick-failure toast needs at least one failure");
  return notice;
}

const CATALOG: Record<string, readonly ToastOptions[]> = {
  Auth: [sessionExpiredToast(), signOutFailedToast(noop)],
  Chat: [
    sendFailedToast(noop),
    retryFailedToast(noop),
    continueFailedToast(noop),
    editFailedToast(noop),
    branchFailedToast(noop),
    copyFailedToast(noop),
    branchReadyToast("Branch – Cherry blossoms in Kyoto", noop),
    branchReadyElsewhereToast(noop),
  ],
  "Attachments and PDFs": [
    attachLimitToast("images", ATTACHMENT_SELECTION_LIMIT),
    attachLimitToast("files", ATTACHMENT_SELECTION_LIMIT),
    partialAttachToast(2, 5, true, ATTACHMENT_SELECTION_LIMIT),
    pickFailureToast([{ filename: "lease-2026.pdf", reason: "password" }]),
    pickFailureToast([{ filename: "invoice.pdf", reason: "unreadable" }]),
    pickFailureToast([{ filename: "notes.txt", reason: "write" }]),
    pickFailureToast([
      { filename: "lease-2026.pdf", reason: "password" },
      { filename: "scan-04.pdf", reason: "unreadable" },
      { filename: "invoice.pdf", reason: "unreadable" },
    ]),
    noTextReadNotice("scan-04.pdf"),
    ocrTextNotStoredNotice("scan-04.pdf"),
    pageCutNotice(new Set(["pages"])),
    pageCutNotice(new Set(["bytes"])),
    pageCutNotice(new Set(["error"])),
    documentTrimmedToast(),
    cameraDeniedToast(),
  ],
  "Chats drawer": [
    chatDeletedToast(noop),
    chatChangeFailedToast("delete", noop),
    chatChangeFailedToast("rename", noop),
    chatChangeFailedToast("pin", noop),
    chatChangeFailedToast("unpin", noop),
  ],
  Settings: [linkFailedToast("https://ollama.com"), noMailAccountToast("hello@ollama.com")],
  Models: [
    modelReadyToast("qwen3.5:2b", "1.6 GB", noop),
    removeModelFailedToast("qwen3.5:2b", "It's still loading. Try again in a moment.", noop),
  ],
  Notifications: [notificationsDeniedToast(), notifyFailedToast(noop)],
};

function Catalog(): React.ReactElement {
  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="p-4 pt-20">
      <Stack gap={10}>
        {Object.entries(CATALOG).map(([area, entries]) => (
          <Stack key={area} gap={10}>
            <Text className="font-sans text-footnote font-semibold uppercase text-label-secondary">{`${area} · ${entries.length}`}</Text>
            {entries.map((entry, index) => (
              <ToastCapsule
                key={`${entry.title}-${index}`}
                tone={entry.tone ?? "info"}
                title={entry.title}
                {...(entry.description !== undefined ? { description: entry.description } : {})}
                {...(entry.action !== undefined ? { actionLabel: entry.action.label } : {})}
              />
            ))}
          </Stack>
        ))}
      </Stack>
    </ScrollView>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  "Toasts · catalog": () => <Catalog />,
  "Toasts · session expired": () => <WithToast base="Onboarding · welcome" options={TOAST_SESSION} />,
  "Toasts · PDF trimmed": () => (
    <ChatFrame
      name="pdf-trimmed"
      hasPdf
      isStreaming
      isAtStart
      threadOffset={TOAST_CLEARANCE}
      turns={[
        { role: "user", content: "What are the termination clauses, and what does leaving early cost?" },
        { role: "assistant", content: "", status: "pending" },
      ]}
    >
      <HeldToast options={TOAST_TRIMMED} />
    </ChatFrame>
  ),
  "Toasts · couldn't send": () => (
    <ChatFrame name="send-failed" turns={KYOTO_FAILED} isAtStart threadOffset={TOAST_CLEARANCE} draft="Plan a 3-day trip to Kyoto in early April on a moderate budget.">
      <HeldToast options={TOAST_SEND_FAILED} />
    </ChatFrame>
  ),
  "Toasts · chat deleted with undo": () => <DrawerToastFrame />,
  "Toasts · couldn't send · AX3": () => (
    <ChatFrame name="send-failed-ax3" turns={KYOTO_FAILED} isAtStart threadOffset={AX3_TOAST_CLEARANCE} draft="Plan a 3-day trip to Kyoto in early April on a moderate budget.">
      <HeldToast options={TOAST_SEND_FAILED} />
    </ChatFrame>
  ),
};
