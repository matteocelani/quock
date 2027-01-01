// What a run keeps beside its message: sources, memory changes, why it was refused. A failed write never costs the reply.

import type { MessageExtrasRepository } from "@/lib/db/messageExtrasRepository";

export type RunExtras = Pick<
  MessageExtrasRepository,
  "clear" | "addSources" | "addMemoryChange" | "setErrorResetAt" | "setStepStarts" | "setRunDetail"
>;

export interface ExtrasWriter {
  write: (label: string, run: (store: RunExtras) => Promise<void>) => void;
  // Settles once everything asked for so far is stored, or has failed.
  settled: () => Promise<void>;
}

// One after the other: a reply refused at once would otherwise store why while the reset still clears the row.
export function createExtrasWriter(extras: RunExtras | undefined): ExtrasWriter {
  let last: Promise<void> = Promise.resolve();
  return {
    write: (label, run) => {
      if (extras === undefined) return;
      last = last
        .then(() => run(extras))
        .catch((err: unknown) => {
          console.warn(`runStream: ${label} write failed:`, err);
        });
    },
    settled: () => last,
  };
}
