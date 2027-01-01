// Composes the picker's list out of the two endpoints that describe it. Lives here rather than in `api/`, where every
// other function is a single-call wire adapter, because this one orchestrates two.

import type { ApiClient } from "@/lib/api/client";
import {
  listCloudCatalogue,
  listCloudModels,
  mergeCloudModels,
  type CloudModel,
} from "@/modules/models/api/models";
import { ollamaClient, publicCatalogueClient } from "@/lib/ollama/client";
import { listSuggestions } from "@/modules/models/api/ollamaModels";
import { readKnownCloudModels, writeKnownCloudModels } from "@/modules/models/lib/knownCloudModels";

export async function fetchCloudModelList(
  client: ApiClient,
): Promise<CloudModel[]> {
  // Both in flight at once: they are independent, and awaiting one before starting the other put a whole round-trip
  // between launch and the composer having a model to send with. On an expired key both now 401 instead of one.
  return composeCloudModelList(listCloudModels(client), client);
}

// Through the Mac's Ollama: it knows what it recommends, while the whole list is public on ollama.com. An Ollama that
// has no recommendations leaves the list in its own order.
export function fetchOllamaCloudModelList(): Promise<CloudModel[]> {
  const recommended = listSuggestions(ollamaClient()).then(
    ({ cloud }) => cloud,
    (err: unknown): CloudModel[] => {
      console.warn("useCloudModels: Ollama has no recommendations", err);
      return [];
    },
  );
  return composeCloudModelList(recommended, publicCatalogueClient());
}

async function composeCloudModelList(
  featured: Promise<CloudModel[]>,
  catalogueClient: ApiClient,
): Promise<CloudModel[]> {
  const [recommended, catalogue] = await Promise.all([
    featured,
    // A catalogue failure degrades to the last whole list, or to the featured few, rather than to an empty picker.
    // A recommendations failure still fails the whole read.
    listCloudCatalogue(catalogueClient).catch((err: unknown): string[] => {
      console.warn("useCloudModels: cloud catalogue unavailable", err);
      return [];
    }),
  ]);
  const models = mergeCloudModels(recommended, catalogue);
  // The featured few alone would take a chosen model for a retired one, on this launch and, if stored, on the next.
  if (catalogue.length === 0) return readKnownCloudModels() ?? models;
  writeKnownCloudModels(models);
  return models;
}
