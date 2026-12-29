// The line under a photo's name in the viewer: "Today, 9:41 AM", "Yesterday, 9:41 AM", or the date and time, on the reader's own clock.

import { formatClock } from "@/lib/native/clockFormat";
import { MS_PER_DAY } from "@/modules/chat/constants";

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function photoStamp(sentAt: number, now: Date): string {
  const sent = new Date(sentAt);
  const time = formatClock(sent);
  const daysAgo = Math.round((startOfDay(now) - startOfDay(sent)) / MS_PER_DAY);
  if (daysAgo === 0) return `Today, ${time}`;
  if (daysAgo === 1) return `Yesterday, ${time}`;
  const date = sent.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return `${date}, ${time}`;
}
