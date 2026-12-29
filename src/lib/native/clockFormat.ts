// A time of day as the reader's iPhone shows it. Without the module (Android, Jest) the language decides alone.

import { requireOptionalNativeModule } from "expo";

interface ClockFormatModule {
  is24Hour: () => boolean;
}

const native = requireOptionalNativeModule<ClockFormatModule>("ClockFormat");

const OPTIONS: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };

export function formatClock(date: Date): string {
  if (native === null) return date.toLocaleTimeString(undefined, OPTIONS);
  // Written out by hand: asked for 24 hours in English, a formatter may call midnight 24:00.
  if (native.is24Hour()) return [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, "0")).join(":");
  return date.toLocaleTimeString("en-US", OPTIONS);
}
