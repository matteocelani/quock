// The toasts a send can leave behind, worded once so the hook and the toast catalogue preview say the same thing.

import type { OnDeviceRefusal } from "@/lib/api/errors";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { tryAgainAction } from "@/lib/hooks/toastCatalog";
import type { ToastOptions } from "@/lib/stores/toast.store";
import type { ToastTone } from "@/lib/types/toast";
import { PDF_OCR_MAX_PAGES, TOAST_MAX_NAMED_FILES } from "@/modules/chat/constants";

// Three unrelated reasons a scan can lose pages, kept apart because one toast claiming the wrong one is worse than no
// toast: the page cap is a design limit, the byte budget depends on the rest of the message, an error is a bug.
export type PageCutCause = "pages" | "bytes" | "error";

// Kept short on purpose: the toast body is clamped to two lines, so a long sentence would clip the one after it.
const CUT_REASONS: readonly (readonly [PageCutCause, string])[] = [
  ["pages", `Only the first ${PDF_OCR_MAX_PAGES} pages of a scan are read.`],
  ["bytes", "Some pages were too large to send."],
  ["error", "Some pages couldn't be prepared."],
];

// One sentence per cause that actually happened, in the order above. Two documents in one turn can cut for two reasons.
export function describePageCuts(causes: ReadonlySet<PageCutCause>): string {
  return CUT_REASONS.filter(([cause]) => causes.has(cause))
    .map(([, text]) => text)
    .join(" ");
}

export interface SendNotice {
  title: string;
  description?: string;
  tone?: ToastTone;
}

// Built here, not inline in the hook, so the toast catalogue preview shows exactly the words a send produces.
export function pageCutNotice(causes: ReadonlySet<PageCutCause>): SendNotice {
  return {
    title: "Some pages were left out",
    description: describePageCuts(causes),
    tone: "warning",
  };
}

export function ocrTextNotStoredNotice(filename: string): SendNotice {
  return {
    title: `Couldn't keep the text read from ${filename}.`,
    description: "Attach it again to read it once more.",
    tone: "warning",
  };
}

export function noTextReadNotice(filename: string): SendNotice {
  return {
    title: `Couldn't read any text in ${filename}.`,
    description: "Choose a model that sees images, then attach it again.",
    tone: "warning",
  };
}

const TONE_RANK: Record<ToastTone, number> = {
  error: 3,
  warning: 2,
  success: 1,
  info: 0,
};

// Why a picked file never made it into the turn. `write` is the row itself failing, which costs the attachment entirely.
export type PickFailureReason = "password" | "unreadable" | "empty" | "binary" | "write";

export interface PickFailure {
  filename: string;
  reason: PickFailureReason;
}

// The message still went, so each reason ends on what happened to the file.
const PICK_FAILURE_TEXT: Record<PickFailureReason, string> = {
  password: "It's password protected. Your message was sent without it.",
  unreadable: "It's damaged, or not really a PDF. Your message was sent without it.",
  empty: "It's empty. Your message was sent without it.",
  binary: "It isn't plain text. Your message was sent without it.",
  write: "Your message was sent without it.",
};

// One notice for every file that did not make it, because the store keeps only the last: two damaged documents in one
// send used to bury each other, and the first was never named while the model got an empty placeholder for it.
export function describePickFailures(
  failures: readonly PickFailure[],
): SendNotice | null {
  if (failures.length === 0) return null;
  if (failures.length === 1) {
    const only = failures[0];
    return {
      title:
        only.reason === "write"
          ? `Couldn't save ${only.filename}.`
          : `Couldn't read ${only.filename}.`,
      description: PICK_FAILURE_TEXT[only.reason],
      tone: "warning",
    };
  }
  // Only the first names: the toast body is two lines, and eight joined filenames would clip away the very part that
  // makes it actionable. The count in the title always survives.
  const names = failures.slice(0, TOAST_MAX_NAMED_FILES).map((f) => f.filename);
  const rest = failures.length - TOAST_MAX_NAMED_FILES;
  const named = rest > 0 ? names.join(", ") : names.join(" and ");
  const all = rest > 0 ? `${named} and ${rest} more` : named;
  return {
    title: `${failures.length} attachments weren't sent`,
    // The Mac's toast is one line and is cut at its end: what happened comes before the names.
    description: IS_MAC_BUILD ? `Couldn't read ${all}.` : `${all} couldn't be read.`,
    tone: "warning",
  };
}

// The toast store is latest-wins, so a send with more than one thing to say leaves only the last notice on screen — and
// the gravest (a document that could not be read at all) is the first to fire. Say the worst one instead of the newest.
export function topNotice(notices: readonly SendNotice[]): SendNotice | null {
  let top: SendNotice | null = null;
  for (const notice of notices) {
    const rank = TONE_RANK[notice.tone ?? "info"];
    if (top === null || rank > TONE_RANK[top.tone ?? "info"]) top = notice;
  }
  return top;
}

const CONTINUE_REFUSED: Record<OnDeviceRefusal, string> = {
  tooLong: "It's too long for this model. Switch to another one to go on.",
  declined: "The model declined to go on. Switch to another one.",
  modelDamaged:
    "The model's files are damaged. Remove it and download it again.",
  lowMemory: "Not enough free memory. Close other apps, then try again.",
};

// `refusal` is why an on-device model said no; only low memory can pass on its own, so the others offer no Try Again.
export function continueFailedToast(
  onTryAgain: () => void,
  refusal: OnDeviceRefusal | null = null,
): ToastOptions {
  const hasTryAgain = refusal === null || refusal === "lowMemory";
  return {
    title: "Couldn't continue this reply.",
    description:
      refusal === null
        ? "Check your connection, then try again."
        : CONTINUE_REFUSED[refusal],
    tone: "error",
    ...(hasTryAgain ? { action: tryAgainAction(onTryAgain) } : {}),
  };
}
