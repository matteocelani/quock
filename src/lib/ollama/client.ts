// The client of the Ollama on this Mac. Unsigned: Ollama adds its own account to what it sends to the cloud.

import { ApiClient } from "@/lib/api/client";
import { CLOUD_BASE_URL, OLLAMA_ROUTES } from "@/lib/api/config";
import { AuthRequiredError, OllamaError } from "@/lib/api/errors";
import { describeOllamaFailure } from "@/lib/api/ollamaErrors";
import { loadOrCreateKeypair } from "@/lib/crypto/keypair";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";

type FailureListener = (err: Error) => void;

let failureListener: FailureListener | null = null;
let current: { address: string; client: ApiClient } | null = null;
let catalogue: ApiClient | null = null;

// The connection module listens, which cannot be imported here without a cycle.
export function setOllamaFailureListener(listener: FailureListener | null): void {
  failureListener = listener;
}

// The version check asks itself what its own failure means, so only other requests report.
function report(err: Error, path: string): void {
  const isWorthAsking = err instanceof AuthRequiredError || (err instanceof OllamaError && err.reason === "stopped");
  if (path !== OLLAMA_ROUTES.version && path !== OLLAMA_ROUTES.me && isWorthAsking) failureListener?.(err);
}

export function ollamaClient(): ApiClient {
  const { address } = useOllamaPrefsStore.getState();
  if (current?.address !== address) {
    const client = new ApiClient({
      baseUrl: address,
      getKeypair: () => null,
      backend: "ollama",
      describeFailure: describeOllamaFailure,
      onFailure: report,
    });
    current = { address, client };
  }
  return current.client;
}

// The Mac's Ollama has no route for the whole cloud list. ollama.com publishes it to any device key, signed in or not,
// so it is asked with Quock's own, and by a client of its own: the app's stays shut while Ollama answers.
export function publicCatalogueClient(): ApiClient {
  catalogue ??= new ApiClient({ baseUrl: CLOUD_BASE_URL, getKeypair: loadOrCreateKeypair });
  return catalogue;
}
