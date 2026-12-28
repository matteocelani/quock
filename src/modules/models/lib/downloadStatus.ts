// The words under a download: how far it is, how long it has left, and why it stopped. Pure, so the copy can be tested.

import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/constants/magic-numbers";
import { deviceNoun } from "@/lib/device/idiom";
import { ESTIMATE_MIN_BYTES, ESTIMATE_MIN_SECONDS } from "@/modules/models/constants";
import { isMoving } from "@/modules/models/lib/downloadPace";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";
import {
  classifyDownloadError,
  downloadPercent,
  formatModelBytes,
  formatProgressBytes,
  splitModelName,
  type DownloadErrorKind,
} from "@/modules/models/lib/localModels";

const MINUTES_PER_HOUR = 60;

// "about 3 min", "about 2 hr"; null until there is enough to go on: a wrong "about 17 hr" is worse than none.
export function estimateTimeLeft(download: OnDeviceDownload, now: number): string | null {
  if (download.startedAt === null) return null;
  const seconds = (now - download.startedAt) / MS_PER_SECOND;
  const received = download.completed - download.startCompleted;
  if (seconds < ESTIMATE_MIN_SECONDS || received < ESTIMATE_MIN_BYTES || download.total <= download.completed) return null;
  const secondsLeft = (download.total - download.completed) / (received / seconds);
  const minutes = Math.ceil(secondsLeft / SECONDS_PER_MINUTE);
  if (minutes < 1) return null;
  if (minutes < MINUTES_PER_HOUR) return `about ${minutes} min`;
  return `about ${Math.round(minutes / MINUTES_PER_HOUR)} hr`;
}

function isArriving(download: OnDeviceDownload, now: number): boolean {
  if (download.hasFailed || download.isPaused || download.completed >= download.total) return false;
  return download.pace !== undefined && isMoving(download.pace, now);
}

// Null when nothing is in yet: closed before its first file, a download has a size and no amount to name.
function progressOf({ completed, total }: OnDeviceDownload): string | null {
  return total > 0 && completed > 0 ? formatProgressBytes(completed, total) : null;
}

// `all` is every download there is, this one included: the system may hold one back until another is through.
export function downloadingLine(
  download: OnDeviceDownload,
  now: number,
  all: Iterable<OnDeviceDownload> = [],
): string {
  if (download.total <= 0) return "Starting download…";
  // Everything is in; the files are being checked and compacted.
  if (download.completed >= download.total) return "Installing…";
  if (download.pace !== undefined && !isMoving(download.pace, now) && [...all].some((other) => isArriving(other, now))) {
    return "Waiting for another download";
  }
  const parts = ["Downloading", progressOf(download) ?? formatModelBytes(download.total)];
  const left = estimateTimeLeft(download, now);
  if (left !== null) parts.push(left);
  return parts.join(" · ");
}

// Beside another status line, a line has to say whose it is, unless its words already name the model. It may then wrap.
export function namedLine(label: string, line: string, isOnlyLine: boolean): string {
  return isOnlyLine || line.includes(label) ? line : `${label} · ${line}`;
}

export type StoppedKind = DownloadErrorKind | "paused";

export interface StoppedDownload {
  kind: StoppedKind;
  text: string;
  // Missing when nothing the user does can help.
  actionLabel?: string;
}

function shortName(model: string): string {
  const { family, tag } = splitModelName(model);
  return tag ? `${family}:${tag}` : family;
}

// What a stopped download says and offers. The native store words its own failures; the picker words them again in the
// design's register, keeping only the numbers. `label` is the size, given when the note stands beside another line.
export function describeStoppedDownload(model: string, download: OnDeviceDownload, label?: string): StoppedDownload {
  const progress = progressOf(download);
  if (download.isPaused) {
    return {
      kind: "paused",
      text: `${label === undefined ? "Download" : label} paused${progress ? ` at ${progress}` : ""}.`,
      actionLabel: "Resume",
    };
  }
  const kind = classifyDownloadError(download.errorMessage);
  if (kind === "unsupported") return { kind, text: `Quock can’t run ${shortName(model)} yet.` };
  if (kind === "storage") {
    return {
      kind,
      text: storageLine(download.errorMessage, label),
      actionLabel: `Open ${deviceNoun()} Storage`,
    };
  }
  if (kind === "damaged") {
    return { kind, text: `The files of ${shortName(model)} are damaged.`, actionLabel: "Download Again" };
  }
  return {
    kind,
    text: progress ? `Connection lost at ${progress}.` : "Connection lost.",
    actionLabel: "Resume",
  };
}

// This note keeps to one line, so the native sentence is said in the design's words: iOS writes "This model needs 4.2 GB of
// free storage and 1.1 GB is available.", Android "Not enough storage: 900 MB needed, 100 MB free.".
const IOS_STORAGE = /needs (.+?) of free storage and (.+?) is available/i;
const ANDROID_STORAGE = /not enough storage: (.+?) needed, (.+?) free/i;
function storageLine(message: string | undefined, label: string | undefined): string {
  const match = message?.match(IOS_STORAGE) ?? message?.match(ANDROID_STORAGE);
  if (!match) return "Not enough free storage.";
  // With the size in front the full sentence would take a second line.
  if (label !== undefined) return `${label} needs ${match[1]}. ${match[2]} is free.`;
  return `Needs ${match[1]} of storage. ${match[2]} is free.`;
}

// A download that stopped because the phone had no room for it: the one kind that free space alone can unblock.
export function isStoppedForStorage(download: OnDeviceDownload): boolean {
  return download.hasFailed && classifyDownloadError(download.errorMessage) === "storage";
}

export function isDamaged(download: OnDeviceDownload): boolean {
  return download.hasFailed && classifyDownloadError(download.errorMessage) === "damaged";
}

// A build the engine refused: pulling it again only ends in the same refusal.
export function isUnsupported(download: OnDeviceDownload): boolean {
  return download.hasFailed && classifyDownloadError(download.errorMessage) === "unsupported";
}

// Whether the free space grew enough since `baseline` to be worth trying again.
export function hasSpaceGrown(baseline: number, current: number, minGrowth: number): boolean {
  return current - baseline >= minGrowth;
}

export function chipPercent(download: OnDeviceDownload): number {
  return downloadPercent(download.completed, download.total);
}

// "4.3 of 10.2 GB" in the context menu's title.
export function menuTitle(model: string, download: OnDeviceDownload | undefined, bytes: number): string {
  const size = download && download.total > 0 ? download.total : bytes;
  const detail = (download && progressOf(download)) ?? (size > 0 ? formatModelBytes(size) : null);
  return detail === null ? shortName(model) : `${shortName(model)} · ${detail}`;
}
