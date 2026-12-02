// The one line Consent shows when sign-in fails: the glossary's "Couldn't sign in." plus what to do, or ollama.com's own sentence.

import { CloudAPIError } from "@/lib/api/errors";

export const SIGN_IN_FAILED_DEFAULT =
  "Couldn’t sign in. Check your connection and try again.";
// The client's own wording when the server sent no message of its own.
const GENERATED_MESSAGE_PREFIX = "Cloud API error:";

export function signInErrorMessage(error: Error): string {
  if (error instanceof CloudAPIError) {
    const sentence = error.message.trim();
    if (sentence.length > 0 && !sentence.startsWith(GENERATED_MESSAGE_PREFIX)) {
      return `Couldn’t sign in. ${sentence}`;
    }
  }
  return SIGN_IN_FAILED_DEFAULT;
}
