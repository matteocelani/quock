// Loads the remembered facts for the Memory pane and forgets one at a time, with the confirm-dialog target.

import { useCallback, useEffect, useState } from "react";
import type { DbMemoryFact } from "@/lib/db/types";
import { useDb } from "@/lib/contexts/DbContext";
import { useToast } from "@/lib/hooks/useToast";
import { withoutFact } from "@/modules/settings/lib/memoryFacts";

export interface UseMemoryFactsResult {
  facts: DbMemoryFact[];
  pendingForget: DbMemoryFact | null;
  askForget: (fact: DbMemoryFact) => void;
  cancelForget: () => void;
  confirmForget: () => void;
}

export function useMemoryFacts(): UseMemoryFactsResult {
  const { memory } = useDb();
  const toast = useToast();
  const [facts, setFacts] = useState<DbMemoryFact[]>([]);
  const [pendingForget, setPendingForget] = useState<DbMemoryFact | null>(null);
  useEffect(() => {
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
  }, [memory]);
  const askForget = useCallback((fact: DbMemoryFact): void => {
    setPendingForget(fact);
  }, []);
  const cancelForget = useCallback((): void => {
    setPendingForget(null);
  }, []);
  const confirmForget = useCallback((): void => {
    if (pendingForget === null) return;
    const target = pendingForget;
    setPendingForget(null);
    memory
      .remove(target.id)
      .then(() => {
        setFacts((prev) => withoutFact(prev, target.id));
      })
      .catch((err: unknown) => {
        console.warn("useMemoryFacts: remove failed", err);
        toast({ title: "Could not forget that fact", tone: "error" });
      });
  }, [memory, pendingForget, toast]);
  return { facts, pendingForget, askForget, cancelForget, confirmForget };
}
