// The picker's list: `/api/tags` on ollama.com is the cloud's own catalogue — the models it actually serves — and the
// recommendations endpoint supplies the two things the catalogue omits, which model is featured and what it does.

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { CloudModel } from "@/modules/models/api/models";
import { fetchCloudModelList, fetchOllamaCloudModelList } from "@/modules/models/lib/cloudModelList";
import { readKnownCloudModels } from "@/modules/models/lib/knownCloudModels";
import { useApi } from "@/lib/contexts/ApiContext";
import { CLOUD_MODELS_STALE_TIME_MS } from "@/modules/models/constants";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useIsOllamaBackend } from "@/lib/ollama/resolveClient";
import { useIsCloudOpen } from "@/modules/auth/hooks/useOllamaAccount";

export function useCloudModels(): UseQueryResult<CloudModel[], Error> {
  const { client } = useApi();
  const isCloudOpen = useIsCloudOpen();
  const isOllama = useIsOllamaBackend();
  return useQuery<CloudModel[], Error>({
    queryKey: queryKeys.cloudModels(),
    queryFn: () => (isOllama ? fetchOllamaCloudModelList() : fetchCloudModelList(client)),
    // The last list names the chosen model from the first frame; dated 0 it is stale, so the fetch still runs at once.
    initialData: readKnownCloudModels,
    initialDataUpdatedAt: 0,
    staleTime: CLOUD_MODELS_STALE_TIME_MS,
    // No account (Use On-Device Only): there is no catalogue to ask for, and asking would answer 401.
    enabled: isCloudOpen,
  });
}
