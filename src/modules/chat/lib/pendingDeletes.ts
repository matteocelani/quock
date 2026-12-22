// Deferred deletes behind an Undo window: ids stay hidden while pending, and the real delete runs once the window passes.

import type { ChatId } from "@/lib/types/ids";

export interface PendingDeletes {
  schedule: (id: ChatId, commit: () => Promise<void>) => void;
  // True when the id was still inside its window and is now restored.
  undo: (id: ChatId) => boolean;
  // Commits everything pending right away (app backgrounded, or a newer delete replaced the toast).
  flush: () => void;
}

export function createPendingDeletes(
  windowMs: number,
  onChange: (hidden: readonly ChatId[]) => void,
): PendingDeletes {
  const waiting = new Map<
    ChatId,
    { timer: ReturnType<typeof setTimeout>; commit: () => Promise<void> }
  >();
  // Ids whose commit is running: still hidden until it settles, so the row cannot flash back.
  const inFlight = new Set<ChatId>();
  const publish = (): void => {
    onChange([...waiting.keys(), ...inFlight]);
  };
  const run = (id: ChatId): void => {
    const entry = waiting.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    waiting.delete(id);
    inFlight.add(id);
    void entry
      .commit()
      .catch((err: unknown) => {
        console.warn("pendingDeletes: commit failed", err);
      })
      .finally(() => {
        inFlight.delete(id);
        publish();
      });
  };
  const flush = (): void => {
    for (const id of [...waiting.keys()]) run(id);
  };
  return {
    schedule: (id, commit): void => {
      // One Undo toast at a time: a newer delete commits the older one.
      flush();
      waiting.set(id, { timer: setTimeout(() => run(id), windowMs), commit });
      publish();
    },
    undo: (id): boolean => {
      const entry = waiting.get(id);
      if (!entry) return false;
      clearTimeout(entry.timer);
      waiting.delete(id);
      publish();
      return true;
    },
    flush,
  };
}
