// How much larger than drawn a reading surface sets its text. Only the Mac's thread provides one (⌘+ and ⌘−); everything
// else reads 1 and is drawn as before.

import { createContext, useContext } from "react";

export const ReadingScaleContext = createContext<number>(1);

export function useReadingScale(): number {
  return useContext(ReadingScaleContext);
}

// `rate` is how much of the growth a measure takes: boxes and gaps grow less than the words in them.
export function grow(value: number, scale: number, rate = 1): number {
  return value * (1 + (scale - 1) * rate);
}
