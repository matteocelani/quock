// Ollama public web tools (web_search / web_fetch). On the Mac its Ollama passes them on. Signed with the device key like every other /api/* call — the same scheme the Ollama CLI uses for these endpoints, so no separate API key is needed. Docs: capabilities/web-search.

import type { ApiClient } from "@/lib/api/client";
import { OLLAMA_ROUTES } from "@/lib/api/config";
import { assertCloudAllowed } from "@/lib/ollama/cloudAccess";
import { WEB_SEARCH_MAX_RESULTS } from "@/modules/chat/constants";

export interface WebSearchResult {
  title: string;
  url: string;
  content: string;
}

export interface WebFetchResult {
  title: string;
  content: string;
  links: string[];
}

interface WebSearchResponse {
  results?: WebSearchResult[];
}

// The model may run on this Mac, but what it searches for does not stay there.
function routeFor(client: ApiClient, cloud: string, ollama: string): string {
  assertCloudAllowed();
  return client.backend === "ollama" ? ollama : cloud;
}

// Runs one web search and returns the result list (empty when the server omits it).
export async function webSearch(
  client: ApiClient,
  query: string,
  signal?: AbortSignal,
): Promise<WebSearchResult[]> {
  const body = await client.json<WebSearchResponse>(routeFor(client, "/api/web_search", OLLAMA_ROUTES.webSearch), {
    method: "POST",
    body: JSON.stringify({ query, max_results: WEB_SEARCH_MAX_RESULTS }),
    signal,
  });
  return body.results ?? [];
}

// Fetches a single page's readable content by URL.
export async function webFetch(
  client: ApiClient,
  url: string,
  signal?: AbortSignal,
): Promise<WebFetchResult> {
  return client.json<WebFetchResult>(routeFor(client, "/api/web_fetch", OLLAMA_ROUTES.webFetch), {
    method: "POST",
    body: JSON.stringify({ url }),
    signal,
  });
}
