import type { OllamaStatus } from "@/lib/ollama/describe";
import type { CloudBackend } from "@/lib/stores/ollamaPrefs.store";

export interface AgreeInput {
  isSignedIn: boolean;
  backend: CloudBackend | null;
  ollama: OllamaStatus;
}

// Whether agreeing also has to sign in. An Ollama that is here but not answering is who would sign in, so the sign-in
// waits for it: going around it would set up a second account on this Mac without a question.
export function needsSignIn({ isSignedIn, backend, ollama }: AgreeInput): boolean {
  if (isSignedIn) return false;
  return backend === "direct" || ollama === "running" || ollama === "notInstalled";
}
