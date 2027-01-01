import React from "react";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { ARRIVED_MODEL_MS } from "@/modules/models/constants";
import { useOllamaPullsStore } from "@/modules/models/stores/ollamaPulls.store";

// A download that finished while its list is in front: the new row stands selected for a moment, in place of a toast.
export function useArrivedModel(names: readonly string[], select: React.Dispatch<React.SetStateAction<string | null>>): void {
  const readyModel = useOllamaPullsStore((s) => s.ready?.model ?? null);
  const isInFront = useMacWindowStore((s) => s.frontWindow === "models");
  const arrived = isInFront && readyModel !== null && names.includes(readyModel) ? readyModel : null;
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => {
    if (arrived === null) return;
    useOllamaPullsStore.getState().clearReady();
    select(arrived);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => select((now) => (now === arrived ? null : now)), ARRIVED_MODEL_MS);
  }, [arrived, select]);
  React.useEffect(() => (): void => clearTimeout(timer.current), []);
}
