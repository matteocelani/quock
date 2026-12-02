// The remembered facts of the Memory page: list, forget with Undo, forget all, and add or edit one.

import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useState } from "react";
import type { DbMemoryFact } from "@/lib/db/types";
import { useDb } from "@/lib/contexts/DbContext";
import { useToast } from "@/lib/hooks/useToast";
import { MEMORY_MAX_FACTS } from "@/modules/chat/constants";
import {
  checkTypedFact,
  withInsertedFact,
  withReplacedFact,
  withoutFact,
} from "@/modules/settings/lib/memoryFacts";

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
  const toast = useToast();
  const [facts, setFacts] = useState<DbMemoryFact[]>(seed ?? []);
  const [isForgetAllOpen, setIsForgetAllOpen] = useState<boolean>(false);
  useEffect(() => {
    if (seed !== undefined) return;
    let isCurrent = true;
    memory
      .list()
      .then((rows) => {
        if (isCurrent) setFacts(rows);
      })
      .catch((err: unknown) => {
        console.warn("useMemoryFacts: list failed", err);
      });
    return (): void => {
      isCurrent = false;
    };
  }, [memory, seed]);
  const copyFact = useCallback((fact: DbMemoryFact): void => {
    Clipboard.setStringAsync(fact.content).catch((err: unknown) => {
      console.warn("useMemoryFacts: copy failed", err);
    });
  }, []);
  // Acts at once; Undo puts the fact back under its old id, so it returns to its place in the list.
  const forget = useCallback(
    (fact: DbMemoryFact): void => {
      setFacts((prev) => withoutFact(prev, fact.id));
      memory
        .remove(fact.id)
        .then(() => {
          toast({
            title: "Fact forgotten",
            tone: "info",
            action: {
              label: "Undo",
              onPress: (): void => {
                memory
                  .restore(fact)
                  .then(() => {
                    setFacts((prev) => withInsertedFact(prev, fact));
                  })
                  .catch((err: unknown) => {
                    console.warn("useMemoryFacts: restore failed", err);
                  });
              },
            },
          });
        })
        .catch((err: unknown) => {
          console.warn("useMemoryFacts: remove failed", err);
          setFacts((prev) => withInsertedFact(prev, fact));
          toast({ title: "Could not forget that fact", tone: "error" });
        });
    },
    [memory, toast],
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
        setFacts([]);
      })
      .catch((err: unknown) => {
        console.warn("useMemoryFacts: clear failed", err);
        toast({ title: "Could not forget the facts", tone: "error" });
      });
  }, [memory, toast]);
  const save = useCallback(
    async (fact: DbMemoryFact | null, text: string): Promise<boolean> => {
      const verdict = checkTypedFact(text, facts, fact?.id);
      if (!verdict.isValid) {
        toast({ title: verdict.message, tone: "warning" });
        return false;
      }
      try {
        if (fact === null) {
          await memory.add(verdict.text, MEMORY_MAX_FACTS);
          setFacts(await memory.list());
          return true;
        }
        await memory.update(fact.id, verdict.text);
        setFacts((prev) => withReplacedFact(prev, fact.id, verdict.text));
        return true;
      } catch (err) {
        console.warn("useMemoryFacts: save failed", err);
        toast({ title: "Could not save that fact", tone: "error" });
        return false;
      }
    },
    [facts, memory, toast],
  );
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
