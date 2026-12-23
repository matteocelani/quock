// The remembered facts of the Memory page: list, forget with Undo, forget all, and add or edit one.

import * as Clipboard from "expo-clipboard";
import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { DbMemoryFact } from "@/lib/db/types";
import { useDb } from "@/lib/contexts/DbContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";
import {
  factChangeFailedToast,
  factCopyFailedToast,
  factForgottenToast,
  factRefusedToast,
} from "@/lib/hooks/toastCatalog";
import { MEMORY_MAX_FACTS } from "@/lib/constants/magic-numbers";
import { useListMemoryFacts } from "@/modules/settings/hooks/useListMemoryFacts";
import {
  checkTypedFact,
  withInsertedFact,
  withReplacedFact,
  withoutFact,
} from "@/modules/settings/lib/memoryFacts";

const NO_FACTS: DbMemoryFact[] = [];

export interface UseMemoryFactsResult {
  facts: DbMemoryFact[];
  // True once the table is full: the oldest fact would be dropped, so the page stops offering Add a Fact.
  isFull: boolean;
  isForgetAllOpen: boolean;
  copyFact: (fact: DbMemoryFact) => void;
  forget: (fact: DbMemoryFact) => void;
  askForgetAll: () => void;
  cancelForgetAll: () => void;
  confirmForgetAll: () => void;
  // Saves a typed fact: a new one when `fact` is null, else a rewrite. Resolves false (with a toast) when it is refused.
  save: (fact: DbMemoryFact | null, text: string) => Promise<boolean>;
}

// `seed` stands in for the stored facts (a design frame), so nothing is read from the database.
export function useMemoryFacts(seed?: DbMemoryFact[]): UseMemoryFactsResult {
  const { memory } = useDb();
  const queryClient = useQueryClient();
  const toast = useToast();
  const facts = useListMemoryFacts(seed).data ?? NO_FACTS;
  // Changes land in the cache at once; a list not read yet is left for its read to fill.
  const setFacts = useCallback(
    (change: (prev: DbMemoryFact[]) => DbMemoryFact[]): void => {
      queryClient.setQueryData<DbMemoryFact[]>(queryKeys.memoryFacts(), (prev) =>
        prev === undefined ? prev : change(prev),
      );
    },
    [queryClient],
  );
  const [isForgetAllOpen, setIsForgetAllOpen] = useState<boolean>(false);
  // A failure toast's Try Again runs the same change once more; the callbacks are defined below.
  const forgetRef = useRef<(fact: DbMemoryFact) => void>(() => undefined);
  const forgetAllRef = useRef<() => void>(() => undefined);
  const saveRef = useRef<(fact: DbMemoryFact | null, text: string) => Promise<boolean>>(() => Promise.resolve(false));
  const copyFact = useCallback(
    (fact: DbMemoryFact): void => {
      const copy = (): void => {
        Clipboard.setStringAsync(fact.content).catch((err: unknown) => {
          console.warn("useMemoryFacts: copy failed", err);
          toast(factCopyFailedToast(copy));
        });
      };
      copy();
    },
    [toast],
  );
  // Acts at once; Undo puts the fact back under its old id, so it returns to its place in the list.
  const forget = useCallback(
    (fact: DbMemoryFact): void => {
      setFacts((prev) => withoutFact(prev, fact.id));
      memory
        .remove(fact.id)
        .then(() => {
          // A failed Undo says so and offers the restore again, as every other change on this page does.
          const restore = (): void => {
            memory
              .restore(fact)
              .then(() => {
                setFacts((prev) => withInsertedFact(prev, fact));
              })
              .catch((err: unknown) => {
                console.warn("useMemoryFacts: restore failed", err);
                toast(factChangeFailedToast("save", "that fact", restore));
              });
          };
          toast(factForgottenToast(restore));
        })
        .catch((err: unknown) => {
          console.warn("useMemoryFacts: remove failed", err);
          setFacts((prev) => withInsertedFact(prev, fact));
          toast(factChangeFailedToast("forget", "that fact", (): void => forgetRef.current(fact)));
        });
    },
    [memory, setFacts, toast],
  );
  const askForgetAll = useCallback((): void => {
    setIsForgetAllOpen(true);
  }, []);
  const cancelForgetAll = useCallback((): void => {
    setIsForgetAllOpen(false);
  }, []);
  const confirmForgetAll = useCallback((): void => {
    setIsForgetAllOpen(false);
    memory
      .clear()
      .then(() => {
        setFacts(() => []);
      })
      .catch((err: unknown) => {
        console.warn("useMemoryFacts: clear failed", err);
        toast(factChangeFailedToast("forget", "the facts", (): void => forgetAllRef.current()));
      });
  }, [memory, setFacts, toast]);
  const save = useCallback(
    async (fact: DbMemoryFact | null, text: string): Promise<boolean> => {
      const verdict = checkTypedFact(text, facts, fact?.id);
      if (!verdict.isValid) {
        toast(factRefusedToast(verdict.reason));
        return false;
      }
      try {
        if (fact === null) {
          await memory.add(verdict.text, MEMORY_MAX_FACTS);
          // The table may have dropped its oldest fact to make room, so the list is read again rather than patched.
          await queryClient.invalidateQueries({ queryKey: queryKeys.memoryFacts() });
          return true;
        }
        await memory.update(fact.id, verdict.text);
        setFacts((prev) => withReplacedFact(prev, fact.id, verdict.text));
        return true;
      } catch (err) {
        console.warn("useMemoryFacts: save failed", err);
        toast(factChangeFailedToast("save", "that fact", (): void => void saveRef.current(fact, text)));
        return false;
      }
    },
    [facts, memory, queryClient, setFacts, toast],
  );
  forgetRef.current = forget;
  forgetAllRef.current = confirmForgetAll;
  saveRef.current = save;
  return {
    facts,
    isFull: facts.length >= MEMORY_MAX_FACTS,
    isForgetAllOpen,
    copyFact,
    forget,
    askForgetAll,
    cancelForgetAll,
    confirmForgetAll,
    save,
  };
}
