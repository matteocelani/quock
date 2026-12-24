// The picker's per-model `/api/show` answers, asked for only while the sheet is open.

import { useMemo } from "react";
import type { CloudModel, ModelDetails } from "@/modules/models/api/models";
import { useListModelDetails } from "@/modules/models/hooks/useListModelDetails";

export function useListPickerModelDetails(
  models: readonly CloudModel[],
  isOpen: boolean,
): ReadonlyMap<string, ModelDetails> {
  const names = useMemo(() => (isOpen ? models.map((m) => m.name) : []), [models, isOpen]);
  return useListModelDetails(names);
}
