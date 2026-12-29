// The line under a photo's name in the viewer: "Today, 9:41 AM", "Yesterday, 9:41 AM", or the date and time. The clock
// is the reader's own, 12 or 24 hours.

import { MS_PER_DAY } from "@/modules/chat/constants";

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function photoStamp(sentAt: number, now: Date): string {
  const sent = new Date(sentAt);
  const time = sent.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const daysAgo = Math.round((startOfDay(now) - startOfDay(sent)) / MS_PER_DAY);
  if (daysAgo === 0) return `Today, ${time}`;
  if (daysAgo === 1) return `Yesterday, ${time}`;
  const date = sent.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return `${date}, ${time}`;
}
